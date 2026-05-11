const Document = require('../models/Document');
const Employee = require('../models/Employee');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');
const { TEMPLATE_MAP } = require('../config/constants');

const HR_ROLES = ['superadmin', 'admin', 'hr'];

const resolveTemplateName = (documentType, explicitTemplateName) => {
  if (explicitTemplateName) return explicitTemplateName;
  const entry = TEMPLATE_MAP.find((t) => t.type === documentType);
  return entry ? entry.templateName : undefined;
};

const assertHrAccess = (user) => {
  if (!HR_ROLES.includes(user.role)) {
    throw createHttpError(403, 'Only HR and Admin can perform this action');
  }
};

// GET /api/employee-documents/templates
const getTemplates = (req, res) => {
  res.json({ success: true, data: TEMPLATE_MAP });
};

// GET /api/employee-documents/my
// Employee sees their own issued documents only
const getMyDocuments = catchAsync(async (req, res) => {
  const employee = await Employee.findOne({ userId: req.user._id });

  if (!employee) {
    throw createHttpError(404, 'Employee profile not found for this user');
  }

  const { type } = req.query;
  const query = { employeeId: employee._id, status: 'issued', isDeleted: false };
  if (type) query.documentType = type;

  const documents = await Document.find(query)
    .populate('uploadedBy', 'email role')
    .sort({ createdAt: -1 });

  res.json({ success: true, count: documents.length, data: documents });
});

// GET /api/employee-documents
// HR/Admin: all docs with optional filters
// Others: only their own issued docs
const getAllEmployeeDocuments = catchAsync(async (req, res) => {
  const { employeeId, type, status, page = 1, limit = 20 } = req.query;
  const isHr = HR_ROLES.includes(req.user.role);

  let query = { isDeleted: false };

  if (!isHr) {
    const selfEmployee = await Employee.findOne({ userId: req.user._id });
    if (!selfEmployee) throw createHttpError(404, 'Employee profile not found');
    query.employeeId = selfEmployee._id;
    query.status = 'issued';
  } else {
    if (employeeId) query.employeeId = employeeId;
    if (status) query.status = status;
  }

  if (type) query.documentType = type;

  const skip = (Number(page) - 1) * Number(limit);
  const [documents, total] = await Promise.all([
    Document.find(query)
      .populate('uploadedBy', 'email role')
      .populate('updatedBy', 'email role')
      .populate('employeeId', 'firstName lastName employeeCode designation')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit)),
    Document.countDocuments(query),
  ]);

  res.json({
    success: true,
    count: documents.length,
    total,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      totalPages: Math.ceil(total / Number(limit)),
    },
    data: documents,
  });
});

// GET /api/employee-documents/employee/:employeeId
// HR/Admin: any employee | Manager: team member only | Employee: own only
const getEmployeeDocuments = catchAsync(async (req, res) => {
  const { employeeId } = req.params;
  const isHr = HR_ROLES.includes(req.user.role);

  const targetEmployee = await Employee.findById(employeeId);
  if (!targetEmployee) throw createHttpError(404, 'Employee not found');

  if (!isHr) {
    const selfEmployee = await Employee.findOne({ userId: req.user._id });

    const isSelf = selfEmployee && targetEmployee.userId.toString() === req.user._id.toString();
    const isManagerOf =
      selfEmployee && targetEmployee.manager?.toString() === selfEmployee._id.toString();

    if (!isSelf && !isManagerOf) {
      throw createHttpError(403, 'Not authorized to view this employee\'s documents');
    }
  }

  const { type } = req.query;
  const query = { employeeId, isDeleted: false };

  if (!isHr) query.status = 'issued';
  if (type) query.documentType = type;

  const documents = await Document.find(query)
    .populate('uploadedBy', 'email role')
    .populate('updatedBy', 'email role')
    .sort({ createdAt: -1 });

  res.json({ success: true, count: documents.length, data: documents });
});

// GET /api/employee-documents/:id
const getEmployeeDocument = catchAsync(async (req, res) => {
  const isHr = HR_ROLES.includes(req.user.role);

  const document = await Document.findOne({ _id: req.params.id, isDeleted: false })
    .populate('uploadedBy', 'email role')
    .populate('updatedBy', 'email role')
    .populate('employeeId', 'firstName lastName employeeCode designation');

  if (!document) throw createHttpError(404, 'Document not found');

  if (!isHr) {
    const selfEmployee = await Employee.findOne({ userId: req.user._id });
    const isOwner =
      selfEmployee && document.employeeId?._id.toString() === selfEmployee._id.toString();

    if (!isOwner || document.status !== 'issued') {
      throw createHttpError(403, 'Not authorized to access this document');
    }
  }

  res.json({ success: true, data: document });
});

