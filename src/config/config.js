/**
 * Central application config.
 *
 * DYNAMIC_MODELS is a registry array that tracks every Mongoose model
 * registered at startup. It mirrors the pattern from the reference code —
 * each entry is { name: <collectionName>, model: <MongooseModel> }.
 *
 * This lets any service do a dynamic model lookup by collection name
 * instead of importing models directly, which keeps the service layer
 * decoupled from the data layer.
 */

const config = {
  // Populated from .env at startup
  PORT: process.env.PORT || 3000,
  MONGO_URI: process.env.MONGO_URI || 'mongodb://localhost:27017/finedge',
  JWT_SECRET: process.env.JWT_SECRET || 'finedge_dev_secret',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  NODE_ENV: process.env.NODE_ENV || 'development',
  CACHE_TTL_MS: parseInt(process.env.CACHE_TTL_MS, 10) || 60_000,

  /**
   * Dynamic model registry.
   * Each model self-registers here on first require.
   * Shape: Array<{ name: string, model: MongooseModel }>
   */
  DYNAMIC_MODELS: [],
};

module.exports = { config };
