const mongoose = require('mongoose');

const employeeShiftAssignmentSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    shiftId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shift',
      required: true,
    },
    effectiveFrom: {
      type: Date,
      required: true,
    },
    effectiveTo: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'employee_shift_assignments',
    timestamps: true,
  }
);

employeeShiftAssignmentSchema.index({ employeeId: 1, effectiveFrom: 1, effectiveTo: 1 });

module.exports = mongoose.model('EmployeeShiftAssignment', employeeShiftAssignmentSchema);
