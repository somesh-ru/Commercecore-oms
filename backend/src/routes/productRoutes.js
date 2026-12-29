const express = require('express');
const { body } = require('express-validator');
const Product = require('../models/Product');
const Category = require('../models/Category');
const InventoryTransaction = require('../models/InventoryTransaction');
const Order = require('../models/Order');
const { protect, authorize } = require('../middleware/auth');
const { handleValidation } = require('../middleware/errorHandler');
const { validateObjectId, escapeRegex } = require('../middleware/security');

const router = express.Router();

// GET /api/products
router.get('/', async (req, res, next) => {
  try {
    const {
      search,
      category,
      stockStatus,
      minPrice,
      maxPrice,
      sort = 'newest',
      page = 1,
      limit = 50,
      includeInactive = 'false',
    } = req.query;

    const filter = {};
    if (includeInactive !== 'true') {
      filter.isActive = true;
    }

    let searchQuery = '';
    if (search && search.trim()) {
      searchQuery = search.trim().toLowerCase();
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ name: rx }, { sku: rx }, { brand: rx }, { tags: rx }, { description: rx }];
    }

    if (category && category !== 'all') {
      if (/^[a-fA-F0-9]{24}$/.test(category)) {
        filter.category = category;
      } else {
        const catDoc = await Category.findOne({ slug: category.toLowerCase() });
        if (catDoc) {
          filter.category = catDoc._id;
        } else {
          return res.json({ products: [], total: 0, page: 1, pages: 1 });
        }
      }
    }

    if (minPrice !== undefined && minPrice !== '') {
      filter.price = { ...filter.price, $gte: Number(minPrice) };
    }
    if (maxPrice !== undefined && maxPrice !== '') {
      filter.price = { ...filter.price, $lte: Number(maxPrice) };
    }

    if (stockStatus === 'out_of_stock') {
      filter.stock = { $lte: 0 };
    } else if (stockStatus === 'low_stock') {
      filter.$expr = { $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', '$lowStockThreshold'] }] };
    } else if (stockStatus === 'in_stock') {
      filter.$expr = { $gt: ['$stock', '$lowStockThreshold'] };
    } else if (stockStatus === 'available') {
      filter.stock = { $gt: 0 };
    }

    const sortOptions = {
      newest: { createdAt: -1 },
      price_asc: { price: 1 },
      price_desc: { price: -1 },
      bestselling: { soldCount: -1 },
      name_asc: { name: 1 },
      stock_asc: { stock: 1 },
    };
    const sortBy = sortOptions[sort] || sortOptions.newest;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
    const skip = (pageNum - 1) * limitNum;

    const [products, total] = await Promise.all([
      Product.find(filter)
        .populate('category', 'name slug icon')
        .sort(sortBy)
        .skip(skip)
        .limit(limitNum),
      Product.countDocuments(filter),
    ]);

    let formatted = products.map((p) => p.toJSON());
    if (searchQuery) {
      // Rank name, SKU, and brand matches ahead of incidental description matches
      formatted.sort((a, b) => {
        const score = (p) => {
          const n = String(p.name || '').toLowerCase();
          const s = String(p.sku || '').toLowerCase();
          const br = String(p.brand || '').toLowerCase();
          if (s === searchQuery || n === searchQuery) return 0;
          if (n.includes(searchQuery)) return 1;
          if (s.includes(searchQuery) || br.includes(searchQuery)) return 2;
          if ((p.tags || []).some((t) => String(t).toLowerCase().includes(searchQuery))) return 3;
          return 4;
        };
        return score(a) - score(b);
      });
    }

    return res.json({
      products: formatted,
      total,
      page: pageNum,
      pages: Math.max(1, Math.ceil(total / limitNum)),
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/products/:id
router.get('/:id', validateObjectId('id'), async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id).populate('category', 'name slug icon');
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    return res.json({ product: product.toJSON() });
  } catch (err) {
    return next(err);
  }
});

// POST /api/products (Admin)
router.post(
  '/',
  protect,
  authorize('admin'),
  [
    body('name').trim().isLength({ min: 2, max: 120 }).withMessage('Product name must be 2–120 characters.'),
    body('sku').trim().isLength({ min: 2, max: 40 }).withMessage('SKU is required.'),
    body('description').trim().isLength({ min: 5, max: 2000 }).withMessage('Description must be at least 5 characters.'),
    body('category').notEmpty().withMessage('Category is required.'),
    body('price').isFloat({ gt: 0 }).withMessage('Price must be greater than 0.'),
    body('stock').isInt({ min: 0 }).withMessage('Stock must be a non-negative integer.'),
    body('lowStockThreshold').optional().isInt({ min: 0 }).withMessage('Low stock threshold must be a non-negative integer.'),
    body('costPrice').optional().isFloat({ min: 0 }),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const cat = await Category.findById(req.body.category);
      if (!cat) {
        return res.status(400).json({ message: 'Selected category does not exist.' });
      }

      const product = await Product.create({
        name: req.body.name,
        sku: req.body.sku.toUpperCase(),
        description: req.body.description,
        category: cat._id,
        brand: req.body.brand || 'CommerceCore',
        price: Number(req.body.price),
        compareAtPrice: req.body.compareAtPrice ? Number(req.body.compareAtPrice) : null,
        costPrice: req.body.costPrice ? Number(req.body.costPrice) : 0,
        stock: parseInt(req.body.stock, 10),
        lowStockThreshold: req.body.lowStockThreshold !== undefined ? parseInt(req.body.lowStockThreshold, 10) : 10,
        imageUrl: req.body.imageUrl || '',
        tags: Array.isArray(req.body.tags)
          ? req.body.tags
          : typeof req.body.tags === 'string'
            ? req.body.tags.split(',').map((t) => t.trim()).filter(Boolean)
            : [],
        isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
      });

      await InventoryTransaction.create({
        product: product._id,
        productName: product.name,
        sku: product.sku,
        type: 'initial_stock',
        quantityChange: product.stock,
        previousStock: 0,
        newStock: product.stock,
        reason: 'Initial stock on product creation',
        performedBy: req.user._id,
      });

      const populated = await product.populate('category', 'name slug icon');
      return res.status(201).json({ message: 'Product added successfully.', product: populated.toJSON() });
    } catch (err) {
      return next(err);
    }
  }
);

