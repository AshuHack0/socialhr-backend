const mongoose = require('mongoose');

const { DEPARTMENTS, HOLIDAY_TYPES } = require('../config/constants');

const holidaySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    date: {
      type: Date,
      required: true,
    },
    type: {
      type: String,
      enum: HOLIDAY_TYPES,
      default: 'PUBLIC',
    },
    isRecurringYearly: {
      type: Boolean,
      default: false,
    },
    applicableTo: {
      type: [String],
      enum: DEPARTMENTS,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    collection: 'holidays',
    timestamps: true,
  }
);

holidaySchema.index({ date: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Holiday', holidaySchema);
