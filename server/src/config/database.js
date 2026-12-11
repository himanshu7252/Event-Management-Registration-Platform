const mongoose = require('mongoose');
const Organization = require('../models/organization');
const Event = require('../models/event');
const Registration = require('../models/registration');

class DatabaseStartupError extends Error {}

async function connectDatabase({
  uri = process.env.MONGO_URI, dbName = process.env.MONGO_DB_NAME || 'eventflow',
  maxPoolSize = 100, ensureIndexes = true,
} = {}) {
  if (typeof uri !== 'string' || !/^mongodb(?:\+srv)?:\/\//i.test(uri)) {
    throw new DatabaseStartupError('Set MONGO_URI to a valid MongoDB connection string in server/.env.');
  }

  try {
    await mongoose.connect(uri, {
      dbName,
      maxPoolSize,
      serverSelectionTimeoutMS: 10000,
      autoCreate: false,
      autoIndex: false,
    });
  } catch (error) {
    if (error.code === 18 || /authentication failed|bad auth/i.test(error.message)) {
      throw new DatabaseStartupError('MongoDB authentication failed. Check the database user credentials.', { cause: error });
    }
    throw new DatabaseStartupError('MongoDB connection failed. Check the Atlas connection string and network access list.', { cause: error });
  }

  if (!ensureIndexes) return;
  try {
    await Promise.all([Organization, Event, Registration].map((model) => model.createIndexes()));
  } catch (error) {
    throw new DatabaseStartupError('MongoDB is connected, but model indexes could not be created. Check the database user permissions and existing indexes.', { cause: error });
  }
}

function isDatabaseReady() {
  return mongoose.connection.readyState === mongoose.STATES.connected;
}

async function disconnectDatabase() {
  await mongoose.disconnect();
}

module.exports = { connectDatabase, disconnectDatabase, isDatabaseReady, DatabaseStartupError };
