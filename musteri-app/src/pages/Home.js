import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '../contexts/AuthContext';
import api from '../api';
import socket from '../socket';
import { getLocation } from '../utils/location';
import { playEvent, unlockSound, soundReady } from '../utils/sound';
import MapView from '../components/MapView';
import SoundSettings from '../components/SoundSettings';

const DEFAULT_CENTER = { lat: 37.0, lng: 35.3213 };
const HOURS = [1, 2, 3, 4, 6, 8];
const ACTIVE = ['pending', 'accepted', 'in_progress'];
const STEPS = [
  ['pending', 'Usta aranıyor'],
  ['accepted', 'Usta yolda'],
  ['in_progress', 'İş devam ediyor'],
  ['completed', 'Tamamlandı'],
];
const LABEL = {
  pending: 'Aranıyor',
  accepted: 'Kabul edildi',
  in_progress: 'Devam ediyor',
  completed: 'Tamamlandı',
  cancelled: 'İptal edildi',
};
const TIER_COLOR = { Bronz: '#cd7f32', Gümüş: '#c0c0c0', Altın: '#f5c542', Platin: '#8fd3ff' };

export default function CustomerHome() {
  const { user, logout } = useAuth();
  const [center, setCenter] = useState(DEFAULT_CENTER);
  const [pickup, setPickup] = useState(DEFAULT_CENTER);
  const [categories, setCategories] = useState([]);
  const [categoryId, setCategoryId] = useState(null);
  const [hours, setHours] = useState(1);
  const [description, setDescription] = useState('');
  const [quote, setQuote] = useState(null);
  const [nearby, setNearby] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [sending, setSending] = useState(false);
  const [soundOpen, setSoundOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(soundReady());

  const loadJobs = useCallback(async () => {
    try {
      const { data } = await api.get('/jobs/customer');
      setJobs(data);
    } catch {
      // bir sonraki yenilemede tekrar denenir
    }
  }, []);

  useEffect(() => {
    getLocation().then((loc) => {
      if (loc) {
        setCenter(loc);
        setPickup(loc);
      }
    });
    api.get('/workers/categories').then((r) => setCategories(r.data)).catch(() => toast.error('Kategoriler yüklenemedi'));
  }, []);

  useEffect(() => {
    loadJobs();
    const t = setInterval(loadJobs, 5000);
    const onUpdate = (p) => {
      if (!user || p.customer_id !== user.id) return;
      const sound = { accepted: 'accepted', in_progress: 'status', completed: 'status', cancelled: 'cancelled' }[p.status];
      if (sound) playEvent(sound);
      loadJobs();
    };
    socket.on('job_updated', onUpdate);
    return () => {
      clearInterval(t);
      socket.off('job_updated', onUpdate);
    };
  }, [loadJobs, user]);

  const active = jobs.find((j) => ACTIVE.includes(j.status));
  const history = jobs.filter((j) => !ACTIVE.includes(j.status));
  const toRate = jobs.find((j) => j.status === 'completed' && !j.customer_rating);
  const stepIndex = active ? STEPS.findIndex(([k]) => k === active.status) : -1;

  useEffect(() => {
    const cid = categoryId || categories[0]?.id;
    if (!cid) return;
    api.get('/jobs/nearby', { params: { category_id: cid } }).then((r) => setNearby(r.data)).catch(() => {});
  }, [categoryId, categories]);

  useEffect(() => {
    if (!categoryId) {
      setQuote(null);
      return;
    }
    api.get('/jobs/quote', { params: { category_id: categoryId, hours, lat: pickup.lat, lng: pickup.lng } })
      .then((r) => setQuote(r.data))
      .catch(() => setQuote(null));
  }, [categoryId, hours, pickup.lat, pickup.lng]);

  const enableSound = () => {
    if (unlockSound()) setSoundOn(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!categoryId) return toast.error('Bir hizmet seçin');
    setSending(true);
    try {
      await api.post('/jobs', {
        category_id: categoryId,
        description,
        hours,
        customer_lat: pickup.lat,
        customer_lng: pickup.lng,
      });
      toast.success('Usta aranıyor...');
      setDescription('');
      setCategoryId(null);
      loadJobs();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Hata oluştu');
    } finally {
      setSending(false);
    }
  };

  const cancel = async (id) => {
    if (!window.confirm('Talebi iptal etmek istiyor musunuz?')) return;
    try {
      await api.patch(`/jobs/${id}/status`, { status: 'cancelled' });
      toast.info('Talep iptal edildi');
      loadJobs();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Hata oluştu');
    }
  };

  const rate = async (id, rating) => {
    try {
      await api.post(`/jobs/${id}/rate`, { rating });
      toast.success('Puanınız kaydedildi');
      loadJobs();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Hata oluştu');
    }
  };

  const recenter = async () => {
    const loc = await getLocation();
    if (loc) {
      setCenter(loc);
      setPickup(loc);
    } else {
      toast.error('Konum alınamadı, haritadan seçebilirsiniz');
    }
  };

  const pinMarker = { lat: pickup.lat, lng: pickup.lng, emoji: '📍', color: '#06c167', label: 'Adresiniz' };
  const markers = active
    ? [pinMarker, ...(active.worker_lat != null
        ? [{ lat: active.worker_lat, lng: active.worker_lng, emoji: '🛠', color: '#3b82f6', label: active.worker_name || 'Usta' }]
        : [])]
    : [pinMarker, ...nearby.map((w) => ({ lat: w.lat, lng: w.lng, emoji: '🔧', color: '#5a5a63', label: 'Müsait usta' }))];

  return (
    <div>
      <header className="app-header">
        <div>
          <div className="brand">Usta Çağır</div>
          <div className="muted small">
            Merhaba, {user?.full_name}{' '}
            {user?.tier && <span className="status-pill" style={{ background: TIER_COLOR[user.tier] }}>{user.tier}</span>}
          </div>
        </div>
        <div className="row gap">
          {!soundOn && <button className="btn btn-ghost btn-small" onClick={enableSound}>🔊 Sesi aç</button>}
          <button className="btn btn-ghost btn-small" onClick={() => setSoundOpen((v) => !v)}>Sesler</button>
          <button className="btn btn-ghost btn-small" onClick={logout}>Çıkış</button>
        </div>
      </header>

      <main className="container">
        {soundOpen && (
          <section className="card">
            <div className="card-title">Ses ayarları</div>
            <SoundSettings events={['accepted', 'status', 'cancelled']} />
          </section>
        )}

        {toRate && !active && (
          <section className="card">
            <div className="card-title">İşinizi puanlayın</div>
            <p className="muted small">{toRate.category_name} · {toRate.worker_name || 'Usta'}</p>
            <div className="row gap" style={{ justifyContent: 'center', marginTop: 10 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} className="btn btn-ghost" style={{ fontSize: 24 }} onClick={() => rate(toRate.id, n)}>★</button>
              ))}
            </div>
          </section>
        )}

        {active ? (
          <section className="card">
            <div className="row">
              <div className="card-title">{active.category_icon} {active.category_name}</div>
              <span className="status-pill" style={{ background: '#06c167' }}>{LABEL[active.status]}</span>
            </div>

            <MapView center={{ lat: active.customer_lat ?? center.lat, lng: active.customer_lng ?? center.lng }} markers={markers} height={240} />

            <div className="steps" style={{ marginTop: 16 }}>
              {STEPS.map(([key, label], i) => (
                <div key={key} className={`step ${i <= stepIndex ? 'done' : ''} ${i === stepIndex ? 'current' : ''}`}>
                  <span className="dot" />
                  {label}
                </div>
              ))}
            </div>

            {active.worker_name && (
              <div className="driver">
                <div>
                  <div className="small muted">Usta</div>
                  <strong>{active.worker_name}</strong>
                </div>
                <a className="btn btn-primary btn-small" href={`tel:${active.worker_phone}`}>Ara</a>
              </div>
            )}

            {active.agreed_price != null && (
              <div className="job-card" style={{ marginBottom: 0 }}>
                <div className="row small"><span className="muted">İşçilik</span><span>{active.labor_fee} TL</span></div>
                <div className="row small"><span className="muted">Yol ({active.distance_km ?? 0} km)</span><span>{active.travel_fee} TL</span></div>
                <div className="row" style={{ marginTop: 6 }}><strong>Toplam</strong><strong className="price" style={{ margin: 0 }}>{active.agreed_price} TL</strong></div>
              </div>
            )}

            <p className="muted small" style={{ marginTop: 10 }}>{active.description}</p>
            {active.status === 'pending' && <div className="pulse">Yakındaki ustalara bildirim gönderildi</div>}
            {['pending', 'accepted'].includes(active.status) && (
              <button className="btn btn-danger btn-block" style={{ marginTop: 12 }} onClick={() => cancel(active.id)}>İptal Et</button>
            )}
          </section>
        ) : (
          <section className="card">
            <div className="card-title">Hizmet talep et</div>

            <div className="row" style={{ marginBottom: 8 }}>
              <span className="small muted">Haritaya tıklayarak adresinizi işaretleyin</span>
              <button type="button" className="btn btn-ghost btn-small" onClick={recenter}>Konumum</button>
            </div>
            <MapView center={center} markers={markers} onPick={setPickup} height={240} />

            <form onSubmit={submit} style={{ marginTop: 16 }}>
              <div className="grid-cats">
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`cat-btn ${categoryId === c.id ? 'active' : ''}`}
                    onClick={() => setCategoryId(c.id)}
                  >
                    <div className="cat-icon">{c.icon}</div>
                    <div>{c.name}</div>
                  </button>
                ))}
              </div>

              <div className="field">
                <label className="label">Kaç saat sürer?</label>
                <div className="row gap wrap">
                  {HOURS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      className={`tab ${hours === h ? 'active' : ''}`}
                      onClick={() => setHours(h)}
                    >
                      {h} saat
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label className="label">Sorun nedir?</label>
                <textarea className="input" rows="3" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Kısaca anlatın" required />
              </div>

              {quote && categoryId && (
                <div className="job-card">
                  <div className="row small"><span className="muted">İşçilik ({hours} saat)</span><span>{quote.labor_fee} TL</span></div>
                  <div className="row small">
                    <span className="muted">Yol {quote.distance_km != null ? `(${quote.distance_km} km)` : ''}</span>
                    <span>{quote.distance_km != null ? `${quote.travel_fee} TL` : 'Usta yok'}</span>
                  </div>
                  <div className="row" style={{ marginTop: 6 }}>
                    <strong>Tahmini toplam</strong>
                    <strong className="price" style={{ margin: 0 }}>{quote.total} TL</strong>
                  </div>
                  <div className="small muted" style={{ marginTop: 6 }}>
                    {quote.available_workers} müsait usta yakında
                  </div>
                </div>
              )}

              <button className="btn btn-primary btn-block" type="submit" disabled={sending || !categoryId} style={{ marginTop: 12 }}>
                {sending ? 'Aranıyor...' : 'Usta Çağır'}
              </button>
            </form>
          </section>
        )}

        <section className="card">
          <div className="card-title">Geçmiş işler</div>
          {history.length === 0 ? (
            <p className="empty">Henüz geçmiş iş yok</p>
          ) : (
            history.map((j) => (
              <div key={j.id} className="job-card">
                <div className="row">
                  <strong>{j.category_icon} {j.category_name}</strong>
                  <span className="small muted">{LABEL[j.status] || j.status}</span>
                </div>
                <p className="job-desc">{j.description}</p>
                {j.agreed_price != null && <div className="price">{j.agreed_price} TL</div>}
                {j.customer_rating && <div className="small muted">Verdiğiniz puan: {'★'.repeat(j.customer_rating)}</div>}
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
