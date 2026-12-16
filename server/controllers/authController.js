const { User } = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { signToken } = require('../utils/jwt');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateRegistrationInput = ({ name, email, password }) => {
  const errors = [];

  if (typeof name !== 'string' || name.trim().length < 2) {
    errors.push('Name must be at least 2 characters');
  } else if (name.trim().length > 80) {
    errors.push('Name cannot exceed 80 characters');
  }

  if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim().toLowerCase())) {
    errors.push('Please provide a valid email address');
  }

  if (typeof password !== 'string' || password.length < 6) {
    errors.push('Password must be at least 6 characters');
  } else if (password.length > 128) {
    errors.push('Password cannot exceed 128 characters');
  }

  if (errors.length > 0) {
    throw new AppError(errors[0], 400, errors);
  }
};

const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body || {};

  validateRegistrationInput({ name, email, password });

  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new AppError('An account with this email already exists', 409);
  }

  // Always enforce 'customer' role on self-registration regardless of request body
  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    password,
    role: 'customer',
  });

  const token = signToken(user);

  res.status(201).json({
    success: true,
    message: 'Account registered successfully',
    token,
    user: user.toJSON(),
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};

  if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim().toLowerCase())) {
    throw new AppError('Please provide a valid email address', 400);
  }

  if (typeof password !== 'string' || password.length === 0) {
    throw new AppError('Password is required', 400);
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+password');

  if (!user || !(await user.comparePassword(password))) {
    throw new AppError('Invalid email or password', 401);
  }

  const token = signToken(user);

  res.status(200).json({
    success: true,
    message: 'Login successful',
    token,
    user: user.toJSON(),
  });
});

const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    user: req.user.toJSON(),
  });
});

module.exports = {
  register,
  login,
  getMe,
};

