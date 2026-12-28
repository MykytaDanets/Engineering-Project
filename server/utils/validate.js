const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const isEmail = (value) => isText(value, 254) && EMAIL.test(value.trim());

module.exports = { isObject, isText, isEmail };
