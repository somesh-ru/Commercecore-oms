const express = require('express');
const jwt = require('jsonwebtoken');
const Product = require('../models/Product');
const Order = require('../models/Order');
const User = require('../models/User');
const { getJwtSecret } = require('../config/storeConfig');
const { protect, authorize } = require('../middleware/auth');
const { computeForecast, computeFraudScores, computeRecommendations } = require('../utils/intelligenceEngine');

const router = express.Router();

// GET /api/intelligence/forecast?days=30 (Admin)
router.get('/forecast', protect, authorize('admin'), async (req, res, next) => {
  try {
    const days = parseInt(req.query.days || '30', 10);
    const [products, orders] = await Promise.all([
      Product.find().populate('category', 'name slug').lean(),
      Order.find().sort({ createdAt: -1 }).lean(),
    ]);
    const result = await computeForecast({ days, products, orders });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

// GET /api/intelligence/fraud (Admin — advisory review only)
router.get('/fraud', protect, authorize('admin'), async (_req, res, next) => {
  try {
    const orders = await Order.find()
      .populate('user', 'name email')
      .populate('payment', 'method status')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    const result = await computeFraudScores({ orders });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

// GET /api/intelligence/recommendations?productId=&limit=4 (Public + personalized when signed in)
router.get('/recommendations', async (req, res, next) => {
  try {
    const productId = req.query.productId ? String(req.query.productId) : null;
    const limit = Math.min(8, Math.max(1, parseInt(req.query.limit || '4', 10)));
    const [products, orders] = await Promise.all([
      Product.find({ isActive: true }).populate('category', 'name slug').lean(),
      Order.find({ status: { $ne: 'Cancelled' } }).select('user items').sort({ createdAt: -1 }).limit(200).lean(),
    ]);

    let purchasedIds = [];
    const hdr = req.headers.authorization || '';
    if (hdr.startsWith('Bearer ')) {
      try {
        const decoded = jwt.verify(
          hdr.slice(7).trim(),
          getJwtSecret({ allowDemoFallback: process.env.ENABLE_MEMORY_DB_FALLBACK === 'true' })
        );
        const user = await User.findById(decoded.id).select('_id').lean();
        if (user) {
          purchasedIds = orders
            .filter((o) => String(o.user) === String(user._id))
            .flatMap((o) => (o.items || []).map((it) => String(it.product)));
        }
      } catch {
        // Guest recommendations
      }
    }

    const result = await computeRecommendations({ productId, purchasedIds, limit, products, orders });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
