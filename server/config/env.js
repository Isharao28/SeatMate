const dotenv = require('dotenv');

dotenv.config();

const parsePositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parsePositiveInt(process.env.PORT, 5000),
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  seatHoldDurationMinutes: parsePositiveInt(process.env.SEAT_HOLD_DURATION_MINUTES, 5),
};

const validateEnv = ({ requireDb = true, requireJwt = true } = {}) => {
  const missing = [];
  if (requireDb && !env.mongodbUri) missing.push('MONGODB_URI');
  if (requireJwt && !env.jwtSecret) missing.push('JWT_SECRET');

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
};

module.exports = { env, validateEnv };

