const mongoose = require('mongoose');

const { attachDecimalTransform, toDecimal } = require('../utils/decimal');

const shiftSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    startTime: {
      type: String,
      required: true,
    },
    endTime: {
      type: String,
      required: true,
    },
    totalHours: {
      type: mongoose.Schema.Types.Decimal128,
      default: toDecimal(8),
    },
    gracePeriodMinutes: {
      type: Number,
      default: 15,
    },
    isOvernight: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    weekendDays: {
      type: [Number],
      default: undefined,
    },
  },
  {
    collection: 'shifts',
    timestamps: true,
  }
);

attachDecimalTransform(shiftSchema);

module.exports = mongoose.model('Shift', shiftSchema);
