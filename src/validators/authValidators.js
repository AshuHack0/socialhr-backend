const { body } = require('express-validator');

const { DEPARTMENTS } = require('../config/constants');
const { ROLES } = require('../config/roles');

const registerValidation = [
  body('email').isEmail().withMessage('Please provide a valid email'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('role').optional().isIn(Object.values(ROLES)).withMessage('Invalid role'),
  body('firstName').trim().notEmpty().withMessage('First name is required'),
  body('lastName').trim().notEmpty().withMessage('Last name is required'),
  body('department').isIn(DEPARTMENTS).withMessage('Department is required'),
  body('designation').trim().notEmpty().withMessage('Designation is required'),
  body('phoneNumber').trim().notEmpty().withMessage('Phone number is required'),
  body('customRole').optional({ values: 'falsy' }).isMongoId().withMessage('Assigned role must be valid'),
  body('dateOfBirth').optional().isISO8601().withMessage('Date of birth must be a valid date'),
  body('dateOfJoining').optional().isISO8601().withMessage('Date of joining must be a valid date'),
];

const loginValidation = [
  body('email').isEmail().withMessage('Please provide a valid email'),
  body('password').notEmpty().withMessage('Password is required'),
];

const refreshValidation = [body('refreshToken').optional().isString()];

module.exports = {
  loginValidation,
  refreshValidation,
  registerValidation,
};
