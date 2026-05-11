const DEPARTMENTS = ['hr', 'marketing', 'developer', 'sales', 'operations', 'finance'];
const DOCUMENT_ACCESS_LEVELS = ['public', 'department', 'private'];
const DOCUMENT_STATUSES = ['draft', 'issued', 'archived'];
const DOCUMENT_TYPES = [
  'offer_letter',
  'employment_contract',
  'experience_letter',
  'internship_offer',
  'promotion_letter',
  'relieving_letter',
  'passport',
  'aadhar',
  'payroll',
  'performance',
];
const TEMPLATE_MAP = [
  {
    type: 'offer_letter',
    templateName: 'Offer Letter Format (Full-time).docx',
    filePath: '/documents_templets/Offer Letter Format (Full-time).docx',
  },
  {
    type: 'employment_contract',
    templateName: 'Employee Employment Contract - Full Time.docx',
    filePath: '/documents_templets/Employee Employment Contract - Full Time.docx',
  },
  {
    type: 'experience_letter',
    templateName: 'Experience Letter Format.docx',
    filePath: '/documents_templets/Experience Letter Format.docx',
  },
  {
    type: 'internship_offer',
    templateName: 'Internship Offer Format.docx',
    filePath: '/documents_templets/Internship Offer Format.docx',
  },
  {
    type: 'promotion_letter',
    templateName: 'Promotion Letter.docx',
    filePath: '/documents_templets/Promotion Letter.docx',
  },
  {
    type: 'relieving_letter',
    templateName: 'Relieving Letter Format.docx',
    filePath: '/documents_templets/Relieving Letter Format.docx',
  },
];
const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const TASK_STATUSES = ['todo', 'in-progress', 'review', 'completed'];
const PAYMENT_METHODS = ['bank_transfer', 'check', 'cash'];
const PAYMENT_STATUSES = ['pending', 'processed', 'paid'];

const GENDERS = ['male', 'female', 'other'];
const LEAVE_APPLICABLE_GENDERS = ['ALL', 'MALE', 'FEMALE'];
const LEAVE_ACCRUAL_TYPES = ['UPFRONT', 'MONTHLY', 'QUARTERLY'];
const LEAVE_SESSIONS = ['FULL_DAY', 'HALF_DAY_AM', 'HALF_DAY_PM'];
const LEAVE_REQUEST_STATUSES = [
  'PENDING',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'WITHDRAWN',
];
const LEAVE_REQUEST_LOG_ACTIONS = [
  'CREATED',
  'SUBMITTED',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'WITHDRAWN',
  'NOTE_ADDED',
  'DOCUMENT_UPLOADED',
];
const LEAVE_BALANCE_TRANSACTION_TYPES = [
  'ACCRUAL',
  'DEDUCTION',
  'CARRY_FORWARD',
  'MANUAL_ADJUSTMENT',
  'REINSTATEMENT',
  'EXPIRY',
];
const ATTENDANCE_STATUSES = [
  'PRESENT',
  'ABSENT',
  'HALF_DAY',
  'ON_LEAVE',
  'HOLIDAY',
  'WEEKEND',
  'WORK_FROM_HOME',
  'LATE',
  'EARLY_DEPARTURE',
];
const HOLIDAY_TYPES = ['PUBLIC', 'COMPANY', 'OPTIONAL'];
const DEFAULT_WEEKEND_DAY_INDICES = [0, 6];

module.exports = {
  ATTENDANCE_STATUSES,
  DEFAULT_WEEKEND_DAY_INDICES,
  DEPARTMENTS,
  DOCUMENT_ACCESS_LEVELS,
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
  GENDERS,
  TEMPLATE_MAP,
  HOLIDAY_TYPES,
  LEAVE_ACCRUAL_TYPES,
  LEAVE_APPLICABLE_GENDERS,
  LEAVE_BALANCE_TRANSACTION_TYPES,
  LEAVE_REQUEST_LOG_ACTIONS,
  LEAVE_REQUEST_STATUSES,
  LEAVE_SESSIONS,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  TASK_PRIORITIES,
  TASK_STATUSES,
};
