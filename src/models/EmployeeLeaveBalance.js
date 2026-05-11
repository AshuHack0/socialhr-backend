const mongoose = require('mongoose');

const { addNumbers, attachDecimalTransform, subtractNumbers, toDecimal, toNumber } = require('../utils/decimal');

const employeeLeaveBalanceSchema = new mongoose.Schema(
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
    entitledDays: {
      type: mongoose.Schema.Types.Decimal128,
      default: toDecimal(0),
    },
    usedDays: {
      type: mongoose.Schema.Types.Decimal128,
      default: toDecimal(0),
    },
    pendingDays: {
      type: mongoose.Schema.Types.Decimal128,
      default: toDecimal(0),
    },
    carriedForwardDays: {
      type: mongoose.Schema.Types.Decimal128,
      default: toDecimal(0),
    },
    adjustedDays: {
      type: mongoose.Schema.Types.Decimal128,
      default: toDecimal(0),
    },
    availableDays: {
      type: mongoose.Schema.Types.Decimal128,
      default: toDecimal(0),
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'employee_leave_balances',
    timestamps: true,
  }
);

employeeLeaveBalanceSchema.index({ employeeId: 1, leaveTypeId: 1, year: 1 }, { unique: true });

employeeLeaveBalanceSchema.pre('save', function preSave(next) {
  this.availableDays = toDecimal(
    subtractNumbers(
      addNumbers(this.entitledDays, this.carriedForwardDays, this.adjustedDays),
      this.usedDays,
      this.pendingDays
    )
  );

  next();
});

employeeLeaveBalanceSchema.virtual('availableDaysComputed').get(function availableDaysComputed() {
  return subtractNumbers(
    addNumbers(this.entitledDays, this.carriedForwardDays, this.adjustedDays),
    this.usedDays,
    this.pendingDays
  );
});

employeeLeaveBalanceSchema.methods.applySnapshot = function applySnapshot({
  entitledDays,
  usedDays,
  pendingDays,
  carriedForwardDays,
  adjustedDays,
}) {
  if (typeof entitledDays !== 'undefined') {
    this.entitledDays = toDecimal(entitledDays);
  }

  if (typeof usedDays !== 'undefined') {
    this.usedDays = toDecimal(usedDays);
  }

  if (typeof pendingDays !== 'undefined') {
    this.pendingDays = toDecimal(pendingDays);
  }

  if (typeof carriedForwardDays !== 'undefined') {
    this.carriedForwardDays = toDecimal(carriedForwardDays);
  }

  if (typeof adjustedDays !== 'undefined') {
    this.adjustedDays = toDecimal(adjustedDays);
  }

  this.availableDays = toDecimal(
    subtractNumbers(
      addNumbers(
        toNumber(this.entitledDays),
        toNumber(this.carriedForwardDays),
        toNumber(this.adjustedDays)
      ),
      toNumber(this.usedDays),
      toNumber(this.pendingDays)
    )
  );
};

attachDecimalTransform(employeeLeaveBalanceSchema);

module.exports = mongoose.model('EmployeeLeaveBalance', employeeLeaveBalanceSchema);
