import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '../contexts/AuthContext';
import api from '../api';
import socket from '../socket';
import { getLocation } from '../utils/location';
import { playEvent, unlockSound, soundReady } from '../utils/sound';
import { readFile } from '../utils/file';
import { useCountdown } from '../utils/countdown';
import MapView from '../components/MapView';
import SoundSettings from '../components/SoundSettings';

const OFFER_SECONDS = 30;
const DEFAULT_CENTER = { lat: 37.0, lng: 35.3213 };
const DOC_LABEL = { kimlik: 'Kimlik (ön ve arka tek dosya)', sertifika: 'Mesleki sertifika' };
const VERIFY = {
  none: { text: 'Belgeler yüklenmedi', color: '#9a9aa3' },
  pending: { text: 'Onay bekleniyor', color: '#f5a524' },
  approved: { text: 'Onaylandı', color: '#06c167' },
  rejected: { text: 'Reddedildi, belgeleri yenileyin', color: '#e5484d' },
};
const JOB_LABEL = { accepted: 'Kabul edildi', in_progress: 'Devam ediyor', completed: 'Tamamlandı', cancelled: 'İptal edildi' };
const TIER_COLOR = { Bronz: '#cd7f32', Gümüş: '#c0c0c0', Altın: '#f5c542', Platin: '#8fd3ff' };

function OfferCard({ job, onAccept }) {
  const left = useCountdown(job.created_at, OFFER_SECONDS);
  const expired = left <= 0;
  return (
    <div className="job-card">
      <div className="row">
        <strong>{job.category_icon} {job.category_name}</strong>
        <span className={`countdown ${left <= 10 ? 'urgent' : ''}`}>{expired ? 'Süre doldu' : `${left} sn`}</span>
      </div>
      <p className="job-desc">{job.description}</p>
      <div className="small muted">
        {job.hours} saat · {job.distance_km != null ? `${job.distance_km} km uzaklıkta` : 'Konum bilinmiyor'}
      </div>
      <div className="job-card" style={{ margin: '10px 0', background: 'var(--card)' }}>
        <div className="row small"><span className="muted">İşçilik</span><span>{job.labor_fee} TL</span></div>
        <div className="row small"><span className="muted">Yol</span><span>{job.travel_fee} TL</span></div>
        <div className="row small"><span className="muted">Müşteri öder</span><strong>{job.total} TL</strong></div>
        <div className="row small" style={{ color: 'var(--accent)' }}><span>Size yatacak</span><strong>{job.earning} TL</strong></div>
      </div>
      {!expired && (
        <button className="btn btn-success btn-block" onClick={() => onAccept(job)}>Kabul Et</button>
      )}
      <div className="progress">
        <div style={{ width: `${(Math.max(0, left) / OFFER_SECONDS) * 100}%` }} />
      </div>
    </div>
  );
}

