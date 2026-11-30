import React, { useState, useEffect, useRef, useCallback } from 'react';

const API_BASE = "http://127.0.0.1:8000/api";

/* ============================================================
   TINY HASH ROUTER  (no external dependency)
   ============================================================ */
function useHashRoute() {
  const [route, setRoute] = useState(window.location.hash || '#/camera');

  useEffect(() => {
    const onChange = () => {
      setRoute(window.location.hash || '#/camera');
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return route;
}

/* ============================================================
   ROOT
   ============================================================ */
export default function App() {
  const route = useHashRoute();

  if (route.indexOf('#/admin') === 0) {
    return <AdminPage />;
  }
  return <CameraPage />;
}

/* ============================================================
   PAGE 1 : LIVE CAMERA (independent, public)
   ============================================================ */
function CameraPage() {
  const videoRef  = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [faces, setFaces]         = useState([]);
  const [unknownFace, setUnknown] = useState(null);
  const [name, setName]           = useState('');
  const [status, setStatus]       = useState('');
  const [busy, setBusy]           = useState(false);

  /* ---- start camera ---- */
  useEffect(() => {
    let cancelled = false;

    navigator.mediaDevices.getUserMedia({ video: true })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          const p = videoRef.current.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {});
          }
        }
      })
      .catch((err) => {
        console.error("Camera error:", err);
      });

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  /* ---- grab one JPEG frame from video ---- */
  const grabFrameBlob = useCallback(() => {
    return new Promise((resolve) => {
      const video  = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.videoWidth === 0) {
        resolve(null);
        return;
      }
      canvas.width  = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d').drawImage(video, 0, 0);
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.85);
    });
  }, []);

  /* ---- send a frame every 1.5s ---- */
  const sendFrame = useCallback(async () => {
    const blob = await grabFrameBlob();
    if (!blob) return;

    const fd = new FormData();
    fd.append('file', blob, 'frame.jpg');

    try {
      const res  = await fetch(`${API_BASE}/detect`, { method: 'POST', body: fd });
      const data = await res.json();
      const list = data.faces || [];
      setFaces(list);

      const unknown = list.find((f) => f.status === 'UNKNOWN');
      if (unknown) {
        const canvas = canvasRef.current;
        if (canvas) {
          const snap = canvas.toDataURL('image/jpeg');
          setUnknown({ snapshot: snap });
        }
      } else {
        setUnknown(null);
      }
    } catch (e) {
      console.error("detect failed:", e);
    }
  }, [grabFrameBlob]);

  useEffect(() => {
    const id = setInterval(sendFrame, 1500);
    return () => clearInterval(id);
  }, [sendFrame]);

  /* ---- register new face ---- */
  const handleRegister = async () => {
    if (!name.trim() || !unknownFace) return;

    setBusy(true);
    setStatus('Registering...');

    try {
      const snapshotRes = await fetch(unknownFace.snapshot);
      const blob        = await snapshotRes.blob();

      const fd = new FormData();
      fd.append('name', name.trim());
      fd.append('file', blob, 'face.jpg');

      const res  = await fetch(`${API_BASE}/register`, { method: 'POST', body: fd });
      const data = await res.json();
      setStatus(data.message || 'Done');

      if (data.success || data.ok) {
        setName('');
        setUnknown(null);
      }
    } catch (e) {
      setStatus('❌ Registration failed');
    } finally {
      setBusy(false);
      setTimeout(() => setStatus(''), 3000);
    }
  };

  const knownCount   = faces.filter((f) => f.status === 'KNOWN').length;
  const unknownCount = faces.filter((f) => f.status === 'UNKNOWN').length;
  const thiefCount   = faces.filter((f) => f.status === 'THIEF').length;

  return (
    <div style={{ minHeight: '100vh', background: '#0f172a', color: 'white',
                  fontFamily: 'Arial, sans-serif', padding: '20px' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between',
                       alignItems: 'center', marginBottom: '20px' }}>
        <h1 style={{ margin: 0 }}>🎥 Live Camera — Face Recognition</h1>
        <a href="#/admin" style={{ color: '#38bdf8', fontWeight: 'bold', textDecoration: 'none' }}>
          → Admin Panel
        </a>
      </header>

      <div style={{ display: 'grid',
                    gridTemplateColumns: unknownFace ? '2fr 1fr' : '1fr',
                    gap: '20px' }}>
        {/* ---- Video ---- */}
        <div style={{ position: 'relative', background: 'black',
                      borderRadius: '12px', overflow: 'hidden' }}>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{ width: '100%', display: 'block' }}
          />

          {/* ✅ UPDATED FACE BOXES FROM YOUR SNIPPET */}
          {faces.map((f, i) => {
            const color = f.status === 'THIEF'
              ? '#ef4444' // Red
              : f.status === 'UNKNOWN'
                ? '#f59e0b' // Yellow
                : '#22c55e'; // Green

            return (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  top:    f.box[0],
                  left:   f.box[3],
                  width:  f.box[1] - f.box[3],
                  height: f.box[2] - f.box[0],
                  border: `3px solid ${color}`,
                  borderRadius: '6px',
                }}
              >
                <span
                  style={{
                    position: 'absolute', top: '-24px', left: 0,
                    background: color, color: 'white',
                    padding: '2px 8px', borderRadius: '4px',
                    fontSize: '12px', fontWeight: 'bold',
                  }}
                >
                  {f.status === 'KNOWN' ? `✅ ${f.name}` : f.status}
                </span>
              </div>
            );
          })}

          {/* Status bar */}
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0,
                        padding: '8px 14px', background: 'rgba(0,0,0,0.6)',
                        display: 'flex', gap: '20px' }}>
            <span>👤 Known: {knownCount}</span>
            <span>❓ Unknown: {unknownCount}</span>
            <span style={{ color: '#fca5a5' }}>🚨 Thief: {thiefCount}</span>
          </div>
        </div>

        {/* ---- Register panel (right side) ---- */}
        {unknownFace ? (
          <div style={{ background: '#1e293b', borderRadius: '12px', padding: '20px' }}>
            <h3 style={{ marginTop: 0, color: '#fbbf24' }}>❓ Unknown Person</h3>
            <img
              src={unknownFace.snapshot}
              alt="snapshot"
              style={{ width: '100%', borderRadius: '8px', marginBottom: '12px' }}
            />
            <input
              type="text"
              placeholder="Enter name to register"
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={{ width: '100%', padding: '10px', borderRadius: '6px',
                       border: '1px solid #475569', background: '#0f172a',
                       color: 'white', marginBottom: '10px' }}
            />
            <button
              onClick={handleRegister}
              disabled={busy || !name.trim()}
              style={{
                width: '100%', padding: '12px', borderRadius: '6px',
                border: 'none',
                background: busy || !name.trim() ? '#475569' : '#059669',
                color: 'white', fontWeight: 'bold',
                cursor: busy || !name.trim() ? 'not-allowed' : 'pointer',
              }}
            >
              {busy ? 'Registering...' : '✅ Register This Face'}
            </button>
            {status ? (
              <p style={{ marginTop: '10px', color: '#38bdf8' }}>{status}</p>
            ) : null}
          </div>
        ) : null}
      </div>

      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
}