// POST /api/employee-documents — HR/Admin only
const createEmployeeDocument = catchAsync(async (req, res) => {
  assertHrAccess(req.user);

  const { documentType, employeeId, templateName: explicitTemplate, ...rest } = req.body;

  const employee = await Employee.findById(employeeId);
  if (!employee) throw createHttpError(404, 'Employee not found');

  const resolvedTemplate = resolveTemplateName(documentType, explicitTemplate);

  const document = await Document.create({
    ...rest,
    documentType,
    employeeId,
    templateName: resolvedTemplate,
    uploadedBy: req.user._id,
    relatedTo: { model: 'Employee', id: employeeId },
    status: rest.status || 'draft',
  });

  await Employee.findByIdAndUpdate(employeeId, { $addToSet: { documents: document._id } });

  const populated = await Document.findById(document._id)
    .populate('uploadedBy', 'email role')
    .populate('employeeId', 'firstName lastName employeeCode designation');

  res.status(201).json({ success: true, data: populated });
});

// PUT /api/employee-documents/:id — HR/Admin only
const updateEmployeeDocument = catchAsync(async (req, res) => {
  assertHrAccess(req.user);

  const document = await Document.findOne({ _id: req.params.id, isDeleted: false });
  if (!document) throw createHttpError(404, 'Document not found');

  const { documentType, templateName: explicitTemplate, ...rest } = req.body;

  const resolvedTemplate =
    documentType !== undefined
      ? resolveTemplateName(documentType, explicitTemplate)
      : explicitTemplate;

  const updatePayload = {
    ...rest,
    updatedBy: req.user._id,
    $inc: { version: 1 },
  };
  if (documentType !== undefined) updatePayload.documentType = documentType;
  if (resolvedTemplate !== undefined) updatePayload.templateName = resolvedTemplate;

  const updated = await Document.findByIdAndUpdate(req.params.id, updatePayload, { new: true })
    .populate('uploadedBy', 'email role')
    .populate('updatedBy', 'email role')
    .populate('employeeId', 'firstName lastName employeeCode designation');

  res.json({ success: true, data: updated });
});

// PATCH /api/employee-documents/:id/status — HR/Admin only
const updateDocumentStatus = catchAsync(async (req, res) => {
  assertHrAccess(req.user);

  const { status } = req.body;

  const document = await Document.findOneAndUpdate(
    { _id: req.params.id, isDeleted: false },
    { status, updatedBy: req.user._id },
    { new: true }
  )
    .populate('uploadedBy', 'email role')
    .populate('employeeId', 'firstName lastName employeeCode');

  if (!document) throw createHttpError(404, 'Document not found');

  res.json({ success: true, data: document });
});

// DELETE /api/employee-documents/:id — HR/Admin only (soft delete)
const deleteEmployeeDocument = catchAsync(async (req, res) => {
  assertHrAccess(req.user);

  const document = await Document.findOne({ _id: req.params.id, isDeleted: false });
  if (!document) throw createHttpError(404, 'Document not found');

  await Document.findByIdAndUpdate(req.params.id, {
    isDeleted: true,
    updatedBy: req.user._id,
  });

  if (document.employeeId) {
    await Employee.findByIdAndUpdate(document.employeeId, {
      $pull: { documents: document._id },
    });
  }

  res.json({ success: true, message: 'Document deleted successfully' });
});

// POST /api/employee-documents/upload — HR/Admin only
// multer middleware is applied in the router; this handler processes the result
const uploadDocumentFile = catchAsync(async (req, res) => {
  assertHrAccess(req.user);

  if (!req.file) throw createHttpError(400, 'No file provided');

  const baseUrl = process.env.APP_URL || 'http://localhost:5000';
  const fileUrl = `${baseUrl}/uploads/documents/${req.file.filename}`;

  res.json({
    success: true,
    data: {
      fileUrl,
      fileName: req.file.originalname,
      fileType: req.file.mimetype,
      fileSize: req.file.size,
    },
  });
});

module.exports = {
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
};
