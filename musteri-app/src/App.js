import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Login from './pages/Login';
import Register from './pages/Register';
import Home from './pages/Home';

function Guard({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="center-page muted">Yükleniyor...</div>;
  return user ? children : <Navigate to="/login" replace />;
}

function Public({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to="/" replace /> : children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ToastContainer position="top-center" theme="dark" autoClose={3000} />
        <Routes>
          <Route path="/login" element={<Public><Login roles={['customer']} title="Usta Çağır" subtitle="Hizmet almak için giriş yapın" showRegister /></Public>} />
          <Route path="/register" element={<Public><Register role="customer" title="Müşteri Kaydı" /></Public>} />
          <Route path="/" element={<Guard><Home /></Guard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
