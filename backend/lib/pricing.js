const db = require('../db');
const { getSettings } = require('./settings');
const { distanceKm } = require('./geo');

// Kategoride çevrimiçi ve onaylı ustaların konumları
function workerLocationsFor(categoryId) {
  return db.prepare(`
    SELECT current_lat AS lat, current_lng AS lng FROM worker_profiles
    WHERE is_online = 1 AND verification_status = 'approved' AND category_id = ?
      AND current_lat IS NOT NULL AND current_lng IS NOT NULL`).all(categoryId);
}

function laborFee(categoryId, hours) {
  const c = db.prepare('SELECT base_hourly_rate AS r FROM categories WHERE id = ?').get(categoryId);
  return Math.round((c ? c.r : 0) * hours);
}

function travelFee(km) {
  return Math.round(km * getSettings().per_km);
}

function nearestWorkerDistance(categoryId, lat, lng) {
  if (lat == null || lng == null) return null;
  let best = null;
  for (const w of workerLocationsFor(categoryId)) {
    const d = distanceKm(lat, lng, w.lat, w.lng);
    if (best === null || d < best) best = d;
  }
  return best;
}

module.exports = { workerLocationsFor, laborFee, travelFee, nearestWorkerDistance };
