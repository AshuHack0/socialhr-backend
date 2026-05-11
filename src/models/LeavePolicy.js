const mongoose = require('mongoose');

const { DEPARTMENTS, LEAVE_ACCRUAL_TYPES } = require('../config/constants');
const { attachDecimalTransform, toDecimal } = require('../utils/decimal');

const leavePolicySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    departmentId: {
      type: String,
      enum: DEPARTMENTS,
      default: null,
    },
    roleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Role',
      default: null,
    },
    leaveTypeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LeaveType',
      required: true,
    },
    entitledDays: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      default: toDecimal(0),
    },
    accrualType: {
      type: String,
      enum: LEAVE_ACCRUAL_TYPES,
      default: 'UPFRONT',
    },
    probationEligible: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: 'leave_policies',
    timestamps: true,
  }
);

attachDecimalTransform(leavePolicySchema);

module.exports = mongoose.model('LeavePolicy', leavePolicySchema);
