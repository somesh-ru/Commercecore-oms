const mongoose = require('mongoose');
const { STORE_DEFAULTS } = require('../config/storeConfig');

const storeSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'default',
      unique: true,
      immutable: true,
    },
    storeName: {
      type: String,
      default: STORE_DEFAULTS.storeName,
      trim: true,
      maxlength: 80,
    },
    currency: {
      type: String,
      default: STORE_DEFAULTS.currency,
      enum: ['INR'],
    },
    gstRate: {
      type: Number,
      default: STORE_DEFAULTS.gstRate,
      min: 0,
      max: 0.28,
    },
    freeShippingThreshold: {
      type: Number,
      default: STORE_DEFAULTS.freeShippingThreshold,
      min: 0,
    },
    shippingFee: {
      type: Number,
      default: STORE_DEFAULTS.shippingFee,
      min: 0,
    },
    returnWindowDays: {
      type: Number,
      default: STORE_DEFAULTS.returnWindowDays,
      min: 0,
      max: 90,
    },
    codEnabled: {
      type: Boolean,
      default: STORE_DEFAULTS.codEnabled,
    },
    supportEmail: {
      type: String,
      default: 'support@commercecore.in',
      trim: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

storeSettingsSchema.statics.getOrCreateDefault = async function getOrCreateDefault() {
  return this.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: { key: 'default' } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

module.exports = mongoose.model('StoreSettings', storeSettingsSchema);
