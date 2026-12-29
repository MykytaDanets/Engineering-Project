const { levenshtein, singular } = require('./text');

const words = (list) => new Set(list.split(' '));

//say nothing about which product it is
const NEUTRAL = words(
  'fresh organic large small medium big ripe raw cooked chopped diced sliced minced grated shredded crushed peeled frozen canned can jar pack packet dried whole boneless skinless lean extra virgin salted unsalted plain low reduced fat free nonfat skim skimmed semi light all purpose of a an the or and',
);
const COLORS = words('red white yellow brown');
const COLOR_MATTERS = words('wine vinegar pepper sugar rice bean meat chocolate');

//"chicken" and "chicken breast", "garlic" and "garlic clove"
const PARTS = words('breast thigh leg wing drumstick fillet steak mince clove leaf leave yolk white');

//the last word alone doesn't name a product, "soy sauce" is not "tomato sauce"
const VAGUE = words(
  'sauce broth stock juice powder paste seed vinegar syrup seasoning extract mix spice jam soup flake dressing',
);

//these words make it a different product
const DIFFERENT = {
  milk: words('coconut almond soy soya oat rice cashew condensed evaporated'),
  butter: words('peanut almond cashew apple cocoa nut'),
  cream: words('ice coconut'),
  cheese: words('cream cottage'),
  flour: words('almond coconut rice corn chickpea'),
  potato: words('sweet'),
  onion: words('green spring'),
  bean: words('green coffee vanilla'),
  pepper: words('bell chili cayenne jalapeno'),
  oil: words('sesame coconut chili truffle'),
};

function parse(name) {
  const all = name
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter(Boolean)
    .map(singular);
  const head = all[all.length - 1] ?? '';
  const ignored = (w) => NEUTRAL.has(w) || (COLORS.has(w) && !COLOR_MATTERS.has(head));
  return { head, details: new Set(all.slice(0, -1).filter((w) => !ignored(w))) };
}

const sameWord = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && levenshtein(a, b) <= 1);
const isSubset = (small, big) => [...small].every((w) => big.has(w));

//"chicken" is all of "chicken breast" except the part
function isPartOf(whole, part) {
  return (
    PARTS.has(part.head) &&
    part.details.has(whole.head) &&
    isSubset(whole.details, part.details) &&
    part.details.size === whole.details.size + 1
  );
}

function sameIngredient(nameA, nameB) {
  if (singular(nameA) === singular(nameB)) return true;
  const a = parse(nameA);
  const b = parse(nameB);
  if (isPartOf(a, b) || isPartOf(b, a)) return true;
  if (!sameWord(a.head, b.head)) return false;

  const [general, specific] = a.details.size <= b.details.size ? [a, b] : [b, a];
  if (!isSubset(general.details, specific.details)) return false;
  const extra = [...specific.details].filter((w) => !general.details.has(w));
  if (extra.length && VAGUE.has(general.head)) return false;
  return !extra.some((w) => DIFFERENT[general.head]?.has(w));
}

module.exports = { sameIngredient };
