const express = require('express');
const authMiddleware = require('../middleware/auth');
const { loadScope } = require('../middleware/access');
const pantry = require('../services/pantry');
const { notifyChange } = require('../services/realtime');

const router = express.Router();
router.use(authMiddleware, loadScope);

// GET /api/pantry
router.get('/', async (req, res) => {
  res.json(await pantry.getItems(req.dataId));
});

// POST /api/pantry/items
router.post('/items', async (req, res) => {
  const item = await pantry.addItem(req.dataId, req.body);
  notifyChange(req, 'pantry');
  res.status(201).json(item);
});

// PUT /api/pantry/items/:itemId
router.put('/items/:itemId', async (req, res) => {
  const item = await pantry.updateItem(req.dataId, req.params.itemId, req.body);
  notifyChange(req, 'pantry');
  res.json(item);
});

// POST /api/pantry/items/remove
router.post('/items/remove', async (req, res) => {
  const removed = await pantry.removeItems(req.dataId, req.body.ids);
  notifyChange(req, 'pantry');
  res.json({ removed });
});

// DELETE /api/pantry/items/:itemId
router.delete('/items/:itemId', async (req, res) => {
  await pantry.removeItem(req.dataId, req.params.itemId);
  notifyChange(req, 'pantry');
  res.json({ message: 'Item removed' });
});

module.exports = router;
