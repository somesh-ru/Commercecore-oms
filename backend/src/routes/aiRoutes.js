const express = require('express');
const jwt = require('jsonwebtoken');
const Product = require('../models/Product');
const Order = require('../models/Order');
const User = require('../models/User');
const StoreSettings = require('../models/StoreSettings');
const { getJwtSecret } = require('../config/storeConfig');
const { protect, authorize } = require('../middleware/auth');
const { buildAdminSnapshot, runAdminCopilot, runCustomerAssistant } = require('../utils/aiEngine');

const router = express.Router();

// Optional auth middleware for customer shopping assistant (never leaks another user's orders)
async function optionalAuth(req, _res, next) {
  const hdr = req.headers.authorization || '';
  if (!hdr.startsWith('Bearer ')) return next();
  try {
    const token = hdr.slice(7).trim();
    const decoded = jwt.verify(
      token,
      getJwtSecret({ allowDemoFallback: process.env.ENABLE_MEMORY_DB_FALLBACK === 'true' })
    );
    const user = await User.findById(decoded.id).select('-password').lean();
    if (user && user.isActive) req.user = user;
  } catch {
    // Proceed as guest
  }
  return next();
}

// POST /api/ai/admin/copilot — Admin AI Business Copilot (strict admin RBAC)
router.post('/admin/copilot', protect, authorize('admin'), async (req, res, next) => {
  try {
    const query = String(req.body?.query || '').trim();
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    if (!query) {
      return res.status(400).json({ message: 'Please enter a question for the AI Copilot.' });
    }

    const [products, orders, customers] = await Promise.all([
      Product.find().populate('category', 'name slug').lean(),
      Order.find().populate('user', 'name email').sort({ createdAt: -1 }).lean(),
      User.find({ role: 'customer' }).select('_id name email').lean(),
    ]);

    const snapshot = buildAdminSnapshot({ products, orders, customers });
    const result = await runAdminCopilot({ query, history, snapshot });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

// POST /api/ai/assistant — Customer AI Shopping Assistant (live catalog + optional own orders)
router.post('/assistant', optionalAuth, async (req, res, next) => {
  try {
    const query = String(req.body?.query || '').trim();
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    if (!query) {
      return res.status(400).json({ message: 'Please ask a question about products, budgets, shipping, or orders.' });
    }

    const [products, settings] = await Promise.all([
      Product.find({ isActive: true }).populate('category', 'name slug').lean(),
      StoreSettings.getOrCreateDefault(),
    ]);

    let customerOrders = null;
    if (req.user) {
      customerOrders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(10).lean();
    }

    const result = await runCustomerAssistant({
      query,
      history,
      products,
      customerOrders,
      settings: settings.toObject(),
    });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
