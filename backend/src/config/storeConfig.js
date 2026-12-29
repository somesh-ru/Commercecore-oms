const STORE_DEFAULTS = {
  storeName: 'CommerceCore India',
  currency: 'INR',
  currencySymbol: '₹',
  locale: 'en-IN',
  country: 'India',
  gstRate: 0.18, // 18% GST
  freeShippingThreshold: 2999,
  shippingFee: 149,
  returnWindowDays: 30,
  codEnabled: true,
  allowSimulatedPaymentFailure: process.env.NODE_ENV !== 'production' || process.env.ALLOW_PAYMENT_SIMULATION === 'true',
};

function roundMoney(value) {
  return Number(Number(value || 0).toFixed(2));
}

function calculateOrderTotals(subtotal, overrides = {}) {
  const cleanSubtotal = Math.max(0, roundMoney(subtotal));
  const freeThreshold =
    overrides.freeShippingThreshold !== undefined
      ? Number(overrides.freeShippingThreshold)
      : STORE_DEFAULTS.freeShippingThreshold;
  const flatShipping =
    overrides.shippingFee !== undefined ? Number(overrides.shippingFee) : STORE_DEFAULTS.shippingFee;
  const gstRate = overrides.gstRate !== undefined ? Number(overrides.gstRate) : STORE_DEFAULTS.gstRate;
  const discountAmount = Math.min(cleanSubtotal, Math.max(0, roundMoney(overrides.discountAmount || 0)));
  const taxableSubtotal = roundMoney(cleanSubtotal - discountAmount);

  const shippingCost =
    taxableSubtotal === 0 || taxableSubtotal >= freeThreshold ? 0 : roundMoney(flatShipping);
  const tax = roundMoney(taxableSubtotal * gstRate);
  const totalAmount = roundMoney(taxableSubtotal + shippingCost + tax);

  return {
    subtotal: cleanSubtotal,
    discountAmount,
    taxableSubtotal,
    shippingCost,
    tax,
    gstRate,
    freeShippingThreshold: freeThreshold,
    totalAmount,
  };
}

function getPublicStoreConfig(overrides = {}) {
  return {
    storeName: overrides.storeName || STORE_DEFAULTS.storeName,
    currency: overrides.currency || STORE_DEFAULTS.currency,
    currencySymbol: overrides.currencySymbol || STORE_DEFAULTS.currencySymbol,
    locale: overrides.locale || STORE_DEFAULTS.locale,
    country: overrides.country || STORE_DEFAULTS.country,
    gstRate: overrides.gstRate !== undefined ? overrides.gstRate : STORE_DEFAULTS.gstRate,
    gstPercent: Math.round((overrides.gstRate !== undefined ? overrides.gstRate : STORE_DEFAULTS.gstRate) * 100),
    freeShippingThreshold:
      overrides.freeShippingThreshold !== undefined
        ? overrides.freeShippingThreshold
        : STORE_DEFAULTS.freeShippingThreshold,
    shippingFee:
      overrides.shippingFee !== undefined ? overrides.shippingFee : STORE_DEFAULTS.shippingFee,
    returnWindowDays:
      overrides.returnWindowDays !== undefined
        ? overrides.returnWindowDays
        : STORE_DEFAULTS.returnWindowDays,
    codEnabled: overrides.codEnabled !== undefined ? Boolean(overrides.codEnabled) : STORE_DEFAULTS.codEnabled,
    allowSimulatedPaymentFailure: STORE_DEFAULTS.allowSimulatedPaymentFailure,
  };
}

function getJwtSecret({ allowDemoFallback = false } = {}) {
  const configured = (process.env.JWT_SECRET || '').trim();
  if (configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production' && !allowDemoFallback) {
    throw new Error('FATAL: JWT_SECRET environment variable must be set (minimum 16 characters) in production.');
  }
  if (!globalThis.__ccJwtWarned) {
    globalThis.__ccJwtWarned = true;
    console.warn('[Security] JWT_SECRET not set or shorter than 16 chars; using local/demo fallback secret.');
  }
  return configured || 'commercecore_local_demo_secret_key_change_in_prod';
}

module.exports = {
  STORE_DEFAULTS,
  roundMoney,
  calculateOrderTotals,
  getPublicStoreConfig,
  getJwtSecret,
};
