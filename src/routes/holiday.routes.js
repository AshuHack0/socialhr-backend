const express = require('express');

const {
  createHoliday,
  deleteHoliday,
  listHolidays,
  updateHoliday,
} = require('../controllers/leaveConfigController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');

const router = express.Router();

router.get('/', protect, checkPermission('holidays.read'), listHolidays);
router.post('/', protect, checkPermission('holidays.manage'), createHoliday);
router.put('/:id', protect, checkPermission('holidays.manage'), updateHoliday);
router.delete('/:id', protect, checkPermission('holidays.manage'), deleteHoliday);

module.exports = router;
