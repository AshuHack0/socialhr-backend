const Document = require('../models/Document');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');

const getDocumentOwnerId = (document) =>
  document.uploadedBy && document.uploadedBy._id
    ? document.uploadedBy._id.toString()
    : document.uploadedBy?.toString();

const canAccessDocument = (document, user) => {
  if (['superadmin', 'admin', 'hr'].includes(user.role)) {
    return true;
  }

  if (getDocumentOwnerId(document) === user._id.toString()) {
    return true;
  }

  if (document.accessLevel === 'public') {
    return true;
  }

  if ((document.allowedRoles || []).includes(user.role)) {
    return true;
  }

  return false;
};

const getAllDocuments = catchAsync(async (req, res) => {
  const query = {};

  if (req.query.tag) {
    query.tags = req.query.tag;
  }

  if (!['superadmin', 'admin', 'hr'].includes(req.user.role)) {
    query.$or = [
      { uploadedBy: req.user._id },
      { accessLevel: 'public' },
      { allowedRoles: req.user.role },
    ];
  }

  const documents = await Document.find(query)
    .populate('uploadedBy', 'email role')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: documents.length,
    data: documents,
  });
});

const getDocument = catchAsync(async (req, res) => {
  const document = await Document.findById(req.params.id).populate('uploadedBy', 'email role');

  if (!document) {
    throw createHttpError(404, 'Document not found');
  }

  if (!canAccessDocument(document, req.user)) {
    throw createHttpError(403, 'Not authorized to access this document');
  }

  res.status(200).json({
    success: true,
    data: document,
  });
});

const createDocument = catchAsync(async (req, res) => {
  const payload = {
    ...req.body,
    uploadedBy: req.user._id,
  };

  if (!payload.allowedRoles || !payload.allowedRoles.length) {
    payload.allowedRoles = payload.accessLevel === 'public' ? [] : [req.user.role];
  }

  const document = await Document.create(payload);

  const populatedDocument = await Document.findById(document._id).populate('uploadedBy', 'email role');

  res.status(201).json({
    success: true,
    data: populatedDocument,
  });
});

const deleteDocument = catchAsync(async (req, res) => {
  const document = await Document.findById(req.params.id);

  if (!document) {
    throw createHttpError(404, 'Document not found');
  }

  const canDelete =
    ['superadmin', 'admin', 'hr'].includes(req.user.role) ||
    document.uploadedBy.toString() === req.user._id.toString();

  if (!canDelete) {
    throw createHttpError(403, 'Not authorized to delete this document');
  }

  await document.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Document deleted successfully',
  });
});

module.exports = {
  createDocument,
  deleteDocument,
  getAllDocuments,
  getDocument,
};
