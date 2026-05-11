const express = require('express');

const {
  createLeavePolicy,
  deleteLeavePolicy,
  listLeavePolicies,
  updateLeavePolicy,
} = require('../controllers/leaveConfigController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');

const router = express.Router();

router.get('/', protect, checkPermission('leave-policies.read'), listLeavePolicies);
router.post('/', protect, checkPermission('leave-policies.manage'), createLeavePolicy);
router.put('/:id', protect, checkPermission('leave-policies.manage'), updateLeavePolicy);
router.delete('/:id', protect, checkPermission('leave-policies.manage'), deleteLeavePolicy);

module.exports = router;
