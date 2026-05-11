const express = require('express');

const {
  createLeaveType,
  deleteLeaveType,
  listLeaveTypes,
  updateLeaveType,
} = require('../controllers/leaveConfigController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');

const router = express.Router();

router.get('/', protect, checkPermission('leave-types.read'), listLeaveTypes);
router.post('/', protect, checkPermission('leave-types.manage'), createLeaveType);
router.put('/:id', protect, checkPermission('leave-types.manage'), updateLeaveType);
router.delete('/:id', protect, checkPermission('leave-types.manage'), deleteLeaveType);

module.exports = router;
