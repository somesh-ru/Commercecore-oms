const express = require('express');
const crypto = require('crypto');
const { body } = require('express-validator');
const Order = require('../models/Order');
const { ORDER_STATUSES } = require('../models/Order');
const Payment = require('../models/Payment');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const { protect, authorize } = require('../middleware/auth');
const { handleValidation } = require('../middleware/errorHandler');
const {
  reserveStockForItems,
  rollbackReservedStock,
  recordOrderDeductionTransactions,
  restoreStockForCancelledOrder,
} = require('../utils/inventory');

const router = express.Router();

function generateOrderNumber() {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(1000, 9999);
  const stamp = Date.now().toString().slice(-3);
  return `ORD-${year}-${suffix}${stamp}`;
}

function generateTransactionId() {
  return `TXN-${Date.now().toString().slice(-8)}-${crypto.randomInt(100, 999)}`;
}

// POST /api/orders - Customer checkout workflow
router.post(
  '/',
  protect,
  [
    body('shippingAddress.fullName').trim().notEmpty().withMessage('Recipient full name is required.'),
    body('shippingAddress.phone').trim().notEmpty().withMessage('Phone number is required.'),
    body('shippingAddress.street').trim().notEmpty().withMessage('Street address is required.'),
    body('shippingAddress.city').trim().notEmpty().withMessage('City is required.'),
    body('shippingAddress.state').trim().notEmpty().withMessage('State is required.'),
    body('shippingAddress.postalCode').trim().notEmpty().withMessage('Postal code is required.'),
    body('paymentMethod').isIn(['Card', 'UPI', 'NetBanking', 'COD']).withMessage('Select a valid payment method.'),
  ],
  handleValidation,
  async (req, res, next) => {
    let deducted = [];
    try {
      const { shippingAddress, paymentMethod, paymentDetails = {}, notes = '', simulateFailure = false } = req.body;

      // Load user's cart from DB
      const cart = await Cart.findOne({ user: req.user._id }).populate('items.product');
      if (!cart || !cart.items.length) {
        return res.status(400).json({ message: 'Your shopping cart is empty.' });
      }

      // Build verified item snapshots using current DB prices
      const orderItems = [];
      for (const cartItem of cart.items) {
        const prod = cartItem.product;
        if (!prod || !prod.isActive) {
          return res.status(400).json({ message: 'One of the products in your cart is no longer available.' });
        }
        if (prod.stock < cartItem.quantity) {
          return res.status(409).json({
            message:
              prod.stock === 0
                ? `${prod.name} is out of stock. Please remove it from your cart.`
                : `Insufficient stock for ${prod.name}. Only ${prod.stock} remaining.`,
          });
        }
        const subtotal = Number((prod.price * cartItem.quantity).toFixed(2));
        orderItems.push({
          product: prod._id,
          name: prod.name,
          sku: prod.sku,
          imageUrl: prod.imageUrl || '',
          price: prod.price,
          quantity: cartItem.quantity,
          subtotal,
        });
      }

      const subtotal = Number(orderItems.reduce((sum, it) => sum + it.subtotal, 0).toFixed(2));
      const shippingCost = subtotal >= 150 ? 0 : 12.99;
      const tax = Number((subtotal * 0.08).toFixed(2));
      const totalAmount = Number((subtotal + shippingCost + tax).toFixed(2));

      // Validate payment details before confirming
      if (paymentMethod === 'Card') {
        const rawCard = String(paymentDetails.cardNumber || '').replace(/\s+/g, '');
        if (rawCard.length < 12) {
          return res.status(400).json({ message: 'Please enter a valid card number.' });
        }
      } else if (paymentMethod === 'UPI') {
        if (!String(paymentDetails.upiId || '').includes('@')) {
          return res.status(400).json({ message: 'Please enter a valid UPI ID (e.g. name@bank).' });
        }
      }

      // Simulated payment failure check — do NOT reduce stock if payment fails
      if (simulateFailure) {
        return res.status(402).json({
          message: 'Payment authorization failed. Your card/account was not charged and inventory was not reduced.',
          paymentStatus: 'Failed',
        });
      }

      // Atomically reserve/deduct inventory (prevents overselling)
      deducted = await reserveStockForItems(orderItems);

      const isCOD = paymentMethod === 'COD';
      const initialOrderStatus = isCOD ? 'Pending' : 'Confirmed';
      const paymentStatus = isCOD ? 'Pending' : 'Completed';
      const orderNumber = generateOrderNumber();

      const order = new Order({
        orderNumber,
        user: req.user._id,
        items: orderItems,
        subtotal,
        tax,
        shippingCost,
        totalAmount,
        status: initialOrderStatus,
        paymentStatus,
        shippingAddress: {
          fullName: shippingAddress.fullName,
          phone: shippingAddress.phone,
          street: shippingAddress.street,
          city: shippingAddress.city,
          state: shippingAddress.state,
          postalCode: shippingAddress.postalCode,
          country: shippingAddress.country || 'United States',
        },
        notes: String(notes || '').slice(0, 500),
        stockDeducted: true,
        stockRestored: false,
        statusHistory: [
          {
            status: 'Pending',
            note: 'Order created from customer checkout.',
            updatedBy: req.user._id,
            timestamp: new Date(),
          },
          ...(isCOD
            ? []
            : [
                {
                  status: 'Confirmed',
                  note: `Payment confirmed via ${paymentMethod}. Inventory automatically deducted.`,
                  updatedBy: req.user._id,
                  timestamp: new Date(),
                },
              ]),
        ],
      });

      const rawCard = String(paymentDetails.cardNumber || '').replace(/\s+/g, '');
      const payment = new Payment({
        order: order._id,
        user: req.user._id,
        transactionId: generateTransactionId(),
        method: paymentMethod,
        amount: totalAmount,
        status: paymentStatus,
        cardLast4: paymentMethod === 'Card' ? rawCard.slice(-4) : '',
        upiId: paymentMethod === 'UPI' ? String(paymentDetails.upiId || '') : '',
        paidAt: isCOD ? null : new Date(),
      });

      await payment.save();
      order.payment = payment._id;
      await order.save();

      // Record inventory transaction audit entries
      await recordOrderDeductionTransactions(deducted, order, req.user._id);

      // Clear cart
      cart.items = [];
      await cart.save();

      // Save shipping address to user profile if empty
      if (!req.user.address?.street) {
        req.user.phone = req.user.phone || shippingAddress.phone;
        req.user.address = {
          street: shippingAddress.street,
          city: shippingAddress.city,
          state: shippingAddress.state,
          postalCode: shippingAddress.postalCode,
          country: shippingAddress.country || 'United States',
        };
        await req.user.save({ validateBeforeSave: false });
      }

      const populated = await Order.findById(order._id)
        .populate('user', 'name email phone')
        .populate('payment');

      return res.status(201).json({
        message: `Order ${order.orderNumber} placed successfully!`,
        order: populated,
      });
    } catch (err) {
      if (deducted.length > 0 && err.statusCode !== 409) {
        try {
          await rollbackReservedStock(deducted);
        } catch (rbErr) {
          console.error('[Rollback Error]', rbErr);
        }
      }
      return next(err);
    }
  }
);

