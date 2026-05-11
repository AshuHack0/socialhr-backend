const mongoose = require('mongoose');

const roundNumber = (value) => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

const toNumber = (value) => {
  if (value === null || typeof value === 'undefined') {
    return 0;
  }

  if (typeof value === 'number') {
    return roundNumber(value);
  }

  if (typeof value === 'string') {
    return roundNumber(Number(value));
  }

  if (typeof value?.toString === 'function') {
    return roundNumber(Number(value.toString()));
  }

  return 0;
};

const toDecimal = (value = 0) => mongoose.Types.Decimal128.fromString(roundNumber(value).toFixed(2));

const addNumbers = (...values) => roundNumber(values.reduce((total, value) => total + toNumber(value), 0));
const subtractNumbers = (startingValue, ...values) =>
  roundNumber(values.reduce((total, value) => total - toNumber(value), toNumber(startingValue)));

const isPlainObject = (value) => Object.prototype.toString.call(value) === '[object Object]';

const normalizeDecimals = (value) => {
  if (Array.isArray(value)) {
    return value.map(normalizeDecimals);
  }

  if (value instanceof Date) {
    return value;
  }

  if (value instanceof mongoose.Types.ObjectId) {
    return value.toString();
  }

  if (value instanceof mongoose.Types.Decimal128) {
    return toNumber(value);
  }

  if (isPlainObject(value)) {
    if (Object.keys(value).length === 1 && typeof value.$numberDecimal !== 'undefined') {
      return toNumber(value.$numberDecimal);
    }

    return Object.entries(value).reduce((accumulator, [key, nestedValue]) => {
      accumulator[key] = normalizeDecimals(nestedValue);
      return accumulator;
    }, {});
  }

  return value;
};

const attachDecimalTransform = (schema) => {
  const transform = (_, ret) => normalizeDecimals(ret);

  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform,
  });

  schema.set('toObject', {
    virtuals: true,
    versionKey: false,
    transform,
  });
};

module.exports = {
  addNumbers,
  attachDecimalTransform,
  normalizeDecimals,
  roundNumber,
  subtractNumbers,
  toDecimal,
  toNumber,
};
