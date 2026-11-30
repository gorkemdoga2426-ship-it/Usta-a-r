const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const { tierFor } = require('../lib/tier');

const router = express.Router();

// 05551234567 / 5551234567 / 0555 123 45 67 -> 05551234567
function normalizePhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('5')) digits = '0' + digits;
  return /^05\d{9}$/.test(digits) ? digits : null;
}

const sign = (user) =>
  jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });

const publicUser = (u) => ({
  id: u.id,
  phone: u.phone,
  full_name: u.full_name,
  role: u.role,
  points: u.points,
  tier: tierFor(u.points),
});

router.post('/register', (req, res) => {
  const phone = normalizePhone(req.body.phone);
  const password = String(req.body.password || '');
  const fullName = String(req.body.full_name || '').trim();
  const role = req.body.role === 'worker' ? 'worker' : 'customer';

  if (!phone) return res.status(400).json({ error: 'Geçerli bir telefon numarası girin' });
  if (!fullName) return res.status(400).json({ error: 'Ad soyad gerekli' });
  if (password.length < 6) return res.status(400).json({ error: 'Şifre en az 6 karakter olmalı' });
  if (db.prepare('SELECT 1 FROM users WHERE phone = ?').get(phone)) {
    return res.status(400).json({ error: 'Bu telefon numarası zaten kayıtlı' });
  }

  const hash = bcrypt.hashSync(password, 10);
  const user = db.transaction(() => {
    const info = db
      .prepare('INSERT INTO users (phone, password_hash, full_name, role) VALUES (?, ?, ?, ?)')
      .run(phone, hash, fullName, role);
    if (role === 'worker') {
      db.prepare('INSERT INTO worker_profiles (user_id) VALUES (?)').run(info.lastInsertRowid);
    }
    return db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  })();

  res.json({ token: sign(user), user: publicUser(user) });
});

router.post('/login', (req, res) => {
  const phone = normalizePhone(req.body.phone);
  const user = phone ? db.prepare('SELECT * FROM users WHERE phone = ?').get(phone) : undefined;
  const passwordOk = user && bcrypt.compareSync(String(req.body.password || ''), user.password_hash);
  if (!passwordOk) return res.status(401).json({ error: 'Telefon veya şifre hatalı' });
  if (!user.is_active) return res.status(403).json({ error: 'Hesabınız pasife alınmış' });
  res.json({ token: sign(user), user: publicUser(user) });
});

router.get('/profile', authenticate, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(401).json({ error: 'Kullanıcı bulunamadı' });
  res.json(publicUser(user));
});

module.exports = router;
