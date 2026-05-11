const { body } = require('express-validator');

const { PAYMENT_METHODS, PAYMENT_STATUSES } = require('../config/constants');

const createPayrollValidation = [
  body('employeeId').isMongoId().withMessage('A valid employeeId is required'),
  body('month').isInt({ min: 1, max: 12 }).withMessage('Month must be between 1 and 12'),
  body('year').isInt({ min: 2000 }).withMessage('Year must be valid'),
  body('basicSalary').isFloat({ min: 0 }).withMessage('Basic salary must be a positive number'),
  body('paymentMethod').optional().isIn(PAYMENT_METHODS).withMessage('Invalid payment method'),
  body('paymentStatus').optional().isIn(PAYMENT_STATUSES).withMessage('Invalid payment status'),
];

const updatePayrollStatusValidation = [
  body('paymentMethod').optional().isIn(PAYMENT_METHODS).withMessage('Invalid payment method'),
  body('paymentStatus').optional().isIn(PAYMENT_STATUSES).withMessage('Invalid payment status'),
  body('paymentDate').optional().isISO8601().withMessage('Payment date must be valid'),
];

const submitTaxDeclarationValidation = [
  body('hraExemption').optional().isFloat({ min: 0 }).withMessage('HRA exemption must be a positive number'),
  body('section80C').optional().isFloat({ min: 0 }).withMessage('Section 80C must be a positive number'),
  body('section80D').optional().isFloat({ min: 0 }).withMessage('Section 80D must be a positive number'),
  body('homeLoanInterest').optional().isFloat({ min: 0 }).withMessage('Home loan interest must be a positive number'),
  body('otherDeductions').optional().isFloat({ min: 0 }).withMessage('Other deductions must be a positive number'),
];

module.exports = {
  createPayrollValidation,
  updatePayrollStatusValidation,
  submitTaxDeclarationValidation,
};
