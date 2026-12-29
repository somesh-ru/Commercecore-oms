const express = require('express');
const { body } = require('express-validator');
const Category = require('../models/Category');
const Product = require('../models/Product');
const { protect, authorize } = require('../middleware/auth');
const { handleValidation } = require('../middleware/errorHandler');
const { validateObjectId } = require('../middleware/security');

const router = express.Router();

// GET /api/categories
router.get('/', async (req, res, next) => {
  try {
    const includeInactive = req.query.includeInactive === 'true';
    const filter = includeInactive ? {} : { isActive: true };
    const categories = await Category.find(filter).sort({ name: 1 }).lean();

    const counts = await Product.aggregate([
      { $group: { _id: '$category', productCount: { $sum: 1 }, totalStock: { $sum: '$stock' } } },
    ]);
    const countMap = Object.fromEntries(counts.map((c) => [c._id.toString(), c]));

    const enriched = categories.map((cat) => ({
      ...cat,
      productCount: countMap[cat._id.toString()]?.productCount || 0,
      totalStock: countMap[cat._id.toString()]?.totalStock || 0,
    }));

    return res.json({ categories: enriched });
  } catch (err) {
    return next(err);
  }
});

// POST /api/categories (Admin)
router.post(
  '/',
  protect,
  authorize('admin'),
  [
    body('name').trim().isLength({ min: 2, max: 60 }).withMessage('Category name must be 2–60 characters.'),
    body('description').optional().trim().isLength({ max: 300 }).withMessage('Description max 300 chars.'),
    body('icon').optional().trim(),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const { name, description, icon, isActive } = req.body;
      const category = await Category.create({
        name,
        description: description || '',
        icon: icon || 'Package',
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      });
      return res.status(201).json({ message: 'Category created successfully.', category });
    } catch (err) {
      return next(err);
    }
  }
);

// PUT /api/categories/:id (Admin)
router.put(
  '/:id',
  protect,
  authorize('admin'),
  validateObjectId('id'),
  [
    body('name').optional().trim().isLength({ min: 2, max: 60 }).withMessage('Category name must be 2–60 characters.'),
    body('description').optional().trim().isLength({ max: 300 }),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const category = await Category.findById(req.params.id);
      if (!category) return res.status(404).json({ message: 'Category not found.' });

      if (req.body.name !== undefined) category.name = req.body.name;
      if (req.body.description !== undefined) category.description = req.body.description;
      if (req.body.icon !== undefined) category.icon = req.body.icon;
      if (req.body.isActive !== undefined) category.isActive = Boolean(req.body.isActive);

      await category.save();
      return res.json({ message: 'Category updated successfully.', category });
    } catch (err) {
      return next(err);
    }
  }
);

// DELETE /api/categories/:id (Admin)
router.delete('/:id', protect, authorize('admin'), validateObjectId('id'), async (req, res, next) => {
  try {
    const linkedCount = await Product.countDocuments({ category: req.params.id });
    if (linkedCount > 0) {
      return res.status(400).json({
        message: `Cannot delete category because ${linkedCount} product(s) are assigned to it. Reassign or remove them first.`,
      });
    }

    const deleted = await Category.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Category not found.' });
    return res.json({ message: 'Category deleted successfully.' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
