const express = require('express');

const {
  approveLegacyLeave,
  createLegacyLeave,
  getLegacyLeaves,
  rejectLegacyLeave,
} = require('../controllers/leaveController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');

const router = express.Router();

router.get('/', protect, checkPermission('leaves.read'), getLegacyLeaves);
router.post('/', protect, checkPermission('leaves.create'), createLegacyLeave);
router.put('/:id/approve', protect, checkPermission('leaves.approve'), approveLegacyLeave);
router.put('/:id/reject', protect, checkPermission('leaves.reject'), rejectLegacyLeave);

module.exports = router;
