const express = require('express');
const fs = require('fs');
const multer = require('multer');
const path = require('path');

const {
  createConversation,
  getConversations,
  getMessages,
  markConversationRead,
  sendMessage,
  uploadMessageAttachment,
} = require('../controllers/messageController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');
const validate = require('../middleware/validation');
const { createConversationValidation, sendMessageValidation } = require('../validators/messageValidators');

const router = express.Router();
const CHAT_UPLOAD_DIR = path.join(__dirname, '../../uploads/chat');
if (!fs.existsSync(CHAT_UPLOAD_DIR)) {
  fs.mkdirSync(CHAT_UPLOAD_DIR, { recursive: true });
}

const chatUploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, CHAT_UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

const chatUpload = multer({
  storage: chatUploadStorage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = new Set([
      '.jpg',
      '.jpeg',
      '.png',
      '.gif',
      '.webp',
      '.mp4',
      '.mov',
      '.webm',
      '.pdf',
      '.doc',
      '.docx',
      '.xls',
      '.xlsx',
      '.csv',
      '.txt',
      '.zip',
    ]);
    const allowedMime =
      file.mimetype.startsWith('image/') ||
      file.mimetype.startsWith('video/') ||
      [
        'application/pdf',
        'text/plain',
        'text/csv',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/zip',
      ].includes(file.mimetype);

    if (allowedMime && allowedExts.has(ext)) return cb(null, true);
    return cb(new Error('Unsupported attachment type'));
  },
});

router.get('/conversations', protect, checkPermission('messages.read'), getConversations);
router.post(
  '/conversations',
  protect,
  checkPermission('messages.send'),
  createConversationValidation,
  validate,
  createConversation
);
router.post(
  '/attachments/upload',
  protect,
  checkPermission('messages.send'),
  chatUpload.single('attachment'),
  uploadMessageAttachment
);
router.get('/:conversationId', protect, checkPermission('messages.read'), getMessages);
router.post('/:conversationId', protect, checkPermission('messages.send'), sendMessageValidation, validate, sendMessage);
router.put('/:conversationId/read', protect, checkPermission('messages.read'), markConversationRead);

module.exports = router;
