const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
require('dotenv').config();

if (!process.env.JWT_SECRET) {
  console.error('HATA: JWT_SECRET tanımlı değil. backend/.env dosyasına ekleyin.');
  process.exit(1);
}

require('./db');
const authRoutes = require('./routes/auth');
const jobRoutes = require('./routes/jobs');
const workerRoutes = require('./routes/workers');
const adminRoutes = require('./routes/admin');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
app.set('io', io);

app.use(cors());
app.use(express.json({ limit: '10mb' }));

io.on('connection', (socket) => {
  console.log('Socket bağlandı:', socket.id);
  socket.on('disconnect', () => console.log('Socket koptu:', socket.id));
});

app.use('/api/auth', authRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/workers', workerRoutes);
app.use('/api/admin', adminRoutes);
app.get('/api/health', (req, res) => res.json({ status: 'OK' }));

app.use((req, res) => res.status(404).json({ error: 'Bulunamadı' }));

app.use((err, req, res, next) => {
  console.error(err);
  const status = err.type === 'entity.too.large' ? 413 : err.status || 500;
  const msg = status === 413 ? 'Dosya çok büyük' : err.status ? err.message : 'Sunucu hatası';
  res.status(status).json({ error: msg });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Backend çalışıyor: http://localhost:${PORT}`));
