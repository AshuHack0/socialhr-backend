const express = require('express');

const {
  createNotice,
  deleteNotice,
  listActiveNotices,
  listAllNotices,
  updateNotice,
} = require('../controllers/noticeboardController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');

const router = express.Router();

router.get('/', protect, checkPermission('noticeboard.read'), listActiveNotices);
router.get('/manage', protect, checkPermission('noticeboard.manage'), listAllNotices);
router.post('/', protect, checkPermission('noticeboard.manage'), createNotice);
router.put('/:id', protect, checkPermission('noticeboard.manage'), updateNotice);
router.delete('/:id', protect, checkPermission('noticeboard.manage'), deleteNotice);

module.exports = router;
