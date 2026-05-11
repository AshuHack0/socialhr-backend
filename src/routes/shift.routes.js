const express = require('express');

const {
  assignShift,
  createShift,
  listShifts,
  updateShift,
} = require('../controllers/leaveConfigController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');

const router = express.Router();

router.get('/', protect, checkPermission('shifts.read'), listShifts);
router.post('/', protect, checkPermission('shifts.manage'), createShift);
router.put('/:id', protect, checkPermission('shifts.manage'), updateShift);
router.post('/employees/:id/shift-assignment', protect, checkPermission('shifts.assign'), assignShift);

module.exports = router;
