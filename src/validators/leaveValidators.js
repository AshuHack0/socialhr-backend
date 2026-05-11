const { body } = require('express-validator');

const { LEAVE_TYPES } = require('../config/constants');

const createLeaveValidation = [
  body('leaveType').isIn(LEAVE_TYPES).withMessage('Invalid leave type'),
  body('startDate').isISO8601().withMessage('Start date must be valid'),
  body('endDate').isISO8601().withMessage('End date must be valid'),
  body('reason').trim().notEmpty().withMessage('Reason is required'),
];

const rejectLeaveValidation = [body('rejectionReason').optional().trim().notEmpty()];

module.exports = {
  createLeaveValidation,
  rejectLeaveValidation,
};
