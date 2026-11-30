import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useAuth } from '../contexts/AuthContext';

export default function Login({ roles, title, subtitle, showRegister }) {
  const { login, logout } = useAuth();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await login(phone, password);
      if (!roles.includes(user.role)) {
        logout();
        toast.error('Bu hesap bu uygulamada kullanılamaz');
      }
    } catch (err) {
      toast.error(err.response?.data?.error || 'Giriş başarısız');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="center-page">
      <div className="card auth-card">
        <div className="brand brand-center">{title}</div>
        <p className="muted center small">{subtitle}</p>
        <form onSubmit={submit}>
          <div className="field">
            <label className="label">Telefon</label>
            <input className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0555 555 55 55" required />
          </div>
          <div className="field">
            <label className="label">Şifre</label>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <button className="btn btn-primary btn-block" type="submit" disabled={loading}>
            {loading ? 'Giriş yapılıyor...' : 'Giriş Yap'}
          </button>
        </form>
        {showRegister && (
          <p className="center small muted">Hesabın yok mu? <Link to="/register">Kayıt ol</Link></p>
        )}
      </div>
    </div>
  );
}
