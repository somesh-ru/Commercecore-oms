const express = require('express');
const crypto = require('crypto');
const { body } = require('express-validator');
const Order = require('../models/Order');
const { ORDER_STATUSES } = require('../models/Order');
const Payment = require('../models/Payment');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const StoreSettings = require('../models/StoreSettings');
const { STORE_DEFAULTS, calculateOrderTotals } = require('../config/storeConfig');
const { protect, authorize } = require('../middleware/auth');
const { handleValidation } = require('../middleware/errorHandler');
const { validateObjectId, escapeRegex } = require('../middleware/security');
const {
  getPaymentProviderMode,
  createRazorpayOrder,
  verifyRazorpayWebhookSignature,
  verifyRazorpayPaymentSignature,
  sanitizePaymentDetails,
} = require('../utils/paymentProvider');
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

// POST /api/orders/webhook/razorpay — HMAC-SHA256 verified webhook handler
router.post('/webhook/razorpay', async (req, res, next) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = JSON.stringify(req.body || {});
    if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
      return res.status(401).json({ message: 'Invalid webhook signature.' });
    }
    const event = req.body?.event;
    const entity = req.body?.payload?.payment?.entity;
    const txnId = entity?.notes?.commerceCoreTransactionId || entity?.order_id;
    if (txnId) {
      const payment = await Payment.findOne({ transactionId: txnId });
      if (payment) {
        if (event === 'payment.captured') {
          payment.status = 'Completed';
          payment.paidAt = new Date();
          await payment.save();
          await Order.findByIdAndUpdate(payment.order, { paymentStatus: 'Completed', status: 'Confirmed' });
        } else if (event === 'payment.failed') {
          payment.status = 'Failed';
          payment.failureReason = entity?.error_description || 'Gateway reported payment failure.';
          await payment.save();
          await Order.findByIdAndUpdate(payment.order, { paymentStatus: 'Failed' });
        }
      }
    }
    return res.json({ received: true, provider: 'razorpay' });
  } catch (err) {
    return next(err);
  }
});

// GET /api/orders/payment-config — tells checkout which payment mode is active
router.get('/payment-config', (_req, res) => {
  return res.json({
    mode: getPaymentProviderMode(),
    razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
    merchantUpiId: (process.env.MERCHANT_UPI_ID || '').trim(),
    merchantName: (process.env.MERCHANT_NAME || 'CommerceCore India').trim(),
    supportedMethods: ['UPI', 'Card', 'NetBanking', 'COD'],
  });
});