// GET /api/orders/my - Logged-in customer's order history
router.get('/my', protect, async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user._id })
      .populate('payment')
      .sort({ createdAt: -1 });
    return res.json({ orders });
  } catch (err) {
    return next(err);
  }
});

// GET /api/orders/track/:orderNumber
router.get('/track/:orderNumber', protect, async (req, res, next) => {
  try {
    const orderNumber = req.params.orderNumber.trim().toUpperCase();
    const order = await Order.findOne({ orderNumber })
      .populate('user', 'name email phone')
      .populate('payment')
      .populate('statusHistory.updatedBy', 'name role');

    if (!order) {
      return res.status(404).json({ message: `No order found matching "${orderNumber}".` });
    }
    if (req.user.role !== 'admin' && order.user._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You do not have permission to view this order.' });
    }
    return res.json({ order });
  } catch (err) {
    return next(err);
  }
});

// GET /api/orders - Admin list all orders
router.get('/', protect, authorize('admin'), async (req, res, next) => {
  try {
    const { status, search, startDate, endDate } = req.query;
    const filter = {};
    if (status && status !== 'all') {
      filter.status = status;
    }
    if (search && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { orderNumber: rx },
        { trackingNumber: rx },
        { 'shippingAddress.fullName': rx },
      ];
    }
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
      .populate('user', 'name email phone')
      .populate('payment')
      .sort({ createdAt: -1 });

    return res.json({ orders });
  } catch (err) {
    return next(err);
  }
});

