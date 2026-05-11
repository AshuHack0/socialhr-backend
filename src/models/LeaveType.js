const mongoose = require('mongoose');

const { LEAVE_APPLICABLE_GENDERS } = require('../config/constants');
const { attachDecimalTransform, toDecimal } = require('../utils/decimal');

const leaveTypeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
    },
    maxDaysPerYear: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      default: toDecimal(0),
    },
    maxDaysPerRequest: {
      type: mongoose.Schema.Types.Decimal128,
      default: null,
    },
    carryForwardAllowed: {
      type: Boolean,
      default: false,
    },
    carryForwardMaxDays: {
      type: mongoose.Schema.Types.Decimal128,
      default: null,
    },
    requiresDocument: {
      type: Boolean,
      default: false,
    },
    documentRequiredAfterDays: {
      type: mongoose.Schema.Types.Decimal128,
      default: null,
    },
    isPaid: {
      type: Boolean,
      default: true,
    },
    allowNegativeBalance: {
      type: Boolean,
      default: false,
    },
    applicableGender: {
      type: String,
      enum: LEAVE_APPLICABLE_GENDERS,
      default: 'ALL',
    },
    minDaysNotice: {
      type: Number,
      default: 0,
    },
    retroactiveAllowed: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    collection: 'leave_types',
    timestamps: true,
  }
);

attachDecimalTransform(leaveTypeSchema);

module.exports = mongoose.model('LeaveType', leaveTypeSchema);
