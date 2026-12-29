const express = require('express');
const { body } = require('express-validator');
const StoreSettings = require('../models/StoreSettings');
const { getPublicStoreConfig } = require('../config/storeConfig');
const { protect, authorize } = require('../middleware/auth');
const { handleValidation } = require('../middleware/errorHandler');

const router = express.Router();

// GET /api/settings/public — safe public store config (GST, INR, shipping threshold)
router.get('/public', async (_req, res, next) => {
  try {
    const settings = await StoreSettings.getOrCreateDefault();
    return res.json({ config: getPublicStoreConfig(settings.toObject()) });
  } catch (err) {
    return next(err);
  }
});

// GET /api/settings — admin full settings view
router.get('/', protect, authorize('admin'), async (_req, res, next) => {
  try {
    const settings = await StoreSettings.getOrCreateDefault();
    return res.json({ settings: settings.toObject(), config: getPublicStoreConfig(settings.toObject()) });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/settings — admin update GST / shipping / store config
router.put(
  '/',
  protect,
  authorize('admin'),
  [
    body('storeName').optional().trim().isLength({ min: 2, max: 80 }),
    body('gstRate').optional().isFloat({ min: 0, max: 0.28 }).withMessage('GST rate must be between 0% and 28% (0 to 0.28).'),
    body('freeShippingThreshold').optional().isFloat({ min: 0 }).withMessage('Free shipping threshold must be >= 0.'),
    body('shippingFee').optional().isFloat({ min: 0 }).withMessage('Shipping fee must be >= 0.'),
    body('returnWindowDays').optional().isInt({ min: 0, max: 90 }),
    body('codEnabled').optional().isBoolean(),
    body('supportEmail').optional().trim().isEmail(),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const settings = await StoreSettings.getOrCreateDefault();
      const allowed = ['storeName', 'gstRate', 'freeShippingThreshold', 'shippingFee', 'returnWindowDays', 'codEnabled', 'supportEmail'];
      for (const field of allowed) {
        if (req.body[field] !== undefined) {
          settings[field] = req.body[field];
        }
      }
      settings.updatedBy = req.user._id;
      await settings.save();
      return res.json({
        message: 'Store settings updated successfully.',
        settings: settings.toObject(),
        config: getPublicStoreConfig(settings.toObject()),
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
