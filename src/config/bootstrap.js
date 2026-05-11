const connectDB = require('./database');
const { ensureDemoUsers } = require('../services/demoUserService');
const { ensureLeaveAttendanceSeedData } = require('../services/leaveAttendanceSeedService');

let bootstrapPromise = null;

const initializeApp = async () => {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      await connectDB();
      await ensureDemoUsers();
      await ensureLeaveAttendanceSeedData();
    })().catch((error) => {
      bootstrapPromise = null;
      throw error;
    });
  }

  return bootstrapPromise;
};

module.exports = {
  initializeApp,
};
