const express = require('express');
const authMiddleware = require('../middleware/auth');
const { loadScope } = require('../middleware/access');
const recipes = require('../services/recipes');
const { notifyChange } = require('../services/realtime');
const { ApiError } = require('../utils/apiError');

const router = express.Router();
router.use(authMiddleware, loadScope);

router.param('id', (_req, _res, next, id) => {
  if (!/^\d+$/.test(id)) throw new ApiError(400, 'Invalid recipe id');
  next();
});

// GET /api/recipes
router.get('/', async (req, res) => {
  res.json(await recipes.suggestRecipes(req.user, req.dataId, { fresh: req.query.fresh === '1' }));
});

// GET /api/recipes/:id/info
router.get('/:id/info', async (req, res) => {
  res.json(await recipes.recipeInfo(req.params.id));
});

// POST /api/recipes/:id/cook
router.post('/:id/cook', async (req, res) => {
  const result = await recipes.cook(req.dataId, req.params.id, Number(req.body.servings));
  notifyChange(req, 'pantry');
  res.json(result);
});

module.exports = router;
