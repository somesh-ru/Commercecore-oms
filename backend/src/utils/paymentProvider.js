const crypto = require('crypto');

function getPaymentProviderMode() {
  if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    return 'razorpay';
  }
  if ((process.env.MERCHANT_UPI_ID || '').trim().includes('@')) {
    return 'direct-upi';
  }
  return 'simulation';
}

function buildDirectUpiLink({ amountInINR, note = 'CommerceCore Order' }) {
  const pa = (process.env.MERCHANT_UPI_ID || '').trim();
  if (!pa || !pa.includes('@')) return '';
  const pn = (process.env.MERCHANT_NAME || 'CommerceCore India').trim();
  const am = Number(amountInINR || 0).toFixed(2);
  const params = new URLSearchParams({ pa, pn, am, cu: 'INR', tn: note });
  return `upi://pay?${params.toString()}`;
}

/**
 * Creates a real Razorpay Order via Razorpay REST API (zero extra npm dependency).
 * Amount must be passed in INR rupees; converted safely to paise (integer).
 */
async function createRazorpayOrder({ amountInINR, receipt, notes = {} }) {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials are not configured on the server.');
  }

  const amountPaise = Math.round(Number(amountInINR) * 100);
  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    throw new Error('Minimum payable amount for Razorpay is ₹1.00.');
  }

  const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: String(receipt || `rcpt_${Date.now()}`).slice(0, 40),
      notes,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.description || 'Failed to create Razorpay payment order.');
  }
  return data;
}

/**
 * Verifies Razorpay webhook HMAC-SHA256 signature using constant-time comparison.
 */
function verifyRazorpayWebhookSignature(rawBody, signatureHeader) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  if (!secret || !signatureHeader || !rawBody) {
    return false;
  }
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const sigBuf = Buffer.from(String(signatureHeader), 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

/**
 * Verifies Razorpay checkout callback signature (order_id|payment_id).
 */
function verifyRazorpayPaymentSignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
  const secret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!secret || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return false;
  }
  const payload = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const sigBuf = Buffer.from(String(razorpaySignature), 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

/**
 * Strips any sensitive PAN/CVV fields so raw card numbers are never stored or logged.
 */
function sanitizePaymentDetails(paymentMethod, paymentDetails = {}) {
  if (paymentMethod === 'Card') {
    const digits = String(paymentDetails.cardNumber || '').replace(/\D+/g, '');
    return { cardLast4: digits.slice(-4), upiId: '' };
  }
  if (paymentMethod === 'UPI') {
    return { cardLast4: '', upiId: String(paymentDetails.upiId || '').trim().slice(0, 100) };
  }
  return { cardLast4: '', upiId: '' };
}

module.exports = {
  getPaymentProviderMode,
  buildDirectUpiLink,
  createRazorpayOrder,
  verifyRazorpayWebhookSignature,
  verifyRazorpayPaymentSignature,
  sanitizePaymentDetails,
};
