const mongoose = require('mongoose');

const { LEAVE_BALANCE_TRANSACTION_TYPES } = require('../config/constants');
const { attachDecimalTransform, toDecimal } = require('../utils/decimal');

const leaveBalanceTransactionSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    leaveTypeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LeaveType',
      required: true,
    },
    year: {
      type: Number,
      required: true,
    },
    transactionType: {
      type: String,
      enum: LEAVE_BALANCE_TRANSACTION_TYPES,
      required: true,
    },
    days: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      default: toDecimal(0),
    },
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Leave',
      default: null,
    },
    note: {
      type: String,
      default: null,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'leave_balance_transactions',
    timestamps: false,
  }
);

attachDecimalTransform(leaveBalanceTransactionSchema);

module.exports = mongoose.model('LeaveBalanceTransaction', leaveBalanceTransactionSchema);
