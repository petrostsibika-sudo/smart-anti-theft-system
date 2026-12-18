import React, { useState } from 'react';

const API_BASE = "http://127.0.0.1:8000/api";

export default function AdminPage({ onLoginSuccess }) {
  const [authMode, setAuthMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username || !password) {
      alert("እባክዎ መረጃውን ሙሉ በሙሉ ይሙሉ!");
      return;
    }

    const endpoint = authMode === 'login' ? `${API_BASE}/login` : `${API_BASE}/signup`;

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });
      
      const result = await res.json();

      if (res.ok) {
        alert(result.message);
        if (authMode === 'login') {
          onLoginSuccess();
        } else {
          setAuthMode('login');
        }
      } else {
        alert(result.detail || "ስህተት ተፈጥሯል!");
      }
    } catch (err) {
      alert("ከ ሰርቨር ጋር መገናኘት አልተቻለም!");
    }
  };

  return (
    <div style={{ height: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: '#064e3b', fontFamily: 'Arial, sans-serif' }}>
      <div style={{ backgroundColor: 'white', padding: '40px', borderRadius: '12px', boxShadow: '0 8px 20px rgba(0,0,0,0.2)', width: '100%', maxWidth: '400px', textAlign: 'center' }}>
        <h2 style={{ color: '#065f46', marginBottom: '20px' }}>
          {authMode === 'login' ? '🔐 አድሚን መግቢያ (Login)' : '📝 አድሚን ምዝገባ (Sign Up)'}
        </h2>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <input
            type="text"
            placeholder="የተጠቃሚ ስም (Username)"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            style={{ padding: '12px', borderRadius: '6px', border: '1px solid #ccc', fontSize: '16px' }}
            required
          />
          <input
            type="password"
            placeholder="የሚስጥር ቁጥር (Password)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{ padding: '12px', borderRadius: '6px', border: '1px solid #ccc', fontSize: '16px' }}
            required
          />
          <button type="submit" style={{ padding: '12px', backgroundColor: '#059669', color: 'white', border: 'none', borderRadius: '6px', fontSize: '16px', fontWeight: 'bold', cursor: 'pointer' }}>
            {authMode === 'login' ? 'ግባ (Login)' : 'ተመዝገብ (Sign Up)'}
          </button>
        </form>

        <p style={{ marginTop: '20px', fontSize: '14px', color: '#555' }}>
          {authMode === 'login' ? 'አካውንት የለዎትም? ' : 'უკვე አካውንት አለዎት? '}
          <span onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')} style={{ color: '#047857', fontWeight: 'bold', cursor: 'pointer', textDecoration: 'underline' }}>
            {authMode === 'login' ? 'እዚህ ይመዝገቡ' : 'ግባ (Login)'}
          </span>
        </p>
      </div>
    </div>
  );
}