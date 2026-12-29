const ingredient = (name, amount, unit, aisle) => ({
  name,
  amount,
  unit,
  aisle,
  original: [amount, unit, name].filter(Boolean).join(' '),
});

//demo sponsors, replace with real ones before launch
//same shape as mapRecipe() in utils/spoonacular.js, ids far above the ones Spoonacular uses
const SPONSORED_RECIPES = [
  {
    id: 9000000001,
    sponsor: 'Demo Pasta',
    sponsorUrl: 'https://example.com/pasta',
    diets: ['vegetarian'],
    contains: ['dairy', 'gluten', 'grain', 'wheat'],
    title: 'Creamy tomato pasta',
    image: null,
    servings: 2,
    readyInMinutes: 20,
    sourceUrl: null,
    summary: 'A quick pasta with a creamy tomato sauce, ready in the time it takes to boil the water.',
    instructions:
      'Boil the pasta in salted water.\nFry the chopped onion and garlic in olive oil until soft.\nAdd the tomatoes and simmer for 10 minutes.\nStir in the cream, then the drained pasta. Top with cheese.',
    ingredients: [
      ingredient('pasta', 200, 'g', 'Pasta and Rice'),
      ingredient('tomato', 3, '', 'Produce'),
      ingredient('onion', 1, '', 'Produce'),
      ingredient('garlic', 2, 'cloves', 'Produce'),
      ingredient('cream', 100, 'ml', 'Milk, Eggs, Other Dairy'),
      ingredient('cheese', 40, 'g', 'Cheese'),
      ingredient('olive oil', 1, 'tbsp', 'Oil, Vinegar, Salad Dressing'),
    ],
  },
  {
    id: 9000000002,
    sponsor: 'Demo Rice',
    sponsorUrl: 'https://example.com/rice',
    diets: ['vegetarian', 'vegan', 'pescetarian', 'gluten free'],
    contains: ['grain'],
    title: 'One-pan vegetable rice',
    image: null,
    servings: 4,
    readyInMinutes: 30,
    sourceUrl: null,
    summary: 'Rice cooked in one pan with whatever vegetables need using up.',
    instructions:
      'Fry the chopped onion, carrot and pepper in oil for 5 minutes.\nAdd the rice and stir for a minute.\nPour in 600 ml of water, cover and simmer for 18 minutes.\nRest for 5 minutes and season.',
    ingredients: [
      ingredient('rice', 300, 'g', 'Pasta and Rice'),
      ingredient('onion', 1, '', 'Produce'),
      ingredient('carrot', 2, '', 'Produce'),
      ingredient('bell pepper', 1, '', 'Produce'),
      ingredient('olive oil', 2, 'tbsp', 'Oil, Vinegar, Salad Dressing'),
    ],
  },
];

const PARTNERS = [
  {
    id: 'amazon',
    name: 'Amazon',
    link: (query) => {
      const url = new URL('https://www.amazon.pl/s');
      url.searchParams.set('k', query);
      if (process.env.AMAZON_TAG) url.searchParams.set('tag', process.env.AMAZON_TAG);
      return url.href;
    },
  },
];

module.exports = { SPONSORED_RECIPES, PARTNERS };
