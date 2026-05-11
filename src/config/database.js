const mongoose = require('mongoose');

let connectionPromise = null;

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!connectionPromise) {
    connectionPromise = mongoose.connect(process.env.MONGODB_URI).then((connection) => {
      console.log(`MongoDB connected: ${connection.connection.host}`);
      return connection;
    });
  }

  try {
    return await connectionPromise;
  } catch (error) {
    connectionPromise = null;
    console.error(`Database connection failed: ${error.message}`);
    throw error;
  }
};

module.exports = connectDB;
