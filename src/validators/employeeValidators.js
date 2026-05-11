const { body } = require('express-validator');

const { DEPARTMENTS } = require('../config/constants');

const createEmployeeValidation = [
  body('userId').isMongoId().withMessage('A valid userId is required'),
  body('firstName').trim().notEmpty().withMessage('First name is required'),
  body('lastName').trim().notEmpty().withMessage('Last name is required'),
  body('designation').trim().notEmpty().withMessage('Designation is required'),
  body('department').isIn(DEPARTMENTS).withMessage('Department is required'),
  body('phoneNumber').trim().notEmpty().withMessage('Phone number is required'),
  body('customRole').optional({ values: 'falsy' }).isMongoId().withMessage('Assigned role must be valid'),
  body('dateOfJoining').optional().isISO8601().withMessage('Date of joining must be valid'),
];

module.exports = {
  createEmployeeValidation,
};
