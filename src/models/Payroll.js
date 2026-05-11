const mongoose = require('mongoose');

const { PAYMENT_METHODS, PAYMENT_STATUSES } = require('../config/constants');

const payrollSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
    },
    year: {
      type: Number,
      required: true,
    },
    basicSalary: {
      type: Number,
      required: true,
      min: 0,
    },
    allowances: {
      hra: { type: Number, default: 0 },
      transport: { type: Number, default: 0 },
      medical: { type: Number, default: 0 },
      other: { type: Number, default: 0 },
    },
    deductions: {
      tax: { type: Number, default: 0 },
      providentFund: { type: Number, default: 0 },
      insurance: { type: Number, default: 0 },
      other: { type: Number, default: 0 },
    },
    netSalary: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentDate: Date,
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'pending',
    },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
    },
    taxDeclaration: {
      hraExemption: { type: Number, default: 0 },
      section80C: { type: Number, default: 0 },
      section80D: { type: Number, default: 0 },
      homeLoanInterest: { type: Number, default: 0 },
      otherDeductions: { type: Number, default: 0 },
      submittedAt: { type: Date },
      status: { type: String, enum: ['draft', 'submitted', 'approved'], default: 'draft' },
    },
  },
  {
    timestamps: true,
  }
);

payrollSchema.index({ employeeId: 1, month: 1, year: 1 }, { unique: true });

payrollSchema.pre('validate', function preValidate(next) {
  const totalAllowances = Object.values(this.allowances || {}).reduce((sum, value) => sum + value, 0);
  const totalDeductions = Object.values(this.deductions || {}).reduce((sum, value) => sum + value, 0);
  this.netSalary = this.basicSalary + totalAllowances - totalDeductions;
  next();
});

module.exports = mongoose.model('Payroll', payrollSchema);
