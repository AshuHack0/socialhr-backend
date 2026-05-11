const express = require('express');
const fs = require('fs');
const multer = require('multer');
const path = require('path');

const {
  createEmployeeDocument,
  deleteEmployeeDocument,
  getAllEmployeeDocuments,
  getEmployeeDocument,
  getEmployeeDocuments,
  getMyDocuments,
  getTemplates,
  updateDocumentStatus,
  updateEmployeeDocument,
  uploadDocumentFile,
} = require('../controllers/employeeDocumentController');
const { protect } = require('../middleware/auth');
const { checkRole } = require('../middleware/rbac');
const validate = require('../middleware/validation');
const {
  createEmployeeDocumentValidation,
  updateDocumentStatusValidation,
  updateEmployeeDocumentValidation,
} = require('../validators/documentValidators');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '../../uploads/documents');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['.pdf', '.doc', '.docx', '.jpg', '.jpeg', '.png'];
    if (allowed.includes(path.extname(file.originalname).toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Allowed: pdf, doc, docx, jpg, jpeg, png'));
    }
  },
});

const HR_ROLES = ['superadmin', 'admin', 'hr'];

router.use(protect);

// Public to all authenticated users
router.get('/templates', getTemplates);
router.get('/my', getMyDocuments);

// Scoped list — HR sees all, others see own
router.get('/', getAllEmployeeDocuments);
router.get('/employee/:employeeId', getEmployeeDocuments);
router.get('/:id', getEmployeeDocument);

// HR/Admin only mutations
router.post('/upload', checkRole(...HR_ROLES), upload.single('file'), uploadDocumentFile);
router.post('/', checkRole(...HR_ROLES), createEmployeeDocumentValidation, validate, createEmployeeDocument);
router.put('/:id', checkRole(...HR_ROLES), updateEmployeeDocumentValidation, validate, updateEmployeeDocument);
router.patch('/:id/status', checkRole(...HR_ROLES), updateDocumentStatusValidation, validate, updateDocumentStatus);
router.delete('/:id', checkRole(...HR_ROLES), deleteEmployeeDocument);

module.exports = router;
