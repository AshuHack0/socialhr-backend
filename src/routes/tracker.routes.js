const express = require('express');
const fs = require('fs');
const multer = require('multer');
const path = require('path');

const {
  listTrackerScreenshots,
  uploadTrackerScreenshot,
} = require('../controllers/trackerScreenshotController');
const {
  getProductivitySummary,
  upsertProductivityBucket,
} = require('../controllers/trackerProductivityController');
const {
  getTrackerScreenshotSettingsHandler,
  updateTrackerScreenshotSettings,
} = require('../controllers/trackerSettingsController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');

const router = express.Router();
const TRACKER_UPLOAD_DIR = path.join(__dirname, '../../uploads/tracker');

if (!fs.existsSync(TRACKER_UPLOAD_DIR)) {
  fs.mkdirSync(TRACKER_UPLOAD_DIR, { recursive: true });
}

const trackerUploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, TRACKER_UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    cb(null, `${unique}${ext}`);
  },
});

const trackerUpload = multer({
  storage: trackerUploadStorage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = new Set(['.jpg', '.jpeg', '.png', '.webp']);
    const allowedMime = file.mimetype.startsWith('image/');
    if (allowedMime && allowedExts.has(ext)) return cb(null, true);
    return cb(new Error('Only image screenshots are allowed'));
  },
});

router.get('/settings', protect, checkPermission('tracker.settings.read'), getTrackerScreenshotSettingsHandler);
router.put('/settings', protect, checkPermission('tracker.settings.manage'), updateTrackerScreenshotSettings);
router.get('/screenshots', protect, checkPermission('attendance.read'), listTrackerScreenshots);
router.post(
  '/screenshots',
  protect,
  checkPermission('attendance.checkin'),
  trackerUpload.single('screenshot'),
  uploadTrackerScreenshot
);
router.get('/productivity', protect, checkPermission('attendance.read'), getProductivitySummary);
router.post('/productivity', protect, checkPermission('attendance.checkin'), upsertProductivityBucket);

module.exports = router;
