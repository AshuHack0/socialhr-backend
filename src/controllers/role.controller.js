const Employee = require('../models/Employee');
const Role = require('../models/role.model');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');

const normalizePermissions = (permissions) => {
  if (!Array.isArray(permissions)) {
    return [];
  }

  return permissions
    .map((permission) => ({
      feature: permission?.feature?.trim(),
      access: permission?.access,
    }))
    .filter((permission) => permission.feature);
};

const normalizeEmployeeIds = (employeeIds) => {
  if (!Array.isArray(employeeIds)) {
    return [];
  }

  return [...new Set(employeeIds.filter(Boolean).map((employeeId) => employeeId.toString()))];
};

const populateRole = (query) =>
  query
    .populate('createdBy', 'email role')
    .populate('employees', 'firstName lastName employeeCode designation department userId');

const ensureEmployeesExist = async (employeeIds) => {
  if (!employeeIds.length) {
    return;
  }

  const employeeCount = await Employee.countDocuments({ _id: { $in: employeeIds } });

  if (employeeCount !== employeeIds.length) {
    throw createHttpError(400, 'One or more selected employees were not found');
  }
};

const syncRoleAssignments = async (roleId, employeeIds) => {
  const normalizedEmployeeIds = normalizeEmployeeIds(employeeIds);
  await ensureEmployeesExist(normalizedEmployeeIds);

  await Employee.updateMany(
    {
      customRole: roleId,
      ...(normalizedEmployeeIds.length ? { _id: { $nin: normalizedEmployeeIds } } : {}),
    },
    { $unset: { customRole: 1 } }
  );

  if (normalizedEmployeeIds.length) {
    await Employee.updateMany({ _id: { $in: normalizedEmployeeIds } }, { $set: { customRole: roleId } });
  }
};

const getAllRoles = catchAsync(async (req, res) => {
  const roles = await populateRole(Role.find().sort({ roleName: 1 }));

  res.status(200).json({
    success: true,
    count: roles.length,
    data: roles,
  });
});

const createRole = catchAsync(async (req, res) => {
  const permissions = normalizePermissions(req.body.permissions);
  const employeeIds = normalizeEmployeeIds(req.body.employeeIds);

  if (!permissions.length) {
    throw createHttpError(400, 'At least one permission is required');
  }

  const role = await Role.create({
    roleName: req.body.roleName,
    permissions,
    createdBy: req.user._id,
  });

  await syncRoleAssignments(role._id, employeeIds);

  const populatedRole = await populateRole(Role.findById(role._id));

  res.status(201).json({
    success: true,
    data: populatedRole,
  });
});

const updateRole = catchAsync(async (req, res) => {
  const role = await Role.findById(req.params.id);

  if (!role) {
    throw createHttpError(404, 'Role not found');
  }

  if (typeof req.body.roleName === 'string') {
    role.roleName = req.body.roleName;
  }

  if (req.body.permissions !== undefined) {
    const permissions = normalizePermissions(req.body.permissions);

    if (!permissions.length) {
      throw createHttpError(400, 'At least one permission is required');
    }

    role.permissions = permissions;
  }

  await role.save();

  if (req.body.employeeIds !== undefined) {
    await syncRoleAssignments(role._id, req.body.employeeIds);
  }

  const populatedRole = await populateRole(Role.findById(role._id));

  res.status(200).json({
    success: true,
    data: populatedRole,
  });
});

const deleteRole = catchAsync(async (req, res) => {
  const role = await Role.findById(req.params.id);

  if (!role) {
    throw createHttpError(404, 'Role not found');
  }

  await Employee.updateMany({ customRole: role._id }, { $unset: { customRole: 1 } });
  await role.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Role deleted successfully',
  });
});

module.exports = {
  createRole,
  deleteRole,
  getAllRoles,
  updateRole,
};
