const daysFromNow = (days) => new Date(Date.now() + days * 86400000);

const item = (name, quantity, unit, expiresIn) => ({
  name,
  quantity,
  unit,
  category: 'Other',
  expiryDate: expiresIn === undefined ? null : daysFromNow(expiresIn),
});

const ingredient = (name, amount, unit = '') => ({ name, amount, unit, aisle: 'Produce' });

const recipe = (id, ingredients, servings = 1) => ({ id, title: `Recipe ${id}`, servings, ingredients });

module.exports = { item, ingredient, recipe };
