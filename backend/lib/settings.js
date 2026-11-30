const db = require('../db');

const DEFAULTS = { commission: 100, per_km: 15 };

function getSettings() {
  const out = { ...DEFAULTS };
  for (const r of db.prepare('SELECT key, value FROM settings').all()) out[r.key] = Number(r.value);
  return out;
}

module.exports = { getSettings };
