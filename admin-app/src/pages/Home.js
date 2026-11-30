import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '../contexts/AuthContext';
import api from '../api';

const TABS = [
  ['pending', 'Onay bekleyen ustalar'],
  ['workers', 'Tüm ustalar'],
  ['users', 'Kullanıcılar'],
  ['jobs', 'İşler'],
  ['finance', 'Finans'],
  ['settings', 'Ayarlar'],
];
const VERIFY_LABEL = { none: 'Belge yok', pending: 'Bekliyor', approved: 'Onaylı', rejected: 'Reddedildi' };
const VERIFY_COLOR = { none: '#9a9aa3', pending: '#f5a524', approved: '#06c167', rejected: '#e5484d' };
const DOC_NAME = { kimlik: 'Kimlik', sertifika: 'Sertifika' };
const JOB_LABEL = { pending: 'Bekliyor', accepted: 'Kabul edildi', in_progress: 'Devam ediyor', completed: 'Tamamlandı', cancelled: 'İptal' };

export default function AdminHome() {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState('pending');
  const [stats, setStats] = useState(null);
  const [rows, setRows] = useState([]);
  const [finance, setFinance] = useState(null);
  const [settings, setSettings] = useState({ commission: '', per_km: '' });
  const [selected, setSelected] = useState(null);
  const [docs, setDocs] = useState([]);

  const loadStats = useCallback(() => {
    api.get('/admin/stats').then((r) => setStats(r.data)).catch(() => {});
    api.get('/admin/finance').then((r) => setFinance(r.data)).catch(() => {});
  }, []);

  const loadRows = useCallback(async () => {
    const endpoints = {
      pending: () => api.get('/admin/workers', { params: { status: 'pending' } }),
      workers: () => api.get('/admin/workers'),
      users: () => api.get('/admin/users'),
      jobs: () => api.get('/admin/jobs'),
    };
    if (!endpoints[tab]) return;
    try {
      const { data } = await endpoints[tab]();
      setRows(data);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Liste yüklenemedi');
    }
  }, [tab]);

  useEffect(() => {
    loadStats();
    api.get('/admin/settings').then((r) => setSettings({ commission: r.data.commission, per_km: r.data.per_km })).catch(() => {});
  }, [loadStats]);

  useEffect(() => {
    loadRows();
    const t = setInterval(() => { loadStats(); loadRows(); }, 10000);
    return () => clearInterval(t);
  }, [loadStats, loadRows]);

  const openWorker = async (w) => {
    setSelected(w);
    setDocs([]);
    try {
      setDocs((await api.get(`/admin/workers/${w.id}/documents`)).data);
    } catch {
      toast.error('Belgeler yüklenemedi');
    }
  };

  const verify = async (status) => {
    try {
      const { data } = await api.patch(`/admin/workers/${selected.id}/verify`, { status });
      toast.success(data.message);
      setSelected(null);
      loadRows();
      loadStats();
    } catch (err) {
      toast.error(err.response?.data?.error || 'İşlem başarısız');
    }
  };

  const toggleActive = async (u) => {
    try {
      await api.patch(`/admin/users/${u.id}/active`, { is_active: !u.is_active });
      loadRows();
    } catch (err) {
      toast.error(err.response?.data?.error || 'İşlem başarısız');
    }
  };

  const saveSettings = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.patch('/admin/settings', {
        commission: Number(settings.commission),
        per_km: Number(settings.per_km),
      });
      setSettings({ commission: data.commission, per_km: data.per_km });
      toast.success('Ayarlar kaydedildi');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Kaydedilemedi');
    }
  };

  const statCards = stats && [
    ['Müşteri', stats.customers],
    ['Usta', stats.workers],
    ['Onay bekleyen', stats.pendingWorkers],
    ['Açık talep', stats.openJobs],
    ['Devam eden iş', stats.activeJobs],
    ['Tamamlanan', stats.completedJobs],
  ];

  return (
    <div>
      <header className="app-header">
        <div>
          <div className="brand">Yönetim Paneli</div>
          <div className="muted small">{user?.full_name}</div>
        </div>
        <button className="btn btn-ghost btn-small" onClick={logout}>Çıkış</button>
      </header>

      <main className="container" style={{ maxWidth: 1000 }}>
        {statCards && (
          <div className="stats">
            {statCards.map(([label, value]) => (
              <div key={label} className="stat">
                <div className="small muted">{label}</div>
                <div className="stat-value">{value}</div>
              </div>
            ))}
          </div>
        )}

        <section className="card">
          <div className="tabs" style={{ marginBottom: 16 }}>
            {TABS.map(([key, label]) => (
              <button key={key} className={`tab ${tab === key ? 'active' : ''}`} onClick={() => setTab(key)}>{label}</button>
            ))}
          </div>

          {(tab === 'pending' || tab === 'workers') && (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Ad</th><th>Telefon</th><th>Kategori</th><th>Durum</th><th>İş</th><th></th></tr></thead>
                <tbody>
                  {rows.length === 0 && <tr><td colSpan="6" className="empty">Kayıt yok</td></tr>}
                  {rows.map((w) => (
                    <tr key={w.id}>
                      <td>{w.full_name}</td>
                      <td>{w.phone}</td>
                      <td>{w.category_name || '-'}</td>
                      <td><span className="status-pill" style={{ background: VERIFY_COLOR[w.verification_status] }}>{VERIFY_LABEL[w.verification_status]}</span></td>
                      <td>{w.total_jobs}</td>
                      <td><button className="btn btn-ghost btn-small" onClick={() => openWorker(w)}>İncele</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'users' && (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Ad</th><th>Telefon</th><th>Rol</th><th>Puan</th><th>Durum</th><th></th></tr></thead>
                <tbody>
                  {rows.map((u) => (
                    <tr key={u.id}>
                      <td>{u.full_name}</td>
                      <td>{u.phone}</td>
                      <td>{u.role}</td>
                      <td>{u.points}</td>
                      <td>{u.is_active ? 'Aktif' : 'Pasif'}</td>
                      <td>
                        {u.role !== 'admin' && (
                          <button className={`btn btn-small ${u.is_active ? 'btn-danger' : 'btn-success'}`} onClick={() => toggleActive(u)}>
                            {u.is_active ? 'Pasife al' : 'Aktifleştir'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'jobs' && (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>#</th><th>Kategori</th><th>Müşteri</th><th>Usta</th><th>Fiyat</th><th>Komisyon</th><th>Usta kazancı</th><th>Durum</th></tr></thead>
                <tbody>
                  {rows.map((j) => (
                    <tr key={j.id}>
                      <td>{j.id}</td>
                      <td>{j.category_name}</td>
                      <td>{j.customer_name}</td>
                      <td>{j.worker_name || '-'}</td>
                      <td>{j.agreed_price != null ? `${j.agreed_price} TL` : '-'}</td>
                      <td>{j.commission != null ? `${j.commission} TL` : '-'}</td>
                      <td>{j.worker_earning != null ? `${j.worker_earning} TL` : '-'}</td>
                      <td>{JOB_LABEL[j.status] || j.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'finance' && finance && (
            <div className="stats">
              <div className="stat"><div className="small muted">Tamamlanan iş</div><div className="stat-value">{finance.jobs}</div></div>
              <div className="stat"><div className="small muted">Toplam ciro</div><div className="stat-value">{finance.gross} TL</div></div>
              <div className="stat"><div className="small muted">Platform komisyonu</div><div className="stat-value" style={{ color: 'var(--accent)' }}>{finance.commission} TL</div></div>
              <div className="stat"><div className="small muted">Ustalara ödenen</div><div className="stat-value">{finance.worker_earnings} TL</div></div>
            </div>
          )}

          {tab === 'settings' && (
            <form onSubmit={saveSettings} style={{ maxWidth: 420 }}>
              <div className="field">
                <label className="label">Komisyon (her iş için, TL)</label>
                <input className="input" type="number" min="0" value={settings.commission}
                  onChange={(e) => setSettings({ ...settings, commission: e.target.value })} required />
              </div>
              <div className="field">
                <label className="label">Yol ücreti (km başına, TL)</label>
                <input className="input" type="number" min="0" value={settings.per_km}
                  onChange={(e) => setSettings({ ...settings, per_km: e.target.value })} required />
              </div>
              <p className="small muted" style={{ marginBottom: 14 }}>
                Hizmet saatlik ücretleri kategori bazında veritabanında tanımlıdır. Değişiklik yeni taleplerden itibaren geçerli olur.
              </p>
              <button className="btn btn-primary" type="submit">Kaydet</button>
            </form>
          )}
        </section>
      </main>

      {selected && (
        <div className="modal-bg" onClick={() => setSelected(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="row">
              <div className="card-title">{selected.full_name}</div>
              <button className="btn btn-ghost btn-small" onClick={() => setSelected(null)}>Kapat</button>
            </div>
            <p className="muted small" style={{ marginBottom: 14 }}>{selected.phone} · {selected.category_name || 'Kategori seçilmemiş'}</p>

            {['kimlik', 'sertifika'].map((type) => {
              const d = docs.find((x) => x.doc_type === type);
              return (
                <div key={type} className="doc-row" style={{ display: 'block' }}>
                  <div className="row">
                    <strong>{DOC_NAME[type]}</strong>
                    {d && <a className="btn btn-ghost btn-small" href={d.data} download={d.file_name}>İndir</a>}
                  </div>
                  {!d && <div className="small muted">Yüklenmemiş</div>}
                  {d && d.data.startsWith('data:image') && <img className="doc-preview" src={d.data} alt={DOC_NAME[type]} />}
                  {d && !d.data.startsWith('data:image') && <div className="small muted">PDF dosyası, indirerek açın</div>}
                </div>
              );
            })}

            {selected.verification_status !== 'approved' && (
              <div className="row gap" style={{ marginTop: 14 }}>
                <button className="btn btn-danger btn-block" onClick={() => verify('rejected')}>Reddet</button>
                <button className="btn btn-success btn-block" onClick={() => verify('approved')}>Onayla</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
