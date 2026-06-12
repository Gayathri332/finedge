/**
 * Simple in-memory key-value cache with per-entry TTL expiry.
 * Used by /summary to avoid recomputing analytics on every request.
 *
 * TTL defaults to the CACHE_TTL_MS env variable (default 60 seconds).
 */

const DEFAULT_TTL = parseInt(process.env.CACHE_TTL_MS, 10) || 60_000;

class CacheService {
  constructor() {
    this._store = new Map();
  }

  /**
   * Store a value under a key with an optional TTL in ms.
   * @param {string} key
   * @param {*} value
   * @param {number} [ttl=DEFAULT_TTL]
   */
  set(key, value, ttl = DEFAULT_TTL) {
    const expiresAt = Date.now() + ttl;
    this._store.set(key, { value, expiresAt });
  }

  /**
   * Retrieve a value. Returns undefined if the entry is missing or expired.
   * Expired entries are lazily deleted on access.
   * @param {string} key
   * @returns {*}
   */
  get(key) {
    const entry = this._store.get(key);
    if (!entry) return undefined;

    if (Date.now() > entry.expiresAt) {
      this._store.delete(key);
      return undefined;
    }

    return entry.value;
  }

  /**
   * Explicitly remove a key (e.g. after a mutating write).
   * @param {string} key
   */
  invalidate(key) {
    this._store.delete(key);
  }

  /**
   * Remove all entries whose keys start with a given prefix.
   * Useful for invalidating all summary caches after a transaction write.
   * @param {string} prefix
   */
  invalidateByPrefix(prefix) {
    for (const key of this._store.keys()) {
      if (key.startsWith(prefix)) {
        this._store.delete(key);
      }
    }
  }

  /** Clear the entire cache (useful in tests). */
  clear() {
    this._store.clear();
  }

  /** Return cache size (useful in tests/debugging). */
  get size() {
    return this._store.size;
  }
}

// Export a singleton so all modules share one cache instance.
module.exports = new CacheService();
