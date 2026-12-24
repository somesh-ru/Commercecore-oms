const express = require('express');
const { body } = require('express-validator');
const User = require('../models/User');
const { signToken, protect } = require('../middleware/auth');
const { handleValidation } = require('../middleware/errorHandler');

const router = express.Router();

// POST /api/auth/register
router.post(
  '/register',
  [
    body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Name must be between 2 and 80 characters.'),
    body('email').trim().isEmail().withMessage('Please enter a valid email address.').normalizeEmail(),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters.'),
    body('phone').optional().trim(),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const { name, email, password, phone, address } = req.body;
      const existing = await User.findOne({ email });
      if (existing) {
        return res.status(409).json({ message: 'An account with this email already exists.' });
      }

      const user = await User.create({
        name,
        email,
        password,
        phone: phone || '',
        address: address || {},
        role: 'customer',
        lastLogin: new Date(),
      });

      const token = signToken(user);
      return res.status(201).json({
        message: 'Account created successfully.',
        token,
        user: user.toJSON(),
      });
    } catch (err) {
      return next(err);
    }
  }
);

// POST /api/auth/login
router.post(
  '/login',
  [
    body('email').trim().isEmail().withMessage('Please enter a valid email address.').normalizeEmail(),
    body('password').notEmpty().withMessage('Password is required.'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const { email, password } = req.body;
      const user = await User.findOne({ email }).select('+password');
      if (!user) {
        return res.status(401).json({ message: 'Invalid email or password.' });
      }
      if (!user.isActive) {
        return res.status(403).json({ message: 'This account has been deactivated. Contact support.' });
      }

      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        return res.status(401).json({ message: 'Invalid email or password.' });
      }

      user.lastLogin = new Date();
      await user.save({ validateBeforeSave: false });

      const token = signToken(user);
      return res.json({
        message: 'Signed in successfully.',
        token,
        user: user.toJSON(),
      });
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/auth/me
router.get('/me', protect, async (req, res) => {
  return res.json({ user: req.user.toJSON() });
});

// PUT /api/auth/profile
router.put(
  '/profile',
  protect,
  [
    body('name').optional().trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2–80 characters.'),
    body('phone').optional().trim(),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const { name, phone, address } = req.body;
      if (name) req.user.name = name;
      if (phone !== undefined) req.user.phone = phone;
      if (address && typeof address === 'object') {
        req.user.address = {
          street: address.street ?? req.user.address?.street ?? '',
          city: address.city ?? req.user.address?.city ?? '',
          state: address.state ?? req.user.address?.state ?? '',
          postalCode: address.postalCode ?? req.user.address?.postalCode ?? '',
          country: address.country ?? req.user.address?.country ?? 'United States',
        };
      }
      await req.user.save();
      return res.json({ message: 'Profile updated.', user: req.user.toJSON() });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
