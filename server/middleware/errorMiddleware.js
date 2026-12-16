const { env } = require('../config/env');
const AppError = require('../utils/AppError');

const notFoundHandler = (req, _res, next) => {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
};

const errorHandler = (err, _req, res, _next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let details = err.details || undefined;

  if (err.name === 'ValidationError') {
    statusCode = 400;
    const errors = Object.values(err.errors).map((item) => item.message);
    message = errors[0] || 'Validation failed';
    details = errors;
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path || 'identifier'} format`;
  } else if (err.code === 11000) {
    statusCode = 409;
    const duplicatedField = Object.keys(err.keyPattern || err.keyValue || {})[0];
    message = duplicatedField
      ? `A record with this ${duplicatedField} already exists`
      : 'Duplicate value violates unique constraint';
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Authentication token has expired';
  } else if (statusCode === 500 && env.nodeEnv === 'production') {
    message = 'An unexpected server error occurred';
  }

  if (env.nodeEnv !== 'test' && statusCode >= 500) {
    console.error('[SeatMate Error]', err.message);
  }

  const payload = {
    success: false,
    message,
  };

  if (details) {
    payload.details = details;
  }

  if (env.nodeEnv === 'development' && statusCode >= 500) {
    payload.errorType = err.name;
  }

  res.status(statusCode).json(payload);
};

module.exports = { notFoundHandler, errorHandler };

