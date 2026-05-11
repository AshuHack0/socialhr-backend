const ROLES = {
  SUPERADMIN: 'superadmin',
  ADMIN: 'admin',
  HR_MANAGER: 'hr_manager',
  HR_OFFICER: 'hr_officer',
  HR: 'hr',
  SUBADMIN: 'subadmin',
  TEAM_LEAD: 'team_lead',
  MARKETING: 'marketing',
  DEVELOPER: 'developer',
  EMPLOYEE: 'employee',
};

const PERMISSIONS = {
  'dashboard.read': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'users.create': ['superadmin', 'admin'],
  'users.read': ['superadmin', 'admin', 'hr_manager', 'hr_officer', 'hr'],
  'users.update': ['superadmin', 'admin', 'hr_manager', 'hr_officer', 'hr'],
  'users.delete': ['superadmin', 'admin'],
  'employees.create': ['superadmin', 'admin', 'hr_manager', 'hr_officer', 'hr'],
  'employees.read': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'employees.update': ['superadmin', 'admin', 'hr_manager', 'hr_officer', 'hr', 'employee'],
  'employees.delete': ['superadmin', 'admin'],
  'leaves.create': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'leaves.read': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'leaves.approve': ['superadmin', 'admin', 'hr_manager', 'hr_officer', 'hr', 'subadmin', 'team_lead'],
  'leaves.reject': ['superadmin', 'admin', 'hr_manager', 'hr_officer', 'hr', 'subadmin', 'team_lead'],
  'leave-types.read': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'leave-types.manage': ['superadmin', 'admin'],
  'leave-policies.read': ['superadmin', 'admin', 'hr_manager', 'hr_officer', 'hr'],
  'leave-policies.manage': ['superadmin', 'admin'],
  'leave-balances.read': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'leave-balances.adjust': ['superadmin', 'admin', 'hr_manager', 'hr'],
  'leave-requests.create': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'leave-requests.read': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'leave-requests.review': ['superadmin', 'admin', 'hr_manager', 'hr_officer', 'hr', 'subadmin', 'team_lead'],
  'leave-requests.approve': ['superadmin', 'admin', 'hr_manager', 'hr_officer', 'hr', 'subadmin', 'team_lead'],
  'leave-requests.reject': ['superadmin', 'admin', 'hr_manager', 'hr_officer', 'hr', 'subadmin', 'team_lead'],
  'leave-requests.override': ['superadmin', 'admin'],
  'leave-requests.cancel': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'leave-requests.withdraw': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'attendance.read': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'attendance.checkin': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'attendance.checkout': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'attendance.manual': ['superadmin', 'admin', 'hr_manager', 'hr_officer', 'hr', 'subadmin', 'team_lead'],
  'shifts.read': ['superadmin', 'admin', 'hr_manager', 'hr_officer', 'hr', 'subadmin', 'team_lead'],
  'shifts.manage': ['superadmin', 'admin'],
  'shifts.assign': ['superadmin', 'admin', 'hr_manager', 'hr'],
  'holidays.read': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'holidays.manage': ['superadmin', 'admin', 'hr_manager', 'hr'],
  'reports.read': ['superadmin', 'admin', 'hr_manager', 'hr'],
  'reports.export': ['superadmin', 'admin', 'hr_manager', 'hr'],
  'notifications.read': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'audit.read': ['superadmin', 'admin', 'hr_manager', 'hr'],
  'notification-settings.manage': ['superadmin', 'admin'],
  'impersonation.read': ['superadmin', 'admin'],
  'tasks.create': ['superadmin', 'admin', 'hr', 'marketing', 'developer'],
  'tasks.read': ['superadmin', 'admin', 'hr', 'marketing', 'developer', 'employee'],
  'tasks.update': ['superadmin', 'admin', 'hr', 'marketing', 'developer', 'employee'],
  'tasks.delete': ['superadmin', 'admin'],
  'documents.create': ['superadmin', 'admin', 'hr'],
  'documents.read': ['superadmin', 'admin', 'hr'],
  'documents.delete': ['superadmin', 'admin', 'hr'],
  'roles.read': ['superadmin', 'admin', 'hr'],
  'roles.create': ['superadmin', 'admin', 'hr'],
  'roles.update': ['superadmin', 'admin', 'hr'],
  'roles.delete': ['superadmin'],
  'payroll.create': ['superadmin', 'admin', 'hr'],
  'payroll.read': ['superadmin', 'admin', 'hr', 'marketing', 'developer', 'employee'],
  'payroll.update': ['superadmin', 'admin', 'hr'],
  'messages.send': ['superadmin', 'admin', 'hr', 'marketing', 'developer', 'employee'],
  'messages.read': ['superadmin', 'admin', 'hr', 'marketing', 'developer', 'employee'],
  'standup.read': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'standup.manage': ['superadmin', 'admin', 'hr_manager', 'hr_officer', 'hr'],
  'noticeboard.read': [
    'superadmin',
    'admin',
    'hr_manager',
    'hr_officer',
    'hr',
    'subadmin',
    'team_lead',
    'marketing',
    'developer',
    'employee',
  ],
  'noticeboard.manage': ['superadmin', 'admin', 'hr_manager', 'hr_officer', 'hr'],
};

const getPermissionAccess = (permission) => {
  const segments = permission.split('.');
  return {
    feature: segments[0],
    access: segments[segments.length - 1],
  };
};

const hasRolePermission = (userRole, permission) => {
  const allowedRoles = PERMISSIONS[permission] || [];
  return allowedRoles.includes(userRole);
};

const hasCustomRolePermission = (customRole, permission) => {
  if (!customRole || !Array.isArray(customRole.permissions)) {
    return false;
  }

  const { feature, access } = getPermissionAccess(permission);

  return customRole.permissions.some(
    (customPermission) =>
      customPermission?.feature === feature &&
      ['both', access].includes(customPermission?.access)
  );
};

const hasPermission = (userOrRole, permission) => {
  if (!userOrRole) {
    return false;
  }

  if (typeof userOrRole === 'string') {
    return hasRolePermission(userOrRole, permission);
  }

  return (
    hasRolePermission(userOrRole.role, permission) ||
    hasCustomRolePermission(userOrRole.employeeId?.customRole || userOrRole.customRole, permission)
  );
};

module.exports = {
  PERMISSIONS,
  ROLES,
  hasCustomRolePermission,
  hasPermission,
  hasRolePermission,
};