// POST /api/orders/razorpay/create — initiates a real Razorpay INR order for UPI/Card/NetBanking
router.post('/razorpay/create', protect, async (req, res, next) => {
  try {
    if (getPaymentProviderMode() !== 'razorpay') {
      return res.status(400).json({
        message: 'Razorpay is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend/.env or Vercel environment variables.',
      });
    }
    const cart = await Cart.findOne({ user: req.user._id }).populate('items.product');
    if (!cart || !cart.items.length) {
      return res.status(400).json({ message: 'Your shopping cart is empty.' });
    }
    let rawSubtotal = 0;
    for (const item of cart.items) {
      if (!item.product || !item.product.isActive || item.product.stock < item.quantity) {
        return res.status(409).json({ message: `Insufficient stock for ${item.product?.name || 'item'}.` });
      }
      rawSubtotal += item.product.price * item.quantity;
    }
    const settings = await StoreSettings.getOrCreateDefault();
    const totals = calculateOrderTotals(rawSubtotal, settings.toObject());
    const receipt = `CC-${Date.now().toString().slice(-10)}`;
    const rzpOrder = await createRazorpayOrder({
      amountInINR: totals.totalAmount,
      receipt,
      notes: { userId: req.user._id.toString(), email: req.user.email },
    });
    return res.json({
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      totals,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/orders/razorpay/verify — verifies HMAC signature and creates confirmed order atomically
router.post(
  '/razorpay/verify',
  protect,
  [
    body('razorpay_order_id').notEmpty(),
    body('razorpay_payment_id').notEmpty(),
    body('razorpay_signature').notEmpty(),
    body('shippingAddress.fullName').trim().notEmpty(),
    body('shippingAddress.phone').trim().notEmpty(),
    body('shippingAddress.street').trim().notEmpty(),
    body('shippingAddress.city').trim().notEmpty(),
    body('shippingAddress.state').trim().notEmpty(),
    body('shippingAddress.postalCode').trim().notEmpty(),
  ],
  handleValidation,
  async (req, res, next) => {
    let deducted = [];
    let savedPaymentId = null;
    try {
      const {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        shippingAddress,
        paymentMethod = 'UPI',
        notes = '',
      } = req.body;

      const valid = verifyRazorpayPaymentSignature({
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature,
      });
      if (!valid) {
        return res.status(400).json({ message: 'Payment signature verification failed. Order was not created.' });
      }

      const cart = await Cart.findOne({ user: req.user._id }).populate('items.product');
      if (!cart || !cart.items.length) {
        return res.status(400).json({ message: 'Your shopping cart is empty.' });
      }

      const orderItems = cart.items.map((ci) => ({
        product: ci.product._id,
        name: ci.product.name,
        sku: ci.product.sku,
        imageUrl: ci.product.imageUrl || '',
        price: ci.product.price,
        quantity: ci.quantity,
        subtotal: Number((ci.product.price * ci.quantity).toFixed(2)),
      }));
      const rawSubtotal = Number(orderItems.reduce((s, it) => s + it.subtotal, 0).toFixed(2));
      const settings = await StoreSettings.getOrCreateDefault();
      const { subtotal, shippingCost, tax, totalAmount } = calculateOrderTotals(rawSubtotal, settings.toObject());

      deducted = await reserveStockForItems(orderItems);
      const orderNumber = generateOrderNumber();

      const order = new Order({
        orderNumber,
        user: req.user._id,
        items: orderItems,
        subtotal,
        tax,
        shippingCost,
        totalAmount,
        status: 'Confirmed',
        paymentStatus: 'Completed',
        shippingAddress: {
          fullName: shippingAddress.fullName,
          phone: shippingAddress.phone,
          street: shippingAddress.street,
          city: shippingAddress.city,
          state: shippingAddress.state,
          postalCode: shippingAddress.postalCode,
          country: 'India',
        },
        notes: String(notes || '').slice(0, 500),
        stockDeducted: true,
        stockRestored: false,
        statusHistory: [
          { status: 'Pending', note: 'Order initiated via Razorpay Checkout.', updatedBy: req.user._id, timestamp: new Date() },
          { status: 'Confirmed', note: `Razorpay payment verified (${razorpay_payment_id}). Stock deducted.`, updatedBy: req.user._id, timestamp: new Date() },
        ],
      });

      const payment = new Payment({
        order: order._id,
        user: req.user._id,
        transactionId: razorpay_payment_id,
        method: ['UPI', 'Card', 'NetBanking'].includes(paymentMethod) ? paymentMethod : 'UPI',
        amount: totalAmount,
        currency: 'INR',
        status: 'Completed',
        paidAt: new Date(),
      });

      await payment.save();
      savedPaymentId = payment._id;
      order.payment = payment._id;
      await order.save();
      await recordOrderDeductionTransactions(deducted, order, req.user._id);
      cart.items = [];
      await cart.save();

      const populated = await Order.findById(order._id).populate('user', 'name email phone').populate('payment');
      return res.status(201).json({
        message: `Payment verified! Order ${order.orderNumber} confirmed.`,
        order: populated,
      });
    } catch (err) {
      if (savedPaymentId) {
        try {
          await Payment.findByIdAndDelete(savedPaymentId);
        } catch (e) {
          console.error('[Payment Rollback Error]', e);
        }
      }
      if (deducted.length > 0 && err.statusCode !== 409) {
        try {
          await rollbackReservedStock(deducted);
        } catch (e) {
          console.error('[Rollback Error]', e);
        }
      }
      return next(err);
    }
  }
);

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
    let savedPaymentId = null;
    try {
      const {
        shippingAddress,
        paymentMethod,
        paymentDetails = {},
        notes = '',
        simulateFailure = false,
        idempotencyKey = '',
      } = req.body;

      // Idempotency check prevents duplicate orders on double-click or network retry
      const cleanIdempotencyKey = String(req.headers['idempotency-key'] || idempotencyKey || '').trim().slice(0, 128);
      if (cleanIdempotencyKey) {
        const existingOrder = await Order.findOne({ user: req.user._id, idempotencyKey: cleanIdempotencyKey })
          .populate('user', 'name email phone')
          .populate('payment');
        if (existingOrder) {
          return res.status(200).json({
            message: `Order ${existingOrder.orderNumber} already placed.`,
            order: existingOrder,
            duplicatePrevented: true,
          });
        }
      }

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

      const rawSubtotal = Number(orderItems.reduce((sum, it) => sum + it.subtotal, 0).toFixed(2));
      const settings = await StoreSettings.getOrCreateDefault();
      const { subtotal, shippingCost, tax, totalAmount } = calculateOrderTotals(rawSubtotal, settings.toObject());

      // Validate payment details before confirming
      if (paymentMethod === 'Card') {
        const rawCard = String(paymentDetails.cardNumber || '').replace(/\D+/g, '');
        if (rawCard.length < 13 || rawCard.length > 19) {
          return res.status(400).json({ message: 'Please enter a valid 13–16 digit card number.' });
        }
      } else if (paymentMethod === 'UPI') {
        const cleanUpi = String(paymentDetails.upiId || '').trim();
        if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(cleanUpi)) {
          return res.status(400).json({ message: 'Please enter a valid UPI ID (e.g. name@okaxis or name@ybl).' });
        }
      }

      // Simulated payment failure check — gated to dev/simulation mode only
      if (simulateFailure && STORE_DEFAULTS.allowSimulatedPaymentFailure) {
        return res.status(402).json({
          message: 'Payment authorization failed. Your card/account was not charged and inventory was not reduced.',
          paymentStatus: 'Failed',
        });
      }

      // Atomically reserve/deduct inventory (prevents overselling)
      deducted = await reserveStockForItems(orderItems);

      const isCOD = paymentMethod === 'COD';
      const isDirectUpiPending = paymentMethod === 'UPI' && getPaymentProviderMode() === 'direct-upi';
      const cleanUtr = String(paymentDetails.utrNumber || '').trim().replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);
      if (isDirectUpiPending && cleanUtr.length < 8) {
        return res.status(400).json({ message: 'Please enter the UPI Transaction / UTR Reference Number after paying.' });
      }
      const initialOrderStatus = isCOD || isDirectUpiPending ? 'Pending' : 'Confirmed';
      const paymentStatus = isCOD || isDirectUpiPending ? 'Pending' : 'Completed';
      const orderNumber = generateOrderNumber();

      const order = new Order({
        orderNumber,
        ...(cleanIdempotencyKey ? { idempotencyKey: cleanIdempotencyKey } : {}),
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
          country: shippingAddress.country || 'India',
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
          ...(isCOD || isDirectUpiPending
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

      const { cardLast4, upiId } = sanitizePaymentDetails(paymentMethod, paymentDetails);
      const payment = new Payment({
        order: order._id,
        user: req.user._id,
        transactionId: isDirectUpiPending && cleanUtr ? `UTR-${cleanUtr}` : generateTransactionId(),
        method: paymentMethod,
        amount: totalAmount,
        currency: 'INR',
        status: paymentStatus,
        cardLast4,
        upiId,
        paidAt: isCOD || isDirectUpiPending ? null : new Date(),
      });

      await payment.save();
      savedPaymentId = payment._id;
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
          country: shippingAddress.country || 'India',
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
      if (savedPaymentId) {
        try {
          await Payment.findByIdAndDelete(savedPaymentId);
        } catch (payRbErr) {
          console.error('[Payment Rollback Error]', payRbErr);
        }
      }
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
router.get('/:id', protect, validateObjectId('id'), async (req, res, next) => {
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
  validateObjectId('id'),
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
router.post('/:id/cancel', protect, validateObjectId('id'), async (req, res, next) => {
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
