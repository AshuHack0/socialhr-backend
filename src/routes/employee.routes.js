const express = require('express');

const {
  createEmployee,
  deleteEmployee,
  getAllEmployees,
  getEmployee,
  getEmployeeLiveStatus,
  updateEmployee,
} = require('../controllers/employeeController');
const { assignShift } = require('../controllers/leaveConfigController');
const {
  adjustEmployeeLeaveBalance,
  getLeaveBalanceHistory,
  getLeaveBalances,
} = require('../controllers/leaveController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');
const validate = require('../middleware/validation');
const { createEmployeeValidation } = require('../validators/employeeValidators');

const router = express.Router();

router.get('/', protect, checkPermission('employees.read'), getAllEmployees);
router.get('/:id/live-status', protect, checkPermission('employees.read'), getEmployeeLiveStatus);
router.get('/:id', protect, checkPermission('employees.read'), getEmployee);
router.get('/:id/leave-balances', protect, checkPermission('leave-balances.read'), getLeaveBalances);
router.get('/:id/leave-balances/history', protect, checkPermission('leave-balances.read'), getLeaveBalanceHistory);
router.post('/:id/leave-balances/adjust', protect, checkPermission('leave-balances.adjust'), adjustEmployeeLeaveBalance);
router.post('/:id/shift-assignment', protect, checkPermission('shifts.assign'), assignShift);
router.post('/', protect, checkPermission('employees.create'), createEmployeeValidation, validate, createEmployee);
router.put('/:id', protect, checkPermission('employees.update'), updateEmployee);
router.delete('/:id', protect, checkPermission('employees.delete'), deleteEmployee);

module.exports = router;
