const jwt = require('jsonwebtoken');
const db = require('../db');

function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Giriş yapmanız gerekiyor' });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Oturum geçersiz, tekrar giriş yapın' });
  }

  // Pasife alınan hesap, eski token ile de işlem yapamaz
  const u = db.prepare('SELECT is_active FROM users WHERE id = ?').get(payload.id);
  if (!u || !u.is_active) return res.status(403).json({ error: 'Hesabınız pasif durumda' });

  req.user = payload;
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) return res.status(403).json({ error: 'Yetki yok' });
    next();
  };
}

module.exports = { authenticate, requireRole };
