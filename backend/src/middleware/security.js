const mongoose = require('mongoose');

/**
 * Helmet-equivalent security headers without adding heavy external dependencies.
 */
function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-XSS-Protection', '0');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

/**
 * Recursively strips MongoDB operator keys ($gt, $ne, $where, etc.) and dotted keys
 * from request payloads to prevent NoSQL injection.
 */
function stripDangerousKeys(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i += 1) {
      stripDangerousKeys(obj[i]);
    }
    return obj;
  }
  for (const key of Object.keys(obj)) {
    if (key.startsWith('$') || key.includes('.')) {
      delete obj[key];
    } else if (typeof obj[key] === 'object' && obj[key] !== null) {
      stripDangerousKeys(obj[key]);
    }
  }
  return obj;
}

function sanitizeInput(req, _res, next) {
  if (req.body) stripDangerousKeys(req.body);
  if (req.query) stripDangerousKeys(req.query);
  if (req.params) stripDangerousKeys(req.params);
  next();
}

/**
 * Lightweight in-memory sliding-window rate limiter (per IP + route bucket).
 */
function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 60, message = 'Too many requests. Please try again later.' } = {}) {
  const buckets = new Map();

  return (req, res, next) => {
    const now = Date.now();
    // Periodically prune expired keys so memory stays bounded
    if (buckets.size > 5000) {
      for (const [k, entry] of buckets.entries()) {
        if (entry.resetAt <= now) buckets.delete(k);
      }
    }

    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const ip = forwarded || req.ip || req.socket?.remoteAddress || 'unknown';
    const current = buckets.get(ip);

    if (!current || current.resetAt <= now) {
      buckets.set(ip, { count: 1, resetAt: now + windowMs });
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - 1)));
      return next();
    }

    current.count += 1;
    const remaining = Math.max(0, max - current.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (current.count > max) {
      const retrySec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      return res.status(429).json({ message });
    }

    return next();
  };
}

/**
 * Validates that a route parameter is a valid MongoDB ObjectId before hitting Mongoose.
 */
function validateObjectId(paramName = 'id') {
  return (req, res, next) => {
    const val = String(req.params[paramName] || '').trim();
    if (!mongoose.Types.ObjectId.isValid(val)) {
      return res.status(400).json({ message: `Invalid identifier format for ${paramName}.` });
    }
    return next();
  };
}

function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = {
  securityHeaders,
  sanitizeInput,
  createRateLimiter,
  validateObjectId,
  escapeRegex,
};
