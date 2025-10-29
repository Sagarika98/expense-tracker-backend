const express = require('express');
const { body, validationResult } = require('express-validator');
const auth = require('../middleware/auth');
const Expense = require('../models/Expense');


const router = express.Router();


// Create expense (POST)
router.post(
  '/',
  auth,
  [
    body('title', 'Title is required').notEmpty(),
    body('amount', 'Amount is required and must be a number').isFloat({ gt: 0 }),
    body('category', 'Category is required').notEmpty(),
    body('date', 'Date is required and must be a valid date').isISO8601(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });


    const { title, amount, category, date, notes } = req.body;
    try {
      const expense = new Expense({
        user: req.user.id,
        title,
        amount,
        category,
        date,
        notes,
      });


      await expense.save();
      res.status(201).json(expense);
    } catch (err) {
      console.error(err.message);
      res.status(500).send('Server error');
    }
  }
);

// Get all expenses for user, with optional filters (GET)
// Query params: category, startDate, endDate, q (text search), page, limit
router.get('/', auth, async (req, res) => {
  try {
    const { category, startDate, endDate, q, page = 1, limit = 50 } = req.query;
    const filter = { user: req.user.id };


    if (category) filter.category = category;


    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) filter.date.$lte = new Date(endDate);
    }


    if (q) {
      // simple text search over title and notes
      filter.$or = [
        { title: { $regex: q, $options: 'i' } },
        { notes: { $regex: q, $options: 'i' } },
      ];
    }


    const expenses = await Expense.find(filter)
      .sort({ date: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));


    res.json(expenses);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});


// Get single expense by id
router.get('/:id', auth, async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id);
    if (!expense) return res.status(404).json({ msg: 'Expense not found' });
    if (expense.user.toString() !== req.user.id) return res.status(403).json({ msg: 'Access denied' });
    res.json(expense);
  } catch (err) {
    console.error(err.message);
    if (err.kind === 'ObjectId') return res.status(404).json({ msg: 'Expense not found' });
    res.status(500).send('Server error');
  }
});


// Edit expense (PUT)
router.put(
  '/:id',
  auth,
  [
    body('title').optional().notEmpty().withMessage('Title cannot be empty'),
    body('amount').optional().isFloat({ gt: 0 }).withMessage('Amount must be > 0'),
    body('category').optional().notEmpty().withMessage('Category cannot be empty'),
    body('date').optional().isISO8601().withMessage('Invalid date'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });


    try {
      let expense = await Expense.findById(req.params.id);
      if (!expense) return res.status(404).json({ msg: 'Expense not found' });
      if (expense.user.toString() !== req.user.id) return res.status(403).json({ msg: 'Access denied' });


      const updateFields = ['title', 'amount', 'category', 'date', 'notes'];
      updateFields.forEach((f) => {
        if (req.body[f] !== undefined) expense[f] = req.body[f];
      });


      await expense.save();
      res.json(expense);
    } catch (err) {
      console.error(err.message);
      if (err.kind === 'ObjectId') return res.status(404).json({ msg: 'Expense not found' });
      res.status(500).send('Server error');
    }
  }
);


// Delete expense (DELETE)
router.delete('/:id', auth, async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id);
    if (!expense) return res.status(404).json({ msg: 'Expense not found' });
    if (expense.user.toString() !== req.user.id) return res.status(403).json({ msg: 'Access denied' });


    await expense.deleteOne();
    res.json({ msg: 'Expense removed' });
  } catch (err) {
    console.error(err.message);
    if (err.kind === 'ObjectId') return res.status(404).json({ msg: 'Expense not found' });
    res.status(500).send('Server error');
  }
});


module.exports = router;