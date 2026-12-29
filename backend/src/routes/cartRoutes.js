const express = require('express');
const { body } = require('express-validator');
const mongoose = require('mongoose');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const StoreSettings = require('../models/StoreSettings');
const { calculateOrderTotals } = require('../config/storeConfig');
const { protect } = require('../middleware/auth');
const { handleValidation } = require('../middleware/errorHandler');

const router = express.Router();

async function getPopulatedCart(userId) {
  let cart = await Cart.findOne({ user: userId }).populate({
    path: 'items.product',
    populate: { path: 'category', select: 'name slug' },
  });
  if (!cart) {
    cart = await Cart.findOneAndUpdate(
      { user: userId },
      { $setOnInsert: { user: userId, items: [] } },
      { upsert: true, new: true }
    ).populate({
      path: 'items.product',
      populate: { path: 'category', select: 'name slug' },
    });
  }

  // Filter out deleted products cleanly
  const validItems = cart.items.filter((it) => it.product && it.product.isActive);
  if (validItems.length !== cart.items.length) {
    cart.items = validItems.map((it) => ({ product: it.product._id, quantity: it.quantity }));
    await cart.save();
    await cart.populate({
      path: 'items.product',
      populate: { path: 'category', select: 'name slug' },
    });
  }

  const items = cart.items.map((it) => {
    const prod = it.product;
    const subtotal = Number((prod.price * it.quantity).toFixed(2));
    return {
      product: prod.toJSON(),
      quantity: it.quantity,
      subtotal,
      inStock: prod.stock >= it.quantity,
      maxStock: prod.stock,
    };
  });

  const itemCount = items.reduce((sum, it) => sum + it.quantity, 0);
  const rawSubtotal = Number(items.reduce((sum, it) => sum + it.subtotal, 0).toFixed(2));
  const settings = await StoreSettings.getOrCreateDefault();
  const totals = calculateOrderTotals(rawSubtotal, settings.toObject());

  return {
    items,
    itemCount,
    subtotal: totals.subtotal,
    discountAmount: totals.discountAmount,
    shippingCost: totals.shippingCost,
    tax: totals.tax,
    gstRate: totals.gstRate,
    freeShippingThreshold: totals.freeShippingThreshold,
    totalAmount: totals.totalAmount,
    hasStockIssue: items.some((it) => !it.inStock || it.maxStock === 0),
  };
}

// All cart routes require authentication
router.use(protect);

// GET /api/cart
router.get('/', async (req, res, next) => {
  try {
    const cart = await getPopulatedCart(req.user._id);
    return res.json({ cart });
  } catch (err) {
    return next(err);
  }
});

// POST /api/cart/items
router.post(
  '/items',
  [
    body('productId').notEmpty().withMessage('Product ID is required.'),
    body('quantity').optional().isInt({ min: 1 }).withMessage('Quantity must be at least 1.'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const productId = String(req.body.productId || '').trim();
      const qty = parseInt(req.body.quantity ?? 1, 10);

      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return res.status(400).json({ message: 'Invalid product identifier.' });
      }
      if (!Number.isInteger(qty) || qty < 1) {
        return res.status(400).json({ message: 'Quantity must be at least 1.' });
      }

      const product = await Product.findById(productId);
      if (!product || !product.isActive) {
        return res.status(404).json({ message: 'Product is not available.' });
      }
      if (product.stock <= 0) {
        return res.status(400).json({ message: `${product.name} is currently out of stock.` });
      }

      let cart = await Cart.findOne({ user: req.user._id });
      if (!cart) {
        cart = new Cart({ user: req.user._id, items: [] });
      }

      const idx = cart.items.findIndex((it) => it.product.toString() === productId);
      const nextQty = idx >= 0 ? cart.items[idx].quantity + qty : qty;

      if (nextQty > product.stock) {
        return res.status(400).json({
          message: `Only ${product.stock} unit(s) of ${product.name} available in stock.`,
        });
      }

      if (idx >= 0) {
        cart.items[idx].quantity = nextQty;
      } else {
        cart.items.push({ product: product._id, quantity: nextQty });
      }

      await cart.save();
      const populated = await getPopulatedCart(req.user._id);
      return res.json({ message: `${product.name} added to cart.`, cart: populated });
    } catch (err) {
      return next(err);
    }
  }
);

// PUT /api/cart/items/:productId
router.put(
  '/items/:productId',
  [body('quantity').isInt({ min: 0 }).withMessage('Quantity must be 0 or greater.')],
  handleValidation,
  async (req, res, next) => {
    try {
      const productId = String(req.params.productId || '').trim();
      const qty = parseInt(req.body.quantity, 10);

      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return res.status(400).json({ message: 'Invalid product identifier.' });
      }

      const cart = await Cart.findOne({ user: req.user._id });
      if (!cart) return res.status(404).json({ message: 'Cart not found.' });

      if (qty === 0) {
        cart.items = cart.items.filter((it) => it.product.toString() !== productId);
        await cart.save();
        const populated = await getPopulatedCart(req.user._id);
        return res.json({ message: 'Item removed from cart.', cart: populated });
      }

      const product = await Product.findById(productId);
      if (!product || !product.isActive) {
        return res.status(404).json({ message: 'Product is no longer available.' });
      }
      if (qty > product.stock) {
        return res.status(400).json({
          message: `Cannot set quantity to ${qty}. Only ${product.stock} left in stock.`,
        });
      }

      const idx = cart.items.findIndex((it) => it.product.toString() === productId);
      if (idx < 0) {
        return res.status(404).json({ message: 'Item not found in cart.' });
      }

      cart.items[idx].quantity = qty;
      await cart.save();
      const populated = await getPopulatedCart(req.user._id);
      return res.json({ message: 'Cart quantity updated.', cart: populated });
    } catch (err) {
      return next(err);
    }
  }
);

// DELETE /api/cart/items/:productId
router.delete('/items/:productId', async (req, res, next) => {
  try {
    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) return res.json({ message: 'Cart is empty.', cart: await getPopulatedCart(req.user._id) });

    cart.items = cart.items.filter((it) => it.product.toString() !== req.params.productId);
    await cart.save();
    const populated = await getPopulatedCart(req.user._id);
    return res.json({ message: 'Item removed from cart.', cart: populated });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/cart
router.delete('/', async (req, res, next) => {
  try {
    await Cart.findOneAndUpdate({ user: req.user._id }, { items: [] }, { upsert: true });
    const populated = await getPopulatedCart(req.user._id);
    return res.json({ message: 'Cart cleared.', cart: populated });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
