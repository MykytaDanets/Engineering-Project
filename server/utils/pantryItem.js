const { CATEGORIES, UNITS } = require('../config/pantry');
const { isObject, isText } = require('./validate');

const MAX_NAME = 100;
const MAX_QUANTITY = 100000;

function validQuantity(value) {
  if (typeof value !== 'number' && !isText(value, 20)) return false;
  return Number(value) >= 0 && Number(value) <= MAX_QUANTITY;
}

function validExpiry(value) {
  if (value == null || value === '') return true;
  if (typeof value !== 'string') return false;
  const year = new Date(value).getUTCFullYear();
  return year >= 2000 && year <= 2100;
}

function validateItem(item) {
  if (!isObject(item) || !isText(item.name, MAX_NAME)) return `Every item needs a name of up to ${MAX_NAME} characters`;
  const name = item.name.trim();
  if (!validQuantity(item.quantity)) return `Invalid quantity for "${name}"`;
  if (!UNITS.includes(item.unit)) return `Invalid unit for "${name}"`;
  if (!CATEGORIES.includes(item.category)) return `Invalid category for "${name}"`;
  if (!validExpiry(item.expiryDate)) return `Invalid expiry date for "${name}"`;
  return null;
}

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

module.exports = { validateItem, capitalize, MAX_NAME, MAX_QUANTITY };
