const mongoose = require('mongoose');
const { CONSTANTS } = require('../config/constants');

// ─── Connection State Map (mirrors reference DB_STATE) ────────────────────────

const DB_STATE = {
  DISCONNECTED:  0,
  CONNECTED:     1,
  CONNECTING:    2,
  DISCONNECTING: 3,
};

// ─── DB Class ─────────────────────────────────────────────────────────────────

class DB {
  /**
   * Returns the active mongoose.Connection instance.
   * @returns {mongoose.Connection}
   */
  getDB() {
    return DB.db;
  }

  /**
   * Connect to MongoDB with exponential retry.
   * Retries up to CONSTANTS.MONGODB_RETRY_COUNT times before throwing.
   *
   * @param {string} uri  - MongoDB connection URI
   * @returns {Promise<mongoose.Mongoose>}
   */
  async connectWithRetry(uri) {
    let conn;

    for (let i = 0; i < CONSTANTS.MONGODB_RETRY_COUNT; i++) {
      try {
        conn = await mongoose.connect(uri, {
          serverSelectionTimeoutMS: CONSTANTS.MONGODB_RECONNECT_INTERVAL,
        });
        break; // connection succeeded — exit retry loop
      } catch (err) {
        console.error(
          `[DB] Mongoose failed to connect (attempt ${i + 1}/${CONSTANTS.MONGODB_RETRY_COUNT}). ` +
          `Retrying in ${CONSTANTS.MONGODB_RETRY_DELAY_MS / 1000}s...`,
          err.message,
        );

        // Don't wait after the last attempt
        if (i < CONSTANTS.MONGODB_RETRY_COUNT - 1) {
          await new Promise((resolve) =>
            setTimeout(resolve, CONSTANTS.MONGODB_RETRY_DELAY_MS),
          );
        }
      }
    }

    if (!conn) {
      throw new Error(
        '[DB] Mongoose failed to connect to MongoDB after ' +
        `${CONSTANTS.MONGODB_RETRY_COUNT} attempts.`,
      );
    }

    mongoose.Promise = global.Promise;
    DB.db = mongoose.connection;

    return conn;
  }

  /**
   * Gracefully close the mongoose connection.
   * Accepts an optional callback for cleanup tasks (e.g. in tests).
   *
   * @param {() => void} [callback]
   */
  connectionClose(callback) {
    mongoose.connection
      .close()
      .then(() => {
        console.info('[DB] Mongoose connection closed');
        if (callback) callback();
      })
      .catch((err) => {
        console.error('[DB] Error closing Mongoose connection:', err.message);
        if (callback) callback();
      });
  }
}

// ─── Helper — quick connection state check ────────────────────────────────────

/**
 * Returns true if mongoose is currently connected.
 * @returns {boolean}
 */
function isDBConnected() {
  return mongoose.connection.readyState === DB_STATE.CONNECTED;
}

// ─── Global Connection Event Listeners ───────────────────────────────────────

mongoose.connection.on('error', (err) => {
  console.error('[DB] Mongoose error:', err.message);
});

mongoose.connection.on('connected', () => {
  console.info('[DB] MongoDB connected successfully');
});

mongoose.connection.on('disconnected', () => {
  console.info('[DB] Mongoose disconnected');
});

mongoose.connection.on('reconnected', () => {
  console.info('[DB] Mongoose reconnected');
});

// ─── Exports ──────────────────────────────────────────────────────────────────

module.exports = { DB, DB_STATE, isDBConnected };