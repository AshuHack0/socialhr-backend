const { body } = require('express-validator');

const createConversationValidation = [
  body('participantIds').isArray({ min: 1 }).withMessage('participantIds must be a non-empty array'),
  body('participantIds.*').isMongoId().withMessage('Each participant id must be valid'),
  body('isGroup').optional().isBoolean().withMessage('isGroup must be boolean'),
  body('groupName').optional().isString().trim().isLength({ min: 2, max: 80 }).withMessage('groupName must be 2-80 chars'),
];

const sendMessageValidation = [
  body('message').optional({ checkFalsy: true }).trim().isLength({ max: 4000 }).withMessage('Message is too long'),
  body('attachments').optional().isArray().withMessage('attachments must be an array'),
  body('replyTo').optional({ checkFalsy: true }).isMongoId().withMessage('replyTo must be a valid message id'),
  body().custom((value) => {
    const hasMessage = typeof value.message === 'string' && value.message.trim().length > 0;
    const hasAttachments = Array.isArray(value.attachments) && value.attachments.length > 0;
    if (!hasMessage && !hasAttachments) {
      throw new Error('Message or attachment is required');
    }
    return true;
  }),
];

module.exports = {
  createConversationValidation,
  sendMessageValidation,
};
