const express = require('express');
const db = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { getSettings } = require('../lib/settings');

const router = express.Router();
router.use(authenticate, requireRole('admin'));

const count = (sql, ...args) => db.prepare(sql).get(...args).c;

router.get('/stats', (req, res) => {
  res.json({
    customers: count("SELECT COUNT(*) AS c FROM users WHERE role = 'customer'"),
    workers: count("SELECT COUNT(*) AS c FROM users WHERE role = 'worker'"),
    pendingWorkers: count("SELECT COUNT(*) AS c FROM worker_profiles WHERE verification_status = 'pending'"),
    openJobs: count("SELECT COUNT(*) AS c FROM service_requests WHERE status = 'pending'"),
    activeJobs: count("SELECT COUNT(*) AS c FROM service_requests WHERE status IN ('accepted','in_progress')"),
    completedJobs: count("SELECT COUNT(*) AS c FROM service_requests WHERE status = 'completed'"),
  });
});

router.get('/finance', (req, res) => {
  res.json(db.prepare(`
    SELECT COUNT(*) AS jobs,
           COALESCE(SUM(agreed_price), 0) AS gross,
           COALESCE(SUM(commission), 0) AS commission,
           COALESCE(SUM(worker_earning), 0) AS worker_earnings
    FROM service_requests WHERE status = 'completed'`).get());
});

router.get('/settings', (req, res) => res.json(getSettings()));

router.patch('/settings', (req, res) => {
  const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  db.transaction(() => {
    for (const key of ['commission', 'per_km']) {
      if (req.body[key] === undefined) continue;
      const v = Number(req.body[key]);
      if (!Number.isFinite(v) || v < 0) {
        const err = new Error(`Geçersiz değer: ${key}`);
        err.status = 400;
        throw err;
      }
      upsert.run(key, v);
    }
  })();
  res.json(getSettings());
});

router.get('/workers', (req, res) => {
  const status = req.query.status;
  const where = status ? 'WHERE wp.verification_status = ?' : '';
  res.json(db.prepare(`
    SELECT u.id, u.full_name, u.phone, u.is_active, u.created_at,
           wp.verification_status, wp.is_online, wp.total_jobs, c.name AS category_name
    FROM worker_profiles wp
    JOIN users u ON u.id = wp.user_id
    LEFT JOIN categories c ON c.id = wp.category_id
    ${where}
    ORDER BY u.created_at DESC`).all(...(status ? [status] : [])));
});

router.get('/workers/:id/documents', (req, res) => {
  res.json(db.prepare('SELECT id, doc_type, file_name, data, created_at FROM worker_documents WHERE user_id = ?').all(req.params.id));
});

router.patch('/workers/:id/verify', (req, res) => {
  const status = req.body.status;
  if (!['approved', 'rejected'].includes(status)) return res.status(400).json({ error: 'Geçersiz durum' });
  const id = Number(req.params.id);
  if (!db.prepare('SELECT user_id FROM worker_profiles WHERE user_id = ?').get(id)) {
    return res.status(404).json({ error: 'Usta bulunamadı' });
  }
  if (status === 'approved') {
    const docs = db.prepare('SELECT DISTINCT doc_type FROM worker_documents WHERE user_id = ?').all(id).length;
    if (docs < 2) return res.status(400).json({ error: 'Kimlik ve sertifika yüklenmeden onaylanamaz' });
  }
  db.prepare(`
    UPDATE worker_profiles
    SET verification_status = ?, is_online = CASE WHEN ? = 'approved' THEN is_online ELSE 0 END
    WHERE user_id = ?`).run(status, status, id);
  res.json({ message: status === 'approved' ? 'Usta onaylandı' : 'Usta reddedildi' });
});

router.get('/users', (req, res) => {
  res.json(db.prepare('SELECT id, phone, full_name, role, is_active, points, created_at FROM users ORDER BY id DESC').all());
});

router.patch('/users/:id/active', (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'Kendi hesabınızı pasife alamazsınız' });
  const info = db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(req.body.is_active ? 1 : 0, id);
  if (info.changes === 0) return res.status(404).json({ error: 'Kullanıcı bulunamadı' });
  res.json({ message: 'Güncellendi' });
});

router.get('/jobs', (req, res) => {
  res.json(db.prepare(`
    SELECT sr.id, sr.status, sr.description, sr.agreed_price, sr.commission, sr.worker_earning,
           sr.distance_km, sr.created_at, c.name AS category_name,
           cu.full_name AS customer_name, wu.full_name AS worker_name
    FROM service_requests sr
    JOIN categories c ON c.id = sr.category_id
    JOIN users cu ON cu.id = sr.customer_id
    LEFT JOIN users wu ON wu.id = sr.worker_id
    ORDER BY sr.created_at DESC LIMIT 200`).all());
});

module.exports = router;
