const express = require('express');
const multer = require('multer');

const {
  approveLeaveRequest,
  cancelLeaveRequest,
  createLeaveRequest,
  getLeaveRequest,
  listLeaveRequests,
  rejectLeaveRequest,
  submitLeaveRequest,
  uploadLeaveDocument,
  withdrawLeaveRequest,
} = require('../controllers/leaveController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

router.get('/', protect, checkPermission('leave-requests.read'), listLeaveRequests);
router.post('/', protect, checkPermission('leave-requests.create'), createLeaveRequest);
router.get('/:id', protect, checkPermission('leave-requests.read'), getLeaveRequest);
router.put('/:id/submit', protect, checkPermission('leave-requests.review'), submitLeaveRequest);
router.put('/:id/approve', protect, checkPermission('leave-requests.approve'), approveLeaveRequest);
router.put('/:id/reject', protect, checkPermission('leave-requests.reject'), rejectLeaveRequest);
router.put('/:id/cancel', protect, checkPermission('leave-requests.cancel'), cancelLeaveRequest);
router.put('/:id/withdraw', protect, checkPermission('leave-requests.withdraw'), withdrawLeaveRequest);
router.post('/:id/document', protect, checkPermission('leave-requests.create'), upload.single('document'), uploadLeaveDocument);

module.exports = router;
