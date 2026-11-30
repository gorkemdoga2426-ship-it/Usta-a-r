const express = require('express');
const db = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { tierFor } = require('../lib/tier');

const router = express.Router();
const DOC_TYPES = ['kimlik', 'sertifika'];
const MAX_DATA_LENGTH = 7 * 1024 * 1024;
const FILE_PATTERN = /^data:(image\/(png|jpe?g|webp)|application\/pdf);base64,/;

router.get('/categories', (req, res) => {
  res.json(db.prepare('SELECT * FROM categories ORDER BY id').all());
});

router.get('/profile', authenticate, requireRole('worker'), (req, res) => {
  const p = db.prepare(`
    SELECT wp.user_id, wp.category_id, wp.verification_status, wp.is_online,
           wp.rating, wp.total_jobs, u.full_name, u.phone, u.points
    FROM worker_profiles wp JOIN users u ON u.id = wp.user_id
    WHERE wp.user_id = ?`).get(req.user.id);
  if (!p) return res.status(404).json({ error: 'Usta profili bulunamadı' });
  res.json({ ...p, is_online: !!p.is_online, tier: tierFor(p.points) });
});

router.get('/wallet', authenticate, requireRole('worker'), (req, res) => {
  const balance = db.prepare('SELECT COALESCE(SUM(amount), 0) AS s FROM ledger WHERE user_id = ?').get(req.user.id).s;
  const entries = db.prepare(`
    SELECT l.id, l.amount, l.type, l.created_at, c.name AS category_name
    FROM ledger l
    LEFT JOIN service_requests sr ON sr.id = l.job_id
    LEFT JOIN categories c ON c.id = sr.category_id
    WHERE l.user_id = ? ORDER BY l.id DESC LIMIT 20`).all(req.user.id);
  const u = db.prepare('SELECT points FROM users WHERE id = ?').get(req.user.id);
  res.json({ balance, entries, points: u.points, tier: tierFor(u.points) });
});

router.patch('/profile', authenticate, requireRole('worker'), (req, res) => {
  const categoryId = Number(req.body.category_id);
  if (!db.prepare('SELECT 1 FROM categories WHERE id = ?').get(categoryId)) {
    return res.status(400).json({ error: 'Geçersiz kategori' });
  }
  db.prepare('UPDATE worker_profiles SET category_id = ? WHERE user_id = ?').run(categoryId, req.user.id);
  res.json({ message: 'Kategori kaydedildi' });
});

router.get('/documents', authenticate, requireRole('worker'), (req, res) => {
  res.json(db.prepare('SELECT id, doc_type, file_name, created_at FROM worker_documents WHERE user_id = ?').all(req.user.id));
});

router.post('/documents', authenticate, requireRole('worker'), (req, res) => {
  const { doc_type, file_name, data } = req.body;
  if (!DOC_TYPES.includes(doc_type)) return res.status(400).json({ error: 'Geçersiz belge türü' });
  if (typeof data !== 'string' || !FILE_PATTERN.test(data)) {
    return res.status(400).json({ error: 'Yalnızca JPG, PNG, WEBP veya PDF yükleyebilirsiniz' });
  }
  if (data.length > MAX_DATA_LENGTH) return res.status(400).json({ error: 'Dosya çok büyük (en fazla 5 MB)' });

  db.transaction(() => {
    db.prepare('DELETE FROM worker_documents WHERE user_id = ? AND doc_type = ?').run(req.user.id, doc_type);
    db.prepare('INSERT INTO worker_documents (user_id, doc_type, file_name, data) VALUES (?, ?, ?, ?)')
      .run(req.user.id, doc_type, String(file_name || '').slice(0, 200), data);
    db.prepare("UPDATE worker_profiles SET verification_status = 'none', is_online = 0 WHERE user_id = ?").run(req.user.id);
  })();
  res.json({ message: 'Belge yüklendi' });
});

router.post('/submit-verification', authenticate, requireRole('worker'), (req, res) => {
  const have = db.prepare('SELECT doc_type FROM worker_documents WHERE user_id = ?').all(req.user.id).map((r) => r.doc_type);
  const missing = DOC_TYPES.filter((t) => !have.includes(t));
  if (missing.length) {
    const names = missing.map((t) => (t === 'kimlik' ? 'Kimlik' : 'Sertifika'));
    return res.status(400).json({ error: `Eksik belge: ${names.join(', ')}` });
  }
  db.prepare("UPDATE worker_profiles SET verification_status = 'pending' WHERE user_id = ?").run(req.user.id);
  res.json({ message: 'Belgeleriniz onaya gönderildi' });
});

router.patch('/online-status', authenticate, requireRole('worker'), (req, res) => {
  const online = !!req.body.is_online;
  const p = db.prepare('SELECT category_id, verification_status FROM worker_profiles WHERE user_id = ?').get(req.user.id);
  if (online) {
    if (p.verification_status !== 'approved') {
      return res.status(403).json({ error: 'Çevrimiçi olmak için belgeleriniz onaylanmalı' });
    }
    if (!p.category_id) return res.status(400).json({ error: 'Önce bir hizmet kategorisi seçip kaydedin' });
  }
  db.prepare('UPDATE worker_profiles SET is_online = ? WHERE user_id = ?').run(online ? 1 : 0, req.user.id);
  res.json({ message: 'Durum güncellendi', is_online: online });
});

router.patch('/location', authenticate, requireRole('worker'), (req, res) => {
  const lat = Number(req.body.lat);
  const lng = Number(req.body.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return res.status(400).json({ error: 'Geçersiz konum' });
  db.prepare('UPDATE worker_profiles SET current_lat = ?, current_lng = ? WHERE user_id = ?').run(lat, lng, req.user.id);
  res.json({ message: 'Konum güncellendi' });
});

module.exports = router;
