const express = require('express');
const User = require('../models/User');
const Order = require('../models/Order');
const { protect, authorize } = require('../middleware/auth');
const { validateObjectId, escapeRegex } = require('../middleware/security');

const router = express.Router();

router.use(protect, authorize('admin'));

// GET /api/customers
router.get('/', async (req, res, next) => {
  try {
    const { search } = req.query;
    const filter = { role: 'customer' };
    if (search && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
    }

    const customers = await User.find(filter).select('-password').sort({ createdAt: -1 }).lean();

    const stats = await Order.aggregate([
      {
        $group: {
          _id: '$user',
          orderCount: { $sum: 1 },
          totalSpent: {
            $sum: { $cond: [{ $ne: ['$status', 'Cancelled'] }, '$totalAmount', 0] },
          },
          lastOrderDate: { $max: '$createdAt' },
        },
      },
    ]);

    const statMap = Object.fromEntries(stats.map((s) => [s._id.toString(), s]));

    const enriched = customers.map((c) => {
      const s = statMap[c._id.toString()] || { orderCount: 0, totalSpent: 0, lastOrderDate: null };
      return {
        ...c,
        orderCount: s.orderCount,
        totalSpent: Number(s.totalSpent.toFixed(2)),
        lastOrderDate: s.lastOrderDate,
      };
    });

    return res.json({ customers: enriched });
  } catch (err) {
    return next(err);
  }
});

// GET /api/customers/:id
router.get('/:id', validateObjectId('id'), async (req, res, next) => {
  try {
    const customer = await User.findById(req.params.id).select('-password').lean();
    if (!customer || customer.role !== 'customer') {
      return res.status(404).json({ message: 'Customer not found.' });
    }
    const orders = await Order.find({ user: customer._id }).populate('payment').sort({ createdAt: -1 });
    return res.json({ customer, orders });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/customers/:id/status
router.patch('/:id/status', validateObjectId('id'), async (req, res, next) => {
  try {
    const customer = await User.findById(req.params.id);
    if (!customer || customer.role !== 'customer') {
      return res.status(404).json({ message: 'Customer not found.' });
    }
    customer.isActive = Boolean(req.body.isActive);
    await customer.save();
    return res.json({
      message: `Customer ${customer.name} has been ${customer.isActive ? 'activated' : 'deactivated'}.`,
      customer: customer.toJSON(),
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
