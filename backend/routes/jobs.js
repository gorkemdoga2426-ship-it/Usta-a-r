const express = require('express');
const db = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { getSettings } = require('../lib/settings');
const { distanceKm } = require('../lib/geo');
const { laborFee, travelFee, workerLocationsFor, nearestWorkerDistance } = require('../lib/pricing');

const router = express.Router();

const OFFER_SECONDS = 30;
const HOURS = [1, 2, 3, 4, 6, 8];
const round1 = (n) => Math.round(n * 10) / 10;
const parseHours = (v) => (HOURS.includes(Number(v)) ? Number(v) : 1);
const numOrNull = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const JOB_SELECT = `
  SELECT sr.*,
         c.name AS category_name, c.icon AS category_icon,
         cu.full_name AS customer_name, cu.phone AS customer_phone,
         wu.full_name AS worker_name, wu.phone AS worker_phone,
         wp.current_lat AS worker_lat, wp.current_lng AS worker_lng
  FROM service_requests sr
  JOIN categories c ON c.id = sr.category_id
  JOIN users cu ON cu.id = sr.customer_id
  LEFT JOIN users wu ON wu.id = sr.worker_id
  LEFT JOIN worker_profiles wp ON wp.user_id = sr.worker_id`;

// Kabul öncesi ustaya müşterinin telefonu ve usta bilgisi gösterilmez; adres (pin) gösterilir.
function hideContact(job) {
  const { customer_phone, worker_name, worker_phone, worker_lat, worker_lng, ...rest } = job;
  return rest;
}

const workerProfile = (userId) =>
  db.prepare('SELECT is_online, category_id, verification_status FROM worker_profiles WHERE user_id = ?').get(userId);

const TRANSITIONS = {
  customer: { pending: ['cancelled'], accepted: ['cancelled'] },
  worker: { accepted: ['in_progress'], in_progress: ['completed'] },
};

// Müşteri teklifi: işçilik + en yakın uygun ustaya göre yol ücreti
router.get('/quote', authenticate, requireRole('customer'), (req, res) => {
  const categoryId = Number(req.query.category_id);
  if (!db.prepare('SELECT 1 FROM categories WHERE id = ?').get(categoryId)) {
    return res.status(400).json({ error: 'Geçersiz kategori' });
  }
  const hours = parseHours(req.query.hours);
  const lat = numOrNull(req.query.lat);
  const lng = numOrNull(req.query.lng);
  const labor = laborFee(categoryId, hours);
  const d = nearestWorkerDistance(categoryId, lat, lng);
  const travel = d === null ? 0 : travelFee(d);
  res.json({
    hours,
    labor_fee: labor,
    travel_fee: travel,
    total: labor + travel,
    distance_km: d === null ? null : round1(d),
    available_workers: workerLocationsFor(categoryId).length,
  });
});

// Haritada gösterilecek, kimliksiz müsait usta konumları
router.get('/nearby', authenticate, requireRole('customer'), (req, res) => {
  const categoryId = Number(req.query.category_id);
  res.json(workerLocationsFor(categoryId).map((w) => ({ lat: w.lat, lng: w.lng })));
});

