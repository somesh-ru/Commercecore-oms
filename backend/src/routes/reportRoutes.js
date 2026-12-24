const express = require('express');
const Order = require('../models/Order');
const Product = require('../models/Product');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect, authorize('admin'));

// GET /api/reports/sales
router.get('/sales', async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    const filter = {};
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }

    const orders = await Order.find(filter)
      .populate('user', 'name email')
      .populate('payment', 'method status transactionId')
      .sort({ createdAt: -1 })
      .lean();

    const activeOrders = orders.filter((o) => o.status !== 'Cancelled');
    const cancelledOrders = orders.filter((o) => o.status === 'Cancelled');

    const grossSales = Number(activeOrders.reduce((sum, o) => sum + o.totalAmount, 0).toFixed(2));
    const totalTax = Number(activeOrders.reduce((sum, o) => sum + (o.tax || 0), 0).toFixed(2));
    const totalShipping = Number(activeOrders.reduce((sum, o) => sum + (o.shippingCost || 0), 0).toFixed(2));
    const unitsSold = activeOrders.reduce(
      (sum, o) => sum + o.items.reduce((s, it) => s + it.quantity, 0),
      0
    );

    return res.json({
      summary: {
        totalOrders: orders.length,
        completedOrders: activeOrders.length,
        cancelledOrders: cancelledOrders.length,
        grossSales,
        totalTax,
        totalShipping,
        avgOrderValue: activeOrders.length ? Number((grossSales / activeOrders.length).toFixed(2)) : 0,
        unitsSold,
      },
      rows: orders.map((o) => ({
        _id: o._id,
        orderNumber: o.orderNumber,
        date: o.createdAt,
        customerName: o.user?.name || o.shippingAddress?.fullName || 'Guest',
        customerEmail: o.user?.email || '',
        itemCount: o.items.reduce((s, it) => s + it.quantity, 0),
        subtotal: o.subtotal,
        tax: o.tax,
        shippingCost: o.shippingCost,
        totalAmount: o.totalAmount,
        status: o.status,
        paymentMethod: o.payment?.method || 'N/A',
        paymentStatus: o.paymentStatus,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/reports/inventory
router.get('/inventory', async (req, res, next) => {
  try {
    const { status = 'all', category = 'all' } = req.query;
    const filter = {};
    if (category && category !== 'all') {
      filter.category = category;
    }

    const allProducts = await Product.find(filter).populate('category', 'name').sort({ stock: 1 });
    let rows = allProducts.map((p) => {
      const unitCost = p.costPrice || Number((p.price * 0.55).toFixed(2));
      return {
        _id: p._id,
        sku: p.sku,
        name: p.name,
        category: p.category?.name || 'Uncategorized',
        brand: p.brand,
        price: p.price,
        costPrice: unitCost,
        stock: p.stock,
        lowStockThreshold: p.lowStockThreshold,
        soldCount: p.soldCount,
        stockStatus: p.stockStatus,
        costValue: Number((p.stock * unitCost).toFixed(2)),
        retailValue: Number((p.stock * p.price).toFixed(2)),
        isActive: p.isActive,
      };
    });

    if (status === 'low') rows = rows.filter((r) => r.stockStatus === 'Low Stock');
    else if (status === 'out') rows = rows.filter((r) => r.stockStatus === 'Out of Stock');
    else if (status === 'in') rows = rows.filter((r) => r.stockStatus === 'In Stock');

    const summary = {
      totalSkus: rows.length,
      totalUnits: rows.reduce((s, r) => s + r.stock, 0),
      inStockCount: rows.filter((r) => r.stockStatus === 'In Stock').length,
      lowStockCount: rows.filter((r) => r.stockStatus === 'Low Stock').length,
      outOfStockCount: rows.filter((r) => r.stockStatus === 'Out of Stock').length,
      totalCostValue: Number(rows.reduce((s, r) => s + r.costValue, 0).toFixed(2)),
      totalRetailValue: Number(rows.reduce((s, r) => s + r.retailValue, 0).toFixed(2)),
    };

    return res.json({ summary, rows });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
