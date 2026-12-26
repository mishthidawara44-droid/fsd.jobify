'use strict';

const mongoose = require('mongoose');

async function connectDB() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/jobify';
  await mongoose.connect(uri);
  const dbName = mongoose.connection.name || 'jobify';
  console.log(`MongoDB connected: ${dbName}`);
}

async function disconnectDB() {
  await mongoose.disconnect();
  console.log('MongoDB disconnected');
}

module.exports = { connectDB, disconnectDB };