router.post('/', authenticate, requireRole('customer'), (req, res) => {
  const categoryId = Number(req.body.category_id);
  const description = String(req.body.description || '').trim();
  const hours = parseHours(req.body.hours);
  const lat = numOrNull(req.body.customer_lat);
  const lng = numOrNull(req.body.customer_lng);

  if (!db.prepare('SELECT 1 FROM categories WHERE id = ?').get(categoryId)) {
    return res.status(400).json({ error: 'Geçersiz kategori' });
  }
  if (!description) return res.status(400).json({ error: 'Lütfen sorunu anlatın' });
  if (lat === null || lng === null) return res.status(400).json({ error: 'Lütfen haritada adresinizi işaretleyin' });

  const busy = db.prepare(
    "SELECT 1 FROM service_requests WHERE customer_id = ? AND status IN ('pending','accepted','in_progress')"
  ).get(req.user.id);
  if (busy) return res.status(409).json({ error: 'Devam eden bir talebiniz var' });

  const info = db.prepare(`
    INSERT INTO service_requests (customer_id, category_id, description, hours, labor_fee, customer_lat, customer_lng)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(req.user.id, categoryId, description, hours, laborFee(categoryId, hours), lat, lng);

  const job = db.prepare(`${JOB_SELECT} WHERE sr.id = ?`).get(info.lastInsertRowid);
  req.app.get('io').emit('new_job', { id: job.id, category_id: job.category_id });
  res.json({ message: 'Usta aranıyor', job });
});

router.get('/customer', authenticate, requireRole('customer'), (req, res) => {
  res.json(db.prepare(`${JOB_SELECT} WHERE sr.customer_id = ? ORDER BY sr.created_at DESC`).all(req.user.id));
});

router.get('/worker', authenticate, requireRole('worker'), (req, res) => {
  res.json(db.prepare(`${JOB_SELECT} WHERE sr.worker_id = ? ORDER BY sr.created_at DESC`).all(req.user.id));
});

// Usta için açık talepler: mesafe, yol ücreti, toplam ve kendi kazancı
router.get('/available', authenticate, requireRole('worker'), (req, res) => {
  const p = workerProfile(req.user.id);
  if (!p || p.verification_status !== 'approved' || !p.is_online || !p.category_id) return res.json([]);

  const s = getSettings();
  const me = db.prepare('SELECT current_lat AS lat, current_lng AS lng FROM worker_profiles WHERE user_id = ?').get(req.user.id);
  const rows = db.prepare(`${JOB_SELECT}
    WHERE sr.status = 'pending'
      AND sr.created_at > datetime('now', '-${OFFER_SECONDS} seconds')
      AND sr.category_id = ? AND sr.customer_id != ?
    ORDER BY sr.created_at DESC LIMIT 20`).all(p.category_id, req.user.id);

  res.json(rows.map((j) => {
    const hasPos = me && me.lat != null && j.customer_lat != null;
    const d = hasPos ? distanceKm(me.lat, me.lng, j.customer_lat, j.customer_lng) : null;
    const travel = d === null ? 0 : Math.round(d * s.per_km);
    const total = j.labor_fee + travel;
    return {
      ...hideContact(j),
      distance_km: d === null ? null : round1(d),
      travel_fee: travel,
      total,
      earning: Math.max(0, total - s.commission),
    };
  }));
});

router.post('/:id/accept', authenticate, requireRole('worker'), (req, res) => {
  const p = workerProfile(req.user.id);
  if (!p || p.verification_status !== 'approved') {
    return res.status(403).json({ error: 'Belgeleriniz onaylanmadan iş kabul edemezsiniz' });
  }
  if (!p.is_online) return res.status(400).json({ error: 'İş kabul etmek için çevrimiçi olun' });

  const busy = db.prepare("SELECT 1 FROM service_requests WHERE worker_id = ? AND status IN ('accepted','in_progress')").get(req.user.id);
  if (busy) return res.status(409).json({ error: 'Devam eden bir işiniz var' });

  const job = db.prepare('SELECT * FROM service_requests WHERE id = ?').get(req.params.id);
  if (!job) return res.status(404).json({ error: 'İş bulunamadı' });

  // Fiyat sunucuda hesaplanır: işçilik + usta-müşteri mesafesi × km ücreti
  const s = getSettings();
  const me = db.prepare('SELECT current_lat AS lat, current_lng AS lng FROM worker_profiles WHERE user_id = ?').get(req.user.id);
  const d = me && me.lat != null && job.customer_lat != null
    ? distanceKm(me.lat, me.lng, job.customer_lat, job.customer_lng)
    : 0;
  const travel = Math.round(d * s.per_km);
  const price = job.labor_fee + travel;
  const earning = Math.max(0, price - s.commission);

  // Koşullar UPDATE içinde: iki usta aynı anda kabul ederse yalnızca biri kazanır.
  const info = db.prepare(`
    UPDATE service_requests
    SET worker_id = ?, status = 'accepted', distance_km = ?, travel_fee = ?,
        agreed_price = ?, commission = ?, worker_earning = ?
    WHERE id = ? AND status = 'pending' AND category_id = ? AND customer_id != ?
      AND created_at > datetime('now', '-${OFFER_SECONDS} seconds')`)
    .run(req.user.id, round1(d), travel, price, s.commission, earning, job.id, p.category_id, req.user.id);

  if (info.changes === 0) return res.status(409).json({ error: 'İş artık müsait değil veya süre doldu' });

  const updated = db.prepare(`${JOB_SELECT} WHERE sr.id = ?`).get(job.id);
  req.app.get('io').emit('job_updated', {
    id: job.id, customer_id: job.customer_id, worker_id: req.user.id, status: 'accepted',
  });
  res.json({ message: 'İş kabul edildi', job: updated });
});

router.patch('/:id/status', authenticate, (req, res) => {
  const job = db.prepare('SELECT * FROM service_requests WHERE id = ?').get(req.params.id);
  if (!job) return res.status(404).json({ error: 'İş bulunamadı' });

  const isOwner =
    (req.user.role === 'customer' && job.customer_id === req.user.id) ||
    (req.user.role === 'worker' && job.worker_id === req.user.id);
  if (!isOwner) return res.status(403).json({ error: 'Yetki yok' });

  const allowed = (TRANSITIONS[req.user.role] || {})[job.status] || [];
  const next = req.body.status;
  if (!allowed.includes(next)) return res.status(400).json({ error: 'Bu durum değişikliği yapılamaz' });

  db.transaction(() => {
    db.prepare(`
      UPDATE service_requests
      SET status = ?, completed_at = CASE WHEN ? = 'completed' THEN CURRENT_TIMESTAMP ELSE completed_at END
      WHERE id = ?`).run(next, next, job.id);

    if (next === 'completed') {
      db.prepare('UPDATE worker_profiles SET total_jobs = total_jobs + 1 WHERE user_id = ?').run(job.worker_id);
      db.prepare('INSERT INTO ledger (user_id, job_id, amount, type) VALUES (?, ?, ?, ?)')
        .run(job.worker_id, job.id, job.worker_earning || 0, 'earning');
      db.prepare('UPDATE users SET points = points + 10 WHERE id = ?').run(job.worker_id);
      db.prepare('UPDATE users SET points = points + 5 WHERE id = ?').run(job.customer_id);
    }
  })();

  const updated = db.prepare(`${JOB_SELECT} WHERE sr.id = ?`).get(job.id);
  req.app.get('io').emit('job_updated', {
    id: job.id, customer_id: job.customer_id, worker_id: job.worker_id, status: next,
  });
  res.json({ message: 'Güncellendi', job: updated });
});

// Müşteri, tamamlanan işi 1-5 yıldızla puanlar; ustanın ortalaması güncellenir
router.post('/:id/rate', authenticate, requireRole('customer'), (req, res) => {
  const rating = Number(req.body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Puan 1 ile 5 arasında olmalı' });
  }
  const job = db.prepare('SELECT * FROM service_requests WHERE id = ?').get(req.params.id);
  if (!job || job.customer_id !== req.user.id) return res.status(404).json({ error: 'İş bulunamadı' });
  if (job.status !== 'completed') return res.status(400).json({ error: 'Yalnızca tamamlanan işler puanlanabilir' });
  if (job.customer_rating) return res.status(409).json({ error: 'Bu iş zaten puanlandı' });

  db.transaction(() => {
    db.prepare('UPDATE service_requests SET customer_rating = ? WHERE id = ?').run(rating, job.id);
    const avg = db.prepare(
      'SELECT AVG(customer_rating) AS a FROM service_requests WHERE worker_id = ? AND customer_rating IS NOT NULL'
    ).get(job.worker_id).a;
    db.prepare('UPDATE worker_profiles SET rating = ? WHERE user_id = ?').run(Math.round(avg * 100) / 100, job.worker_id);
  })();
  res.json({ message: 'Puanınız kaydedildi' });
});

module.exports = router;
