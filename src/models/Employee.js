const mongoose = require('mongoose');

const { DEPARTMENTS, GENDERS } = require('../config/constants');

const employeeSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    firstName: {
      type: String,
      required: [true, 'First name is required'],
      trim: true,
    },
    lastName: {
      type: String,
      required: [true, 'Last name is required'],
      trim: true,
    },
    employeeCode: {
      type: String,
      unique: true,
      required: true,
      trim: true,
    },
    designation: {
      type: String,
      required: [true, 'Designation is required'],
      trim: true,
    },
    department: {
      type: String,
      enum: DEPARTMENTS,
      required: true,
    },
    phoneNumber: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
    },
    gender: {
      type: String,
      enum: GENDERS,
      default: 'other',
    },
    timezone: {
      type: String,
      default: 'UTC',
      trim: true,
    },
    dateOfBirth: Date,
    dateOfJoining: {
      type: Date,
      required: true,
    },
    probationEndDate: {
      type: Date,
      default: null,
    },
    address: {
      street: String,
      city: String,
      state: String,
      zipCode: String,
      country: String,
    },
    profilePicture: {
      type: String,
      default: '',
    },
    manager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
    },
    customRole: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Role',
      default: null,
    },
    salary: {
      type: Number,
      select: false,
    },
    bankDetails: {
      accountNumber: { type: String, select: false },
      bankName: { type: String, select: false },
      ifscCode: { type: String, select: false },
    },
    emergencyContact: {
      name: String,
      relationship: String,
      phone: String,
    },
    documents: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Document',
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

employeeSchema.pre('validate', async function preValidate(next) {
  if (this.employeeCode) {
    return next();
  }

  const count = await this.constructor.countDocuments();
  this.employeeCode = `EMP${String(count + 1).padStart(4, '0')}`;
  next();
});

module.exports = mongoose.model('Employee', employeeSchema);
