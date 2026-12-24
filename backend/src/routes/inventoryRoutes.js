const express = require('express');
const { body } = require('express-validator');
const Product = require('../models/Product');
const InventoryTransaction = require('../models/InventoryTransaction');
const { protect, authorize } = require('../middleware/auth');
const { handleValidation } = require('../middleware/errorHandler');

const router = express.Router();

router.use(protect, authorize('admin'));

// GET /api/inventory/summary
router.get('/summary', async (_req, res, next) => {
  try {
    const products = await Product.find().populate('category', 'name slug').sort({ stock: 1 });

    let totalUnits = 0;
    let totalInventoryValue = 0;
    let retailValue = 0;
    const lowStockProducts = [];
    const outOfStockProducts = [];

    for (const p of products) {
      totalUnits += p.stock;
      totalInventoryValue += p.stock * (p.costPrice || p.price * 0.6);
      retailValue += p.stock * p.price;
      if (p.stock === 0) outOfStockProducts.push(p.toJSON());
      else if (p.stock <= p.lowStockThreshold) lowStockProducts.push(p.toJSON());
    }

    const totalTransactions = await InventoryTransaction.countDocuments();

    return res.json({
      summary: {
        totalProducts: products.length,
        totalUnits,
        totalInventoryValue: Number(totalInventoryValue.toFixed(2)),
        retailValue: Number(retailValue.toFixed(2)),
        lowStockCount: lowStockProducts.length,
        outOfStockCount: outOfStockProducts.length,
        healthyCount: products.length - lowStockProducts.length - outOfStockProducts.length,
        totalTransactions,
      },
      lowStockProducts,
      outOfStockProducts,
      products: products.map((p) => p.toJSON()),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/inventory/adjust
router.post(
  '/adjust',
  [
    body('productId').notEmpty().withMessage('Product ID is required.'),
    body('type')
      .isIn(['restock', 'manual_adjustment', 'damaged_return'])
      .withMessage('Invalid adjustment type.'),
    body('quantityChange').isInt().withMessage('Quantity change must be an integer.'),
    body('reason').trim().notEmpty().withMessage('Please provide a reason for this stock adjustment.'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const { productId, type, reason } = req.body;
      const change = parseInt(req.body.quantityChange, 10);

      if (change === 0) {
        return res.status(400).json({ message: 'Quantity change cannot be zero.' });
      }

      if (type === 'restock' && change < 0) {
        return res.status(400).json({ message: 'Restock quantity must be positive.' });
      }

      const product = await Product.findById(productId);
      if (!product) {
        return res.status(404).json({ message: 'Product not found.' });
      }

      // Atomic conditional update prevents negative stock
      const query = change < 0 ? { _id: productId, stock: { $gte: Math.abs(change) } } : { _id: productId };
      const updated = await Product.findOneAndUpdate(
        query,
        { $inc: { stock: change } },
        { new: true }
      ).populate('category', 'name slug');

      if (!updated) {
        return res.status(400).json({
          message: `Cannot reduce stock by ${Math.abs(change)}. Current available stock is ${product.stock}.`,
        });
      }

      const previousStock = updated.stock - change;
      const transaction = await InventoryTransaction.create({
        product: updated._id,
        productName: updated.name,
        sku: updated.sku,
        type,
        quantityChange: change,
        previousStock,
        newStock: updated.stock,
        reason,
        performedBy: req.user._id,
      });

      return res.json({
        message: `Inventory updated for ${updated.name} (${previousStock} → ${updated.stock}).`,
        product: updated.toJSON(),
        transaction,
      });
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/inventory/transactions
router.get('/transactions', async (req, res, next) => {
  try {
    const { productId, type, search, limit = 100 } = req.query;
    const filter = {};
    if (productId && productId !== 'all') filter.product = productId;
    if (type && type !== 'all') filter.type = type;
    if (search && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ productName: rx }, { sku: rx }, { referenceOrderNumber: rx }, { reason: rx }];
    }

    const transactions = await InventoryTransaction.find(filter)
      .populate('performedBy', 'name email role')
      .sort({ createdAt: -1 })
      .limit(Math.min(300, parseInt(limit, 10) || 100));

    return res.json({ transactions });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