// GET /api/orders/:id
router.get('/:id', protect, async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('user', 'name email phone')
      .populate('payment')
      .populate('statusHistory.updatedBy', 'name role');

    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }
    if (req.user.role !== 'admin' && order.user._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    return res.json({ order });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/orders/:id/status - Admin updates order status
router.patch(
  '/:id/status',
  protect,
  authorize('admin'),
  [
    body('status').isIn(ORDER_STATUSES).withMessage('Invalid order status.'),
    body('note').optional().trim().isLength({ max: 300 }),
    body('trackingNumber').optional().trim().isLength({ max: 60 }),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const { status, note, trackingNumber } = req.body;
      const order = await Order.findById(req.params.id);
      if (!order) {
        return res.status(404).json({ message: 'Order not found.' });
      }

      if (order.status === 'Cancelled' && status !== 'Cancelled') {
        return res.status(400).json({ message: 'Cancelled orders cannot be reopened.' });
      }

      const prevStatus = order.status;
      order.status = status;

      if (trackingNumber !== undefined && trackingNumber.trim()) {
        order.trackingNumber = trackingNumber.trim();
      } else if (status === 'Shipped' && !order.trackingNumber) {
        order.trackingNumber = `CC-TRK-${crypto.randomInt(100000, 999999)}`;
      }

      if (status === 'Delivered' && order.paymentStatus === 'Pending') {
        order.paymentStatus = 'Completed';
        await Payment.findByIdAndUpdate(order.payment, { status: 'Completed', paidAt: new Date() });
      }

      // If transitioning to Cancelled, restore stock exactly once
      if (status === 'Cancelled' && prevStatus !== 'Cancelled' && order.stockDeducted && !order.stockRestored) {
        const claimed = await Order.findOneAndUpdate(
          { _id: order._id, stockRestored: false },
          { $set: { stockRestored: true } },
          { new: true }
        );
        if (claimed) {
          await restoreStockForCancelledOrder(order, req.user._id);
          order.stockRestored = true;
        }
        if (order.paymentStatus === 'Completed') {
          order.paymentStatus = 'Refunded';
          await Payment.findByIdAndUpdate(order.payment, { status: 'Refunded' });
        }
      }

      order.statusHistory.push({
        status,
        note: note || `Order status updated from ${prevStatus} to ${status}.`,
        updatedBy: req.user._id,
        timestamp: new Date(),
      });

      await order.save();

      const populated = await Order.findById(order._id)
        .populate('user', 'name email phone')
        .populate('payment')
        .populate('statusHistory.updatedBy', 'name role');

      return res.json({
        message: `Order ${order.orderNumber} updated to ${status}.`,
        order: populated,
      });
    } catch (err) {
      return next(err);
    }
  }
);

// POST /api/orders/:id/cancel - Customer cancels own Pending/Confirmed order
router.post('/:id/cancel', protect, async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found.' });

    if (req.user.role !== 'admin' && order.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You cannot cancel another user’s order.' });
    }

    if (!['Pending', 'Confirmed'].includes(order.status)) {
      return res.status(400).json({
        message: `Orders in "${order.status}" status can no longer be cancelled online.`,
      });
    }

    order.status = 'Cancelled';
    if (order.stockDeducted && !order.stockRestored) {
      const claimed = await Order.findOneAndUpdate(
        { _id: order._id, stockRestored: false },
        { $set: { stockRestored: true } },
        { new: true }
      );
      if (claimed) {
        await restoreStockForCancelledOrder(order, req.user._id);
        order.stockRestored = true;
      }
    }

    if (order.paymentStatus === 'Completed') {
      order.paymentStatus = 'Refunded';
      await Payment.findByIdAndUpdate(order.payment, { status: 'Refunded' });
    }

    order.statusHistory.push({
      status: 'Cancelled',
      note: req.body.reason || 'Cancelled by customer. Inventory restored.',
      updatedBy: req.user._id,
      timestamp: new Date(),
    });

    await order.save();
    const populated = await Order.findById(order._id).populate('payment');
    return res.json({ message: `Order ${order.orderNumber} has been cancelled and stock restored.`, order: populated });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
