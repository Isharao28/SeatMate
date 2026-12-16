const http = require('http');
const { env, validateEnv } = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { createApp } = require('./app');
const { initSocketServer } = require('./socket');

const startServer = async () => {
  validateEnv({ requireDb: true, requireJwt: true });
  await connectDB();

  const app = createApp();
  const server = http.createServer(app);
  const io = initSocketServer(server, app);

  server.listen(env.port, () => {
    console.log(`SeatMate API & Socket.IO server listening on port ${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async (signal) => {
    console.log(`${signal} received. Shutting down SeatMate server...`);
    io.close();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

if (require.main === module) {
  startServer().catch((error) => {
    console.error('Failed to start SeatMate server:', error.message);
    process.exit(1);
  });
}

module.exports = { startServer };

