const { Pool } = require('pg');
require('dotenv').config();

// Sadece PostgreSQL bağlantısı oluşturur
const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

// Veritabanı tablolarını otomatik oluşturur
async function initializeDatabase() {
  const client = await pool.connect();
  try {
    // Kullanıcılar tablosu
    await client.query(`CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      phone VARCHAR(20) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      full_name VARCHAR(255),
      role VARCHAR(20) NOT NULL CHECK (role IN ('customer','worker','admin')),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    // Kategoriler tablosu
    await client.query(`CREATE TABLE IF NOT EXISTS categories (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      icon_url VARCHAR(50),
      base_hourly_rate DECIMAL(10,2)
    )`);

    // Usta profilleri tablosu
    await client.query(`CREATE TABLE IF NOT EXISTS worker_profiles (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      category_id INTEGER REFERENCES categories(id),
      bio TEXT,
      rating DECIMAL(3,2) DEFAULT 5.0,
      total_jobs INTEGER DEFAULT 0,
      is_verified BOOLEAN DEFAULT TRUE,
      is_online BOOLEAN DEFAULT FALSE,
      current_lat DECIMAL(10,8),
      current_lng DECIMAL(11,8)
    )`);

    // İş talepleri tablosu
    await client.query(`CREATE TABLE IF NOT EXISTS service_requests (
      id SERIAL PRIMARY KEY,
      customer_id INTEGER REFERENCES users(id),
      worker_id INTEGER REFERENCES users(id),
      category_id INTEGER REFERENCES categories(id),
      description TEXT,
      status VARCHAR(20) DEFAULT 'pending',
      agreed_price DECIMAL(10,2),
      customer_lat DECIMAL(10,8),
      customer_lng DECIMAL(11,8),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      completed_at TIMESTAMP
    )`);

    // Varsayılan kategorileri ekle (eğer boşsa)
    const catCheck = await client.query('SELECT COUNT(*) FROM categories');
    if (parseInt(catCheck.rows[0].count) === 0) {
      await client.query(`INSERT INTO categories (name, icon_url, base_hourly_rate) VALUES
        ('Tesisatçı','🚰',300),('Elektrikçi','⚡',350),('Çilingir','🔑',400),
        ('Boyacı','🎨',250),('Temizlikçi','🧹',200)`);
    }

    console.log('✅ Veritabanı tabloları hazır!');
  } catch (e) { 
    console.error('❌ DB hatası:', e.message); 
  } finally { 
    client.release(); 
  }
}

module.exports = { pool, initializeDatabase };