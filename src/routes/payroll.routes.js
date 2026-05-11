const express = require('express');

const {
  createPayroll,
  getAllPayrolls,
  getPayroll,
  updatePayroll,
  updatePayrollStatus,
  submitTaxDeclaration,
} = require('../controllers/payrollController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');
const validate = require('../middleware/validation');
const { createPayrollValidation, updatePayrollStatusValidation, submitTaxDeclarationValidation } = require('../validators/payrollValidators');

const router = express.Router();

router.get('/', protect, checkPermission('payroll.read'), getAllPayrolls);
router.get('/:id', protect, checkPermission('payroll.read'), getPayroll);
router.post('/', protect, checkPermission('payroll.create'), createPayrollValidation, validate, createPayroll);
router.put('/:id', protect, checkPermission('payroll.update'), updatePayroll);
router.put('/:id/status', protect, checkPermission('payroll.update'), updatePayrollStatusValidation, validate, updatePayrollStatus);
router.put('/:id/tax-declaration', protect, checkPermission('payroll.read'), submitTaxDeclarationValidation, validate, submitTaxDeclaration);

module.exports = router;
