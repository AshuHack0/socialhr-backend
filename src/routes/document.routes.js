const express = require('express');

const { createDocument, deleteDocument, getAllDocuments, getDocument } = require('../controllers/documentController');
const { protect } = require('../middleware/auth');
const { checkPermission, checkRole } = require('../middleware/rbac');
const validate = require('../middleware/validation');
const { createDocumentValidation } = require('../validators/documentValidators');

const router = express.Router();
const DOCUMENT_ROLES = ['superadmin', 'admin', 'hr'];

router.use(protect, checkRole(...DOCUMENT_ROLES));

router.get('/', checkPermission('documents.read'), getAllDocuments);
router.get('/:id', checkPermission('documents.read'), getDocument);
router.post('/', checkPermission('documents.create'), createDocumentValidation, validate, createDocument);
router.delete('/:id', checkPermission('documents.delete'), deleteDocument);

module.exports = router;
