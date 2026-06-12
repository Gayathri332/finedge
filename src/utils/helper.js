/**
 * Generic helper utilities.
 * Mirrors the helper pattern from the reference codebase.
 */

/**
 * Add a key-value pair to a plain object.
 * @param {Record<string, any>} obj
 * @param {string} key
 * @param {any} value
 */
function addJson(obj, key, value) {
  obj[key] = value;
}

/**
 * Search an array of objects for one whose [searchKey] matches [searchValue].
 * Returns the matched object or null.
 *
 * Example:
 *   findJsonInJsonArray(config.DYNAMIC_MODELS, 'users', 'name')
 *   → { name: 'users', model: UserModel }  or  null
 *
 * @param {Array<Record<string, any>>} arr
 * @param {any} searchValue
 * @param {string} searchKey
 * @returns {Record<string, any> | null}
 */
function findJsonInJsonArray(arr, searchValue, searchKey) {
  if (!Array.isArray(arr)) return null;
  return arr.find((item) => item[searchKey] === searchValue) || null;
}

/**
 * Build a standardised API response object.
 * @param {boolean} success
 * @param {string} message
 * @param {any} [data]
 * @returns {{ success: boolean, message: string, data?: any }}
 */
function buildResponse(success, message, data) {
  const response = { success, message };
  if (data !== undefined) response.data = data;
  return response;
}

module.exports = { addJson, findJsonInJsonArray, buildResponse };
