import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useAuth } from '../contexts/AuthContext';

export default function Register({ role, title }) {
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await register({ phone, password, full_name: fullName, role });
      toast.success('Hesap oluşturuldu');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Kayıt başarısız');
      setLoading(false);
    }
  };

  return (
    <div className="center-page">
      <div className="card auth-card">
        <div className="brand brand-center">{title}</div>
        <form onSubmit={submit}>
          <div className="field">
            <label className="label">Ad Soyad</label>
            <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </div>
          <div className="field">
            <label className="label">Telefon</label>
            <input className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </div>
          <div className="field">
            <label className="label">Şifre (en az 6 karakter)</label>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required />
          </div>
          <button className="btn btn-primary btn-block" type="submit" disabled={loading}>
            {loading ? 'Kaydediliyor...' : 'Kayıt Ol'}
          </button>
        </form>
        <p className="center small muted">Hesabın var mı? <Link to="/login">Giriş yap</Link></p>
      </div>
    </div>
  );
}
