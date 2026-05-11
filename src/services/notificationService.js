const nodemailer = require('nodemailer');

const NotificationLog = require('../models/NotificationLog');

let transporter;

const getTransporter = () => {
  if (!transporter) {
    transporter =
      process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
        ? nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT) || 587,
            secure: false,
            auth: {
              user: process.env.SMTP_USER,
              pass: process.env.SMTP_PASS,
            },
          })
        : nodemailer.createTransport({
            jsonTransport: true,
          });
  }

  return transporter;
};

const renderNotificationHtml = ({ title, message, actionText = 'Open request', link }) => `
  <div style="font-family: Arial, sans-serif; background:#f8fafc; padding:24px;">
    <div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:18px; padding:28px; border:1px solid #e2e8f0;">
      <p style="font-size:12px; letter-spacing:0.2em; text-transform:uppercase; color:#64748b; margin:0 0 10px;">SocioHR</p>
      <h1 style="font-size:22px; line-height:1.3; color:#0f172a; margin:0 0 12px;">${title}</h1>
      <p style="font-size:14px; line-height:1.7; color:#334155; margin:0 0 20px;">${message}</p>
      ${
        link
          ? `<a href="${link}" style="display:inline-block; background:#0f766e; color:#ffffff; text-decoration:none; padding:12px 18px; border-radius:12px; font-weight:600;">${actionText}</a>`
          : ''
      }
    </div>
  </div>
`;

const normalizeRecipient = (recipient) => {
  if (!recipient) {
    return null;
  }

  const user = recipient.userId && recipient.email ? recipient : recipient.userId || recipient;
  const employeeId = recipient.employeeId?._id || recipient.employeeId || (recipient.firstName ? recipient._id : null);

  if (!user?._id) {
    return null;
  }

  return {
    userId: user._id,
    email: user.email,
    employeeId,
  };
};

const sendNotification = async ({
  recipients,
  event,
  title,
  message,
  link = null,
  actionText,
  metadata = null,
}) => {
  const normalizedRecipients = (recipients || []).map(normalizeRecipient).filter(Boolean);

  if (!normalizedRecipients.length) {
    return [];
  }

  const createdLogs = [];
  const mailer = getTransporter();

  for (const recipient of normalizedRecipients) {
    createdLogs.push(
      await NotificationLog.create({
        recipientId: recipient.userId,
        relatedEmployeeId: recipient.employeeId,
        event,
        channel: 'IN_APP',
        title,
        message,
        link,
        metadata,
      })
    );

    if (!recipient.email) {
      continue;
    }

    try {
      await mailer.sendMail({
        from: process.env.SMTP_FROM || 'no-reply@socialhr.local',
        to: recipient.email,
        subject: title,
        html: renderNotificationHtml({ title, message, link, actionText }),
      });

      createdLogs.push(
        await NotificationLog.create({
          recipientId: recipient.userId,
          relatedEmployeeId: recipient.employeeId,
          event,
          channel: 'EMAIL',
          title,
          message,
          link,
          metadata,
        })
      );
    } catch (error) {
      createdLogs.push(
        await NotificationLog.create({
          recipientId: recipient.userId,
          relatedEmployeeId: recipient.employeeId,
          event,
          channel: 'EMAIL',
          title,
          message,
          link,
          metadata: {
            ...metadata,
            error: error.message,
          },
          status: 'FAILED',
        })
      );
    }
  }

  return createdLogs;
};

module.exports = {
  renderNotificationHtml,
  sendNotification,
};