export default function WorkerHome() {
  const { user, logout } = useAuth();
  const [categories, setCategories] = useState([]);
  const [profile, setProfile] = useState(null);
  const [docs, setDocs] = useState([]);
  const [offers, setOffers] = useState([]);
  const [myJobs, setMyJobs] = useState([]);
  const [wallet, setWallet] = useState(null);
  const [catDraft, setCatDraft] = useState(null);
  const [myPos, setMyPos] = useState(DEFAULT_CENTER);
  const [soundOpen, setSoundOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(soundReady());

  const isOnline = !!profile?.is_online;
  const verifyStatus = profile?.verification_status || 'none';
  const stateRef = useRef({});
  stateRef.current = { isOnline, categoryId: profile?.category_id, userId: user?.id };

  const loadProfile = useCallback(async () => {
    try {
      const { data } = await api.get('/workers/profile');
      setProfile(data);
      setCatDraft((prev) => (prev === null ? data.category_id : prev));
    } catch {}
  }, []);

  const loadDocs = useCallback(async () => {
    try { setDocs((await api.get('/workers/documents')).data); } catch {}
  }, []);

  const loadWallet = useCallback(async () => {
    try { setWallet((await api.get('/workers/wallet')).data); } catch {}
  }, []);

  const loadOffers = useCallback(async () => {
    try { setOffers((await api.get('/jobs/available')).data); } catch {}
  }, []);

  const loadMyJobs = useCallback(async () => {
    try { setMyJobs((await api.get('/jobs/worker')).data); } catch {}
  }, []);

  useEffect(() => {
    api.get('/workers/categories').then((r) => setCategories(r.data)).catch(() => {});
    getLocation().then((loc) => loc && setMyPos(loc));
    loadProfile();
    loadDocs();
    loadWallet();
    loadMyJobs();
    const t = setInterval(loadWallet, 15000);
    return () => clearInterval(t);
  }, [loadProfile, loadDocs, loadWallet, loadMyJobs]);

  // Çevrimiçiyken konumu gönder, talepleri 3 saniyede bir yenile
  useEffect(() => {
    if (!isOnline) {
      setOffers([]);
      return;
    }
    const sendLocation = async () => {
      const loc = await getLocation();
      if (!loc) return;
      setMyPos(loc);
      api.patch('/workers/location', loc).catch(() => {});
    };
    sendLocation();
    loadOffers();
    const locTimer = setInterval(sendLocation, 10000);
    const offerTimer = setInterval(loadOffers, 3000);
    return () => {
      clearInterval(locTimer);
      clearInterval(offerTimer);
    };
  }, [isOnline, loadOffers]);

  useEffect(() => {
    const onNew = (job) => {
      const s = stateRef.current;
      if (s.isOnline && s.categoryId === job.category_id) {
        playEvent('new_job');
        toast.info('Yeni iş talebi!');
        loadOffers();
      }
    };
    const onUpdate = (p) => {
      if (p.worker_id === stateRef.current.userId && p.status === 'cancelled') playEvent('cancelled');
      loadOffers();
      loadMyJobs();
      loadWallet();
    };
    socket.on('new_job', onNew);
    socket.on('job_updated', onUpdate);
    return () => {
      socket.off('new_job', onNew);
      socket.off('job_updated', onUpdate);
    };
  }, [loadOffers, loadMyJobs, loadWallet]);

  const enableSound = () => {
    if (unlockSound()) setSoundOn(true);
  };

  const uploadDoc = (type) => async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return toast.error('Dosya en fazla 5 MB olabilir');
    try {
      const data = await readFile(file);
      await api.post('/workers/documents', { doc_type: type, file_name: file.name, data });
      toast.success('Belge yüklendi');
      loadDocs();
      loadProfile();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Yükleme başarısız');
    }
  };

  const submitVerification = async () => {
    try {
      const { data } = await api.post('/workers/submit-verification');
      toast.success(data.message);
      loadProfile();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Gönderilemedi');
    }
  };

  const saveCategory = async () => {
    if (!catDraft) return toast.error('Bir kategori seçin');
    try {
      await api.patch('/workers/profile', { category_id: catDraft });
      toast.success('Kategori kaydedildi');
      loadProfile();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Hata oluştu');
    }
  };

  const toggleOnline = async () => {
    const next = !isOnline;
    try {
      if (next) {
        const loc = await getLocation();
        if (loc) await api.patch('/workers/location', loc);
      }
      await api.patch('/workers/online-status', { is_online: next });
      toast.success(next ? 'Çevrimiçisiniz' : 'Çevrimdışısınız');
      loadProfile();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Hata oluştu');
    }
  };

  const accept = async (job) => {
    try {
      await api.post(`/jobs/${job.id}/accept`);
      toast.success(`İş kabul edildi! Kazancınız: ${job.earning} TL`);
      loadOffers();
      loadMyJobs();
      loadWallet();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Hata oluştu');
      loadOffers();
    }
  };

  const updateStatus = async (id, status) => {
    try {
      await api.patch(`/jobs/${id}/status`, { status });
      toast.success('Güncellendi');
      loadMyJobs();
      loadWallet();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Hata oluştu');
    }
  };

  const handleLogout = async () => {
    if (isOnline) await api.patch('/workers/online-status', { is_online: false }).catch(() => {});
    logout();
  };

  const hasDoc = (type) => docs.some((d) => d.doc_type === type);
  const canEditDocs = verifyStatus !== 'approved' && verifyStatus !== 'pending';
  const allDocsReady = hasDoc('kimlik') && hasDoc('sertifika');
  const status = VERIFY[verifyStatus];

  const markers = [
    { lat: myPos.lat, lng: myPos.lng, emoji: '🧑', color: '#3b82f6', label: 'Siz' },
    ...offers
      .filter((o) => o.customer_lat != null)
      .map((o) => ({ lat: o.customer_lat, lng: o.customer_lng, emoji: '🏠', color: '#06c167', label: o.category_name })),
  ];

  return (
    <div>
      <header className="app-header">
        <div>
          <div className="brand">Usta Paneli</div>
          <div className="muted small">
            Merhaba, {user?.full_name}{' '}
            {wallet && <span className="status-pill" style={{ background: TIER_COLOR[wallet.tier] }}>{wallet.tier}</span>}
          </div>
        </div>
        <div className="row gap">
          {!soundOn && <button className="btn btn-ghost btn-small" onClick={enableSound}>🔊 Sesi aç</button>}
          <button className="btn btn-ghost btn-small" onClick={() => setSoundOpen((v) => !v)}>Sesler</button>
          <button className="btn btn-ghost btn-small" onClick={handleLogout}>Çıkış</button>
        </div>
      </header>

      <main className="container">
        {soundOpen && (
          <section className="card">
            <div className="card-title">Ses ayarları</div>
            <SoundSettings events={['new_job', 'cancelled']} />
          </section>
        )}

        <section className="card">
          <div className="row" style={{ marginBottom: 10 }}>
            <div className="card-title" style={{ margin: 0 }}>Cüzdan</div>
            <span className="small muted">{wallet ? `${wallet.points} puan` : ''}</span>
          </div>
          <div className="stat-value" style={{ color: 'var(--accent)' }}>{wallet ? `${wallet.balance} TL` : '—'}</div>
          <div className="small muted" style={{ marginBottom: 12 }}>
            Her tamamlanan işte komisyon düşülür, kalan tutar buraya yatar.
          </div>
          {wallet?.entries?.slice(0, 5).map((e) => (
            <div key={e.id} className="row small" style={{ padding: '6px 0', borderTop: '1px solid var(--line)' }}>
              <span>{e.category_name || 'Kazanç'}</span>
              <span style={{ color: 'var(--accent)' }}>+{e.amount} TL</span>
            </div>
          ))}
        </section>

        <section className="card">
          <div className="row">
            <div className="card-title">Hesap durumu</div>
            <span className="status-pill" style={{ background: status.color }}>{status.text}</span>
          </div>

          {Object.keys(DOC_LABEL).map((type) => {
            const d = docs.find((x) => x.doc_type === type);
            return (
              <div key={type} className="doc-row">
                <div>
                  <div>{DOC_LABEL[type]}</div>
                  <div className="small muted">{d ? d.file_name : 'Yüklenmedi'}</div>
                </div>
                {canEditDocs && (
                  <label className="btn btn-ghost btn-small">
                    {d ? 'Değiştir' : 'Yükle'}
                    <input type="file" accept="image/*,application/pdf" hidden onChange={uploadDoc(type)} />
                  </label>
                )}
              </div>
            );
          })}

          {canEditDocs && (
            <>
              <button className="btn btn-primary btn-block" style={{ marginTop: 6 }} disabled={!allDocsReady} onClick={submitVerification}>
                Onaya Gönder
              </button>
              {!allDocsReady && <div className="hint">Onaya göndermek için kimlik ve sertifika yükleyin.</div>}
            </>
          )}
          {verifyStatus === 'pending' && <div className="pulse">Belgeleriniz inceleniyor.</div>}
        </section>

        <section className="card">
          <div className="card-title">Hizmet kategorisi</div>
          <div className="grid-cats">
            {categories.map((c) => (
              <button key={c.id} type="button" className={`cat-btn ${catDraft === c.id ? 'active' : ''}`} onClick={() => setCatDraft(c.id)}>
                <div className="cat-icon">{c.icon}</div>
                <div>{c.name}</div>
              </button>
            ))}
          </div>
          <button className="btn btn-ghost btn-block" onClick={saveCategory}>Kategoriyi Kaydet</button>
        </section>

        <section className="card online-wrap">
          <div className="card-title">Çalışma durumu</div>
          <button className={`online-toggle ${isOnline ? 'on' : 'off'}`} onClick={toggleOnline} disabled={verifyStatus !== 'approved'}>
            {isOnline ? 'ÇEVRİMİÇİ' : 'ÇEVRİMDIŞI'}
          </button>
          {verifyStatus !== 'approved' && <div className="hint">Çevrimiçi olmak için belgeleriniz onaylanmalı.</div>}
        </section>

        {isOnline && (
          <section className="card">
            <div className="card-title">Harita</div>
            <MapView center={myPos} markers={markers} height={260} />
          </section>
        )}

        {isOnline && (
          <section className="card">
            <div className="card-title">Gelen talepler</div>
            {offers.length === 0 ? (
              <p className="empty">Şu an talep yok. Yeni talep gelince ses çalar.</p>
            ) : (
              offers.map((job) => <OfferCard key={job.id} job={job} onAccept={accept} />)
            )}
          </section>
        )}

        <section className="card">
          <div className="card-title">İşlerim</div>
          {myJobs.length === 0 ? (
            <p className="empty">Henüz iş yok</p>
          ) : (
            myJobs.map((job) => (
              <div key={job.id} className="job-card">
                <div className="row">
                  <strong>{job.category_icon} {job.category_name}</strong>
                  <span className="small muted">{JOB_LABEL[job.status] || job.status}</span>
                </div>
                <p className="job-desc">{job.description}</p>
                <div className="small muted">Müşteri: {job.customer_name} · Tel: {job.customer_phone}</div>
                {job.agreed_price != null && (
                  <div className="small" style={{ marginTop: 6 }}>
                    Toplam {job.agreed_price} TL · Kazanç <span style={{ color: 'var(--accent)' }}>{job.worker_earning} TL</span>
                  </div>
                )}
                <div className="row gap wrap">
                  {job.status === 'accepted' && (
                    <button className="btn btn-primary btn-small" onClick={() => updateStatus(job.id, 'in_progress')}>İşe Başla</button>
                  )}
                  {job.status === 'in_progress' && (
                    <button className="btn btn-success btn-small" onClick={() => updateStatus(job.id, 'completed')}>İşi Tamamla</button>
                  )}
                </div>
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
