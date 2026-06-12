const fs = require('fs/promises');
const path = require('path');

// Evaluated lazily so tests can set DATA_DIR before requiring this module
function getDataDir() {
  return process.env.DATA_DIR || path.join(__dirname, '../data');
}

/**
 * Reads a JSON data file and returns its parsed contents.
 * @param {string} filename - e.g. 'users.json'
 * @returns {Promise<Array>}
 */
async function readData(filename) {
  const filePath = path.join(getDataDir(), filename);
  const raw = await fs.readFile(filePath, 'utf-8');
  return JSON.parse(raw);
}

/**
 * Writes data array to a JSON file with pretty formatting.
 * @param {string} filename - e.g. 'users.json'
 * @param {Array} data
 */
async function writeData(filename, data) {
  const filePath = path.join(getDataDir(), filename);
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

module.exports = { readData, writeData };