/* ============================================================
   PAGE 2 : ADMIN (independent, protected)
   ============================================================ */
function AdminPage() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [authMode, setAuthMode]     = useState('login');
  const [username, setUsername]     = useState('');
  const [password, setPassword]     = useState('');
  const [data, setData]             = useState({ attendance: [], alerts: [] });
  const [loading, setLoading]       = useState(false);

  const fetchDashboard = useCallback(async () => {
    if (!isLoggedIn) return;
    try {
      const res    = await fetch(`${API_BASE}/dashboard`);
      const result = await res.json();
      setData(result);
    } catch (err) {
      console.error("ከ Backend ጋር መገናኘት አልተቻለም:", err);
    }
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) return;
    fetchDashboard();
    const id = setInterval(fetchDashboard, 3000);
    return () => clearInterval(id);
  }, [isLoggedIn, fetchDashboard]);

  const handleAuthSubmit = async (e) => {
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
        body: JSON.stringify({ username, password }),
      });
      const result = await res.json();
      
      // Checking for success OR res.ok since backend might return success: true
      if (res.ok && (result.success !== false)) {
        alert(result.message);
        setIsLoggedIn(true);
      } else {
        alert(result.message || result.detail || "ስህተት ተፈጥሯል!");
      }
    } catch (e) {
      alert("ከ ሰርቨር (Backend) ጋር መገናኘት አልተቻለም!");
    }
  };

  /* ---- scan (upload photo manually) ---- */
  const handleSimulateScan = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setLoading(true);
    const fd = new FormData();
    fd.append("file", file);

    try {
      const res    = await fetch(`${API_BASE}/scan`, { method: "POST", body: fd });
      const result = await res.json();
      alert(`የ AI ውጤት: ${result.message}`);
      fetchDashboard();
    } catch (e) {
      alert("ፎቶውን መላክ አልተቻለም!");
    } finally {
      setLoading(false);
    }
  };

  if (!isLoggedIn) {
    return (
      <div style={{ height: '100vh', display: 'flex', justifyContent: 'center',
                    alignItems: 'center', background: '#064e3b',
                    fontFamily: 'Arial, sans-serif' }}>
        <div style={{ background: 'white', padding: '40px', borderRadius: '12px',
                      boxShadow: '0 8px 20px rgba(0,0,0,0.2)', width: '100%',
                      maxWidth: '400px', textAlign: 'center' }}>
          <h2 style={{ color: '#065f46', marginBottom: '20px' }}>
            {authMode === 'login' ? '🔐 አድሚን መግቢያ (Login)' : '📝 አድሚን ምዝገባ (Sign Up)'}
          </h2>
          <form onSubmit={handleAuthSubmit}
                style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <input
              type="text"
              placeholder="የተጠቃሚ ስም (Username)"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              style={{ padding: '12px', borderRadius: '6px',
                       border: '1px solid #ccc', fontSize: '16px' }}
              required
            />
            <input
              type="password"
              placeholder="የሚስጥር ቁጥር (Password)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ padding: '12px', borderRadius: '6px',
                       border: '1px solid #ccc', fontSize: '16px' }}
              required
            />
            <button
              type="submit"
              style={{ padding: '12px', background: '#059669', color: 'white',
                       border: 'none', borderRadius: '6px', fontSize: '16px',
                       fontWeight: 'bold', cursor: 'pointer' }}
            >
              {authMode === 'login' ? 'ግባ (Login)' : 'ተመዝገብ (Sign Up)'}
            </button>
          </form>
          <p style={{ marginTop: '20px', fontSize: '14px', color: '#555' }}>
            {authMode === 'login' ? 'አካውንት የለዎትም? ' : 'უკვე አካውንት አለዎት? '}
            <span
              onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}
              style={{ color: '#047857', fontWeight: 'bold',
                       cursor: 'pointer', textDecoration: 'underline' }}
            >
              {authMode === 'login' ? 'እዚህ ይመዝገቡ' : 'ግባ (Login)'}
            </span>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '20px', fontFamily: 'Arial, sans-serif',
                  background: '#f0fdf4', minHeight: '100vh' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between',
                       alignItems: 'center', marginBottom: '20px',
                       background: '#065f46', padding: '15px 25px',
                       borderRadius: '8px', color: 'white' }}>
        <h2 style={{ margin: 0 }}>🛡️ Smart Anti-Theft & Attendance Admin Panel</h2>
        <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
          <a href="#/camera"
             style={{ color: '#10b981', fontWeight: 'bold', textDecoration: 'none' }}>
            → Live Camera
          </a>
          <label style={{ padding: '10px 15px', background: '#10b981',
                          color: 'white', borderRadius: '5px',
                          cursor: 'pointer', fontWeight: 'bold' }}>
            {loading ? "በመተንተን ላይ..." : "📸 ፎቶ በመላክ AIውን ፈትን"}
            <input
              type="file"
              accept="image/*"
              onChange={handleSimulateScan}
              style={{ display: 'none' }}
            />
          </label>
          <button
            onClick={() => setIsLoggedIn(false)}
            style={{ padding: '10px 15px', background: '#ef4444', color: 'white',
                     border: 'none', borderRadius: '5px', cursor: 'pointer',
                     fontWeight: 'bold' }}
          >
            ውጣ (Logout)
          </button>
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
        {/* Attendance */}
        <div style={{ background: 'white', padding: '20px', borderRadius: '8px',
                      boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}>
          <h2 style={{ color: '#065f46' }}>📋 የዕለቱ የመገኘት መዝገብ (Attendance Logs)</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '10px' }}>
            <thead>
              <tr style={{ background: '#ecfdf5', textAlign: 'left' }}>
                <th style={{ padding: '8px', color: '#065f46' }}>ስም</th>
                <th style={{ padding: '8px', color: '#065f46' }}>የገባበት ሰዓት</th>
              </tr>
            </thead>
            <tbody>
              {data.attendance.length === 0 ? (
                <tr>
                  <td colSpan="2" style={{ padding: '8px' }}>እስካሁን የተመዘገበ የለም</td>
                </tr>
              ) : (
                data.attendance.map((item, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid #ddd' }}>
                    <td style={{ padding: '8px', fontWeight: 'bold', color: '#059669' }}>
                      {item.name}
                    </td>
                    <td style={{ padding: '8px' }}>{item.time}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Alerts */}
        <div style={{ background: 'white', padding: '20px', borderRadius: '8px',
                      boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}>
          <h2 style={{ color: '#065f46' }}>🚨 የደህንነት ማስጠንቀቂያዎች (Alerts)</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '10px' }}>
            <thead>
              <tr style={{ background: '#ecfdf5', textAlign: 'left' }}>
                <th style={{ padding: '8px', color: '#065f46' }}>ዓይነት</th>
                <th style={{ padding: '8px', color: '#065f46' }}>መልእክት</th>
                <th style={{ padding: '8px', color: '#065f46' }}>ሰዓት</th>
              </tr>
            </thead>
            <tbody>
              {data.alerts.length === 0 ? (
                <tr>
                  <td colSpan="3" style={{ padding: '8px' }}>
                    ምንም አይነት አጠራጣሪ ነገር አልተገኘም
                  </td>
                </tr>
              ) : (
                data.alerts.map((item, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid #ddd' }}>
                    <td style={{
                      padding: '8px',
                      fontWeight: 'bold',
                      color: item.status === 'THIEF' ? '#dc3545' : '#d97706',
                    }}>
                      {item.status}
                    </td>
                    <td style={{ padding: '8px' }}>{item.message}</td>
                    <td style={{ padding: '8px' }}>{item.time}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}