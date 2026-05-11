require('dotenv').config();

const http = require('http');

const app = require('./src/app');
const { initializeApp } = require('./src/config/bootstrap');
const { initializeSchedulers } = require('./src/services/schedulerService');
const { initializeSocket } = require('./src/services/socketService');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await initializeApp();

    const server = http.createServer(app);
    initializeSocket(server);
    await initializeSchedulers();

    server.listen(PORT, () => {
      console.log(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
    });

    process.on('unhandledRejection', (error) => {
      console.error(`Unhandled rejection: ${error.message}`);
      server.close(() => process.exit(1));
    });

    process.on('SIGTERM', () => {
      server.close(() => process.exit(0));
    });
  } catch (error) {
    console.error(`Server startup failed: ${error.message}`);
    process.exit(1);
  }
};

startServer();
