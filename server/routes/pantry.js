const express = require('express');
const Pantry = require('../models/Pantry');
const authMiddleware = require('../middleware/auth');
const { loadScope } = require('../middleware/plan');
const { notifyChange } = require('../utils/realtime');
const { validateItem } = require('../utils/pantryItem');
const { MAX_PANTRY_ITEMS } = require('../config/pantry');

const router = express.Router();
router.use(authMiddleware, loadScope);

async function getOrCreatePantry(userId) {
  let pantry = await Pantry.findOne({ userId });
  if (!pantry) pantry = await Pantry.create({ userId, items: [] });
  return pantry;
}

// GET /api/pantry
router.get('/', async (req, res) => {
  try {
    const pantry = await getOrCreatePantry(req.dataId);
    res.json(pantry.items);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

const toItem = ({ name, quantity, unit, category, expiryDate }) => ({
  name: name.trim(),
  quantity: Number(quantity),
  unit,
  category,
  expiryDate: expiryDate ? new Date(expiryDate) : null,
});

// POST /api/pantry/items
router.post('/items', async (req, res) => {
  const error = validateItem(req.body);
  if (error) return res.status(400).json({ message: error });
  try {
    const pantry = await getOrCreatePantry(req.dataId);
    if (pantry.items.length >= MAX_PANTRY_ITEMS) return res.status(400).json({ message: `A pantry can have at most ${MAX_PANTRY_ITEMS} items` });
    pantry.items.push(toItem(req.body));
    await pantry.save();
    notifyChange(req, 'pantry');
    res.status(201).json(pantry.items[pantry.items.length - 1]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/pantry/items/:itemId
router.put('/items/:itemId', async (req, res) => {
  const error = validateItem(req.body);
  if (error) return res.status(400).json({ message: error });
  try {
    const pantry = await Pantry.findOne({ userId: req.dataId });
    if (!pantry) return res.status(404).json({ message: 'Pantry not found' });

    const item = pantry.items.id(req.params.itemId);
    if (!item) return res.status(404).json({ message: 'Item not found' });

    const changes = toItem(req.body);
    if (changes.expiryDate?.getTime() !== item.expiryDate?.getTime()) item.reminded = false;
    item.set(changes);

    await pantry.save();
    notifyChange(req, 'pantry');
    res.json(item);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/pantry/items/remove
router.post('/items/remove', async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ message: 'No items selected' });
  try {
    const pantry = await Pantry.findOne({ userId: req.dataId });
    if (!pantry) return res.status(404).json({ message: 'Pantry not found' });

    const remove = new Set(ids.map(String));
    const before = pantry.items.length;
    pantry.items = pantry.items.filter((i) => !remove.has(i._id.toString()));
    await pantry.save();
    notifyChange(req, 'pantry');
    res.json({ removed: before - pantry.items.length });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/pantry/items/:itemId
router.delete('/items/:itemId', async (req, res) => {
  try {
    const pantry = await Pantry.findOne({ userId: req.dataId });
    if (!pantry) return res.status(404).json({ message: 'Pantry not found' });

    const item = pantry.items.id(req.params.itemId);
    if (!item) return res.status(404).json({ message: 'Item not found' });

    item.deleteOne();
    await pantry.save();
    notifyChange(req, 'pantry');
    res.json({ message: 'Item removed' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
