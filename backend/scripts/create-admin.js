const bcrypt = require('bcryptjs');
const db = require('../db');

const [phone, fullName, password] = process.argv.slice(2);
if (!phone || !fullName || !password || password.length < 6) {
  console.log('Kullanım: node scripts/create-admin.js 05550000000 "Ad Soyad" sifre123');
  process.exit(1);
}
if (db.prepare('SELECT 1 FROM users WHERE phone = ?').get(phone)) {
  console.log('Bu telefon zaten kayıtlı.');
  process.exit(1);
}
db.prepare('INSERT INTO users (phone, password_hash, full_name, role) VALUES (?, ?, ?, ?)')
  .run(phone, bcrypt.hashSync(password, 10), fullName, 'admin');
console.log('Admin hesabı oluşturuldu:', phone);
process.exit(0);
