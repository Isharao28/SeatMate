const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const AppError = require('./AppError');

const signToken = (user) => {
  if (!env.jwtSecret) {
    throw new AppError('JWT_SECRET is not configured on the server', 500);
  }

  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
};

const verifyToken = (token) => {
  if (!env.jwtSecret) {
    throw new AppError('JWT_SECRET is not configured on the server', 500);
  }

  return jwt.verify(token, env.jwtSecret);
};

module.exports = { signToken, verifyToken };