// PUT /api/products/:id (Admin)
router.put(
  '/:id',
  protect,
  authorize('admin'),
  validateObjectId('id'),
  [
    body('name').optional().trim().isLength({ min: 2, max: 120 }),
    body('price').optional().isFloat({ gt: 0 }).withMessage('Price must be greater than 0.'),
    body('stock').optional().isInt({ min: 0 }).withMessage('Stock must be a non-negative integer.'),
    body('lowStockThreshold').optional().isInt({ min: 0 }),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const product = await Product.findById(req.params.id);
      if (!product) {
        return res.status(404).json({ message: 'Product not found.' });
      }

      const previousStock = product.stock;
      const updatable = ['name', 'sku', 'description', 'brand', 'imageUrl', 'isActive'];
      updatable.forEach((field) => {
        if (req.body[field] !== undefined) {
          product[field] = field === 'sku' ? String(req.body[field]).toUpperCase() : req.body[field];
        }
      });

      if (req.body.category) {
        const cat = await Category.findById(req.body.category);
        if (!cat) return res.status(400).json({ message: 'Invalid category.' });
        product.category = cat._id;
      }
      if (req.body.price !== undefined) product.price = Number(req.body.price);
      if (req.body.compareAtPrice !== undefined) {
        product.compareAtPrice = req.body.compareAtPrice ? Number(req.body.compareAtPrice) : null;
      }
      if (req.body.costPrice !== undefined) product.costPrice = Number(req.body.costPrice);
      if (req.body.lowStockThreshold !== undefined) {
        product.lowStockThreshold = parseInt(req.body.lowStockThreshold, 10);
      }
      if (req.body.tags !== undefined) {
        product.tags = Array.isArray(req.body.tags)
          ? req.body.tags
          : String(req.body.tags).split(',').map((t) => t.trim()).filter(Boolean);
      }

      let stockChanged = false;
      if (req.body.stock !== undefined) {
        const nextStock = parseInt(req.body.stock, 10);
        if (nextStock !== previousStock) {
          product.stock = nextStock;
          stockChanged = true;
        }
      }

      await product.save();

      if (stockChanged) {
        await InventoryTransaction.create({
          product: product._id,
          productName: product.name,
          sku: product.sku,
          type: 'manual_adjustment',
          quantityChange: product.stock - previousStock,
          previousStock,
          newStock: product.stock,
          reason: req.body.stockReason || 'Stock updated from product editor',
          performedBy: req.user._id,
        });
      }

      const populated = await product.populate('category', 'name slug icon');
      return res.json({ message: 'Product updated successfully.', product: populated.toJSON() });
    } catch (err) {
      return next(err);
    }
  }
);

// DELETE /api/products/:id (Admin) — soft-deletes by default to preserve order history
router.delete('/:id', protect, authorize('admin'), validateObjectId('id'), async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    const wantPermanent = req.query.permanent === 'true';
    if (wantPermanent) {
      const referencedInOrders = await Order.exists({ 'items.product': product._id });
      if (referencedInOrders) {
        product.isActive = false;
        await product.save();
        return res.json({
          message: 'Product is linked to historical orders, so it was archived instead of permanently deleted.',
          archived: true,
          product: product.toJSON(),
        });
      }
      await Product.findByIdAndDelete(product._id);
      return res.json({ message: 'Product permanently deleted.', archived: false });
    }
    product.isActive = false;
    await product.save();
    return res.json({
      message: `${product.name} archived from storefront (order history preserved).`,
      archived: true,
      product: product.toJSON(),
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
