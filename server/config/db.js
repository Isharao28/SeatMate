const mongoose = require('mongoose');
const { env } = require('./env');

const maskMongoUri = (uri) => {
  if (!uri) return '';
  return uri.replace(/(mongodb(?:\+srv)?:\/\/[^:]+:)([^@]+)(@)/, '$1***$3');
};

const extractDbNameFromUri = (uri) => {
  const withoutQuery = String(uri || '').split('?')[0];
  const schemeEnd = withoutQuery.indexOf('://');
  if (schemeEnd === -1) return '';
  const pathStart = withoutQuery.indexOf('/', schemeEnd + 3);
  if (pathStart === -1) return '';
  return withoutQuery.slice(pathStart + 1).trim();
};

const connectDB = async () => {
  if (!env.mongodbUri) {
    throw new Error(
      'MONGODB_URI is not configured. Copy server/.env.example to server/.env and provide your MongoDB Atlas connection string.'
    );
  }

  mongoose.set('strictQuery', true);

  const connectOptions = {
    serverSelectionTimeoutMS: 10000,
  };

  if (!extractDbNameFromUri(env.mongodbUri)) {
    connectOptions.dbName = 'seatmate';
  }

  const conn = await mongoose.connect(env.mongodbUri, connectOptions);

  if (env.nodeEnv !== 'test') {
    console.log(
      `MongoDB connected (${conn.connection.host}/${conn.connection.name}) [${maskMongoUri(
        env.mongodbUri
      )}]`
    );
  }

  return conn;
};

const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};

const checkTransactionSupport = async () => {
  const admin = mongoose.connection.db.admin();
  const hello = await admin.command({ hello: 1 });
  return Boolean(hello.setName || hello.msg === 'isdbgrid');
};

module.exports = {
  connectDB,
  disconnectDB,
  checkTransactionSupport,
};

