/**
 * Shared Jest setup helpers for MongoDB Memory Server.
 * Each test file imports connectDB / disconnectDB / clearDB as needed.
 */

const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod;

/**
 * Start in-memory MongoDB and connect Mongoose.
 * Call in beforeAll().
 */
async function connectDB() {
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  process.env.MONGO_URI = uri;
  await mongoose.connect(uri);
}

/**
 * Drop all collections between tests.
 * Call in beforeEach() for full isolation.
 */
async function clearDB() {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
}

/**
 * Disconnect Mongoose and stop the in-memory server.
 * Call in afterAll().
 */
async function disconnectDB() {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
  if (mongod) await mongod.stop();
}

module.exports = { connectDB, clearDB, disconnectDB };
