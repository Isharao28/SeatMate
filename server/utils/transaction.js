const mongoose = require('mongoose');
const AppError = require('./AppError');

const isReplicaSetError = (error) => {
  const message = error?.message || '';
  return (
    message.includes('Transaction numbers are only allowed on a replica set member or mongos') ||
    message.includes('replica set')
  );
};

/**
 * Executes a multi-document database operation inside a MongoDB ACID transaction.
 * Requires a replica-set-compatible MongoDB deployment (e.g., MongoDB Atlas).
 */
const runInTransaction = async (work) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (error) {
    if (isReplicaSetError(error)) {
      throw new AppError(
        'Database transactions require a replica-set-compatible MongoDB deployment (such as MongoDB Atlas).',
        503
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

module.exports = { runInTransaction };

