const SystemSetting = require('../models/SystemSetting');
const {
  autoApproveOldPendingRequests,
  markAbsentees,
  remindUpcomingLeaves,
  runMonthlyAccrual,
  runYearEndProcess,
} = require('./leaveAttendanceService');

let schedulerStarted = false;
const executionLedger = {};

const buildExecutionKey = (jobName, dateKey) => `${jobName}:${dateKey}`;

const getFiscalYearStart = async () => {
  const setting = await SystemSetting.findOne({ key: 'fiscal_year_start' });
  return setting?.value || { month: 1, day: 1 };
};

const runJobOncePerKey = async (jobName, dateKey, callback) => {
  const executionKey = buildExecutionKey(jobName, dateKey);

  if (executionLedger[executionKey]) {
    return;
  }

  executionLedger[executionKey] = true;

  try {
    await callback();
  } catch (error) {
    console.error(`[scheduler] ${jobName} failed: ${error.message}`);
  }
};

const initializeSchedulers = async () => {
  if (schedulerStarted || process.env.DISABLE_SCHEDULERS === 'true') {
    return;
  }

  schedulerStarted = true;

  setInterval(async () => {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    const day = now.getUTCDate();
    const hour = now.getUTCHours();
    const minute = now.getUTCMinutes();
    const todayKey = now.toISOString().slice(0, 10);
    const fiscalYearStart = await getFiscalYearStart();

    if (day === 1 && hour === 0 && minute === 1) {
      await runJobOncePerKey('monthly-accrual', `${year}-${String(month).padStart(2, '0')}`, async () => {
        await runMonthlyAccrual(year, month, process.env.SYSTEM_USER_ID || process.env.SEED_USER_ID || null);
      });
    }

    if (month === Number(fiscalYearStart.month) && day === Number(fiscalYearStart.day) && hour === 0 && minute === 1) {
      await runJobOncePerKey('year-end', `${year}`, async () => {
        await runYearEndProcess(year, process.env.SYSTEM_USER_ID || process.env.SEED_USER_ID || null);
      });
    }

    if (hour === 8 && minute === 0) {
      await runJobOncePerKey('leave-reminder', todayKey, async () => {
        await remindUpcomingLeaves(now);
      });
    }

    if (hour === 19 && minute === 0) {
      await runJobOncePerKey('mark-absentees', todayKey, async () => {
        await markAbsentees(now, process.env.SYSTEM_USER_ID || process.env.SEED_USER_ID || null);
      });
    }

    if (hour === 0 && minute === 15) {
      await runJobOncePerKey('auto-approve', todayKey, async () => {
        await autoApproveOldPendingRequests(process.env.SYSTEM_USER_ID || process.env.SEED_USER_ID || null);
      });
    }
  }, 60 * 1000);
};

module.exports = {
  initializeSchedulers,
};
