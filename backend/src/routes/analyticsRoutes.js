const express = require('express');
const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');
const Category = require('../models/Category');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect, authorize('admin'));

// GET /api/analytics/dashboard
router.get('/dashboard', async (_req, res, next) => {
  try {
    const [
      totalOrders,
      pendingOrders,
      totalProducts,
      totalCustomers,
      revenueAgg,
      allProducts,
      recentOrders,
      statusAgg,
      allOrders,
      categories,
    ] = await Promise.all([
      Order.countDocuments(),
      Order.countDocuments({ status: 'Pending' }),
      Product.countDocuments(),
      User.countDocuments({ role: 'customer' }),
      Order.aggregate([
        { $match: { status: { $ne: 'Cancelled' } } },
        { $group: { _id: null, totalRevenue: { $sum: '$totalAmount' }, avgOrderValue: { $avg: '$totalAmount' } } },
      ]),
      Product.find().populate('category', 'name').sort({ soldCount: -1 }),
      Order.find().populate('user', 'name email').sort({ createdAt: -1 }).limit(8),
      Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Order.find({ status: { $ne: 'Cancelled' } }).select('totalAmount createdAt items').lean(),
      Category.find().select('name').lean(),
    ]);

    const totalRevenue = Number((revenueAgg[0]?.totalRevenue || 0).toFixed(2));
    const avgOrderValue = Number((revenueAgg[0]?.avgOrderValue || 0).toFixed(2));

    const lowStockProducts = allProducts
      .filter((p) => p.stock <= p.lowStockThreshold)
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 10)
      .map((p) => p.toJSON());

    const bestSellingProducts = allProducts
      .slice(0, 6)
      .map((p) => ({
        _id: p._id,
        name: p.name,
        sku: p.sku,
        category: p.category?.name || 'Uncategorized',
        price: p.price,
        stock: p.stock,
        soldCount: p.soldCount,
        revenue: Number((p.price * p.soldCount).toFixed(2)),
        imageUrl: p.imageUrl,
        stockStatus: p.stockStatus,
      }));

    // Build last 7 months sales chart series
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    const monthlyBuckets = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthlyBuckets.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        month: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`,
        revenue: 0,
        orders: 0,
      });
    }
    const bucketMap = Object.fromEntries(monthlyBuckets.map((b) => [b.key, b]));

    for (const o of allOrders) {
      const dt = new Date(o.createdAt);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      if (bucketMap[key]) {
        bucketMap[key].revenue = Number((bucketMap[key].revenue + o.totalAmount).toFixed(2));
        bucketMap[key].orders += 1;
      }
    }

    // Category revenue breakdown
    const catNameByProductId = Object.fromEntries(
      allProducts.map((p) => [p._id.toString(), p.category?.name || 'Other'])
    );
    const catRevMap = {};
    categories.forEach((c) => {
      catRevMap[c.name] = 0;
    });
    for (const o of allOrders) {
      for (const it of o.items) {
        const catName = catNameByProductId[it.product?.toString()] || 'Other';
        catRevMap[catName] = Number(((catRevMap[catName] || 0) + it.subtotal).toFixed(2));
      }
    }
    const categorySales = Object.entries(catRevMap)
      .map(([name, revenue]) => ({ name, revenue }))
      .sort((a, b) => b.revenue - a.revenue);

    const statusBreakdown = statusAgg.map((s) => ({ status: s._id, count: s.count }));

    return res.json({
      kpis: {
        totalRevenue,
        avgOrderValue,
        totalOrders,
        pendingOrders,
        totalProducts,
        totalCustomers,
        lowStockCount: allProducts.filter((p) => p.stock > 0 && p.stock <= p.lowStockThreshold).length,
        outOfStockCount: allProducts.filter((p) => p.stock === 0).length,
      },
      monthlySales: monthlyBuckets,
      categorySales,
      statusBreakdown,
      bestSellingProducts,
      lowStockProducts,
      recentOrders,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
