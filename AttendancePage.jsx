import React, { useState, useEffect, useRef } from 'react';

const API_BASE = "http://127.0.0.1:8000/api";

export default function AttendancePage({ onLogout }) {
  const [newPersonName, setNewPersonName] = useState('');
  const [personImage, setPersonImage] = useState(null);
  const [data, setData] = useState({ attendance: [], alerts: [], registered_faces: [] });
  const [scanningStatus, setScanningStatus] = useState("ካሜራ በመክፈት ላይ...");
  
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  const fetchDashboard = async () => {
    try {
      const res = await fetch(`${API_BASE}/dashboard`);
      const result = await res.json();
      setData(result);
    } catch (err) {
      console.error("ዳታ ማምጣት አልተቻለም:", err);
    }
  };

  const playAlarmSound = () => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();

      oscillator.type = 'sawtooth';
      oscillator.frequency.setValueAtTime(440, audioCtx.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.5);

      gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);

      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      oscillator.start();
      oscillator.stop(audioCtx.currentTime + 0.5);
    } catch (e) {
      console.error("ድምጽ ማጫወት አልተቻለም:", e);
    }
  };

  useEffect(() => {
    fetchDashboard();
    const dashboardInterval = setInterval(fetchDashboard, 3000);

    navigator.mediaDevices.getUserMedia({ video: true })
      .then((stream) => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setScanningStatus("🟢 የቀጥታ ካሜራ ስርጭት በስራ ላይ ነው...");
      })
      .catch((err) => {
        console.error("ካሜራውን መክፈት አልተቻለም:", err);
        setScanningStatus("❌ ካሜራውን ማግኘት አልተቻለም!");
      });

    return () => {
      clearInterval(dashboardInterval);
      if (videoRef.current && videoRef.current.srcObject) {
        const tracks = videoRef.current.srcObject.getTracks();
        tracks.forEach(track => track.stop());
      }
    };
  }, []);

  useEffect(() => {
    const scanInterval = setInterval(async () => {
      if (videoRef.current && canvasRef.current) {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        canvas.width = video.videoWidth || 320;
        canvas.height = video.videoHeight || 240;
        
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        canvas.toBlob(async (blob) => {
          if (!blob) return;
          const formData = new FormData();
          formData.append("file", blob, "snapshot.jpg");

          try {
            const res = await fetch(`${API_BASE}/scan`, {
              method: "POST",
              body: formData,
            });
            const result = await res.json();
            if (result.message) {
              setScanningStatus(result.message);
              if (result.status === "THIEF" || result.status === "UNKNOWN") {
                playAlarmSound();
              }
            }
          } catch (err) {
            console.error("ስካን ማድረግ አልተቻለም:", err);
          }
        }, 'image/jpeg');
      }
    }, 4000);

    return () => clearInterval(scanInterval);
  }, []);

  const handleRegisterPerson = async (e) => {
    e.preventDefault();
    if (!newPersonName.trim() || !personImage) {
      alert("እባክዎ የስሙን እና የፎቶውን መረጃ ሙሉ በሙሉ ያስገቡ!");
      return;
    }

    const formData = new FormData();
    formData.append("name", newPersonName);
    formData.append("file", personImage);

    try {
      const res = await fetch(`${API_BASE}/register-person`, {
        method: "POST",
        body: formData,
      });

      const result = await res.json();
      if (res.ok) {
        alert(result.message);
        setNewPersonName('');
        setPersonImage(null);
        e.target.reset();
        fetchDashboard();
      } else {
        alert(result.detail || "ምዝገባው አልተሳካም!");
      }
    } catch (err) {
      alert("ከ ሰርቨር ጋር መገናኘት አልተቻለም!");
    }
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f0fdf4', fontFamily: 'Arial, sans-serif' }}>
      
      {/* 👈 ግራ በኩል (Left Sidebar): አዲስ አባል መመዝገቢያ እና የተመዘገቡ ዝርዝር */}
      <div style={{ width: '320px', backgroundColor: '#065f46', color: 'white', padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <h2>👥 አባል ምዝገባ</h2>
        <form onSubmit={handleRegisterPerson} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <input
            type="text"
            placeholder="የአዲሱ አባል ስም"
            value={newPersonName}
            onChange={(e) => setNewPersonName(e.target.value)}
            style={{ padding: '10px', borderRadius: '5px', border: 'none' }}
            required
          />
          <label style={{ fontSize: '12px', color: '#e2e8f0' }}>የአባሉን ፎቶ ይምረጡ፡</label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setPersonImage(e.target.files[0])}
            style={{ color: 'white', fontSize: '13px' }}
            required
          />
          <button type="submit" style={{ padding: '10px', backgroundColor: '#10b981', color: 'white', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer', marginTop: '5px' }}>
            አዲስ አባል መዝግብ
          </button>
        </form>

        <hr style={{ borderColor: '#047857' }} />

        <h3>📋 የተመዘገቡ አባላት</h3>
        <ul style={{ paddingLeft: '20px', maxHeight: '200px', overflowY: 'auto' }}>
          {data.registered_faces.map((name, idx) => (
            <li key={idx} style={{ marginBottom: '8px' }}>{name}</li>
          ))}
        </ul>

        <button onClick={onLogout} style={{ marginTop: 'auto', padding: '10px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer' }}>
          ውጣ (Logout)
        </button>
      </div>

      {/* 👉 ቀኝ በኩል (Main Content): የቀጥታ ካሜራ ስርጭት እና ሎጎች */}
      <div style={{ flex: 1, padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'white', padding: '15px 25px', borderRadius: '8px', boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}>
          <h2 style={{ color: '#065f46' }}>🛡️ Smart Anti-Theft & Attendance Dashboard</h2>
        </header>

        {/* የካሜራ ስክሪን እና Overlay Badge */}
        <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', backgroundColor: '#000', borderRadius: '8px', overflow: 'hidden', maxHeight: '350px' }}>
          <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', maxWidth: '600px', objectFit: 'cover' }}></video>
          <canvas ref={canvasRef} style={{ display: 'none' }}></canvas>

          <div style={{
            position: 'absolute',
            top: '15px',
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            color: 'white',
            padding: '8px 20px',
            borderRadius: '20px',
            fontSize: '15px',
            fontWeight: 'bold',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            boxShadow: '0 4px 6px rgba(0,0,0,0.3)',
            border: '1px solid rgba(255,255,255,0.2)'
          }}>
            <span style={{
              width: '12px',
              height: '12px',
              borderRadius: '50%',
              backgroundColor: scanningStatus.includes("ማስጠንቀቂያ") || scanningStatus.includes("እንግዳ") ? '#ef4444' : '#10b981',
              display: 'inline-block',
              boxShadow: '0 0 8px currentColor'
            }}></span>
            <span>{scanningStatus}</span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
          {/* Attendance Logs */}
          <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '8px', boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}>
            <h3 style={{ color: '#065f46' }}>📋 የመገኘት መዝገብ (Attendance)</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '10px' }}>
              <thead>
                <tr style={{ backgroundColor: '#ecfdf5', textAlign: 'left' }}>
                  <th style={{ padding: '8px', color: '#065f46' }}>ስም</th>
                  <th style={{ padding: '8px', color: '#065f46' }}>ሰዓት</th>
                </tr>
              </thead>
              <tbody>
                {data.attendance.map((item, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #ddd' }}>
                    <td style={{ padding: '8px', fontWeight: 'bold', color: '#059669' }}>{item.name}</td>
                    <td style={{ padding: '8px' }}>{item.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Alerts */}
          <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '8px', boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}>
            <h3 style={{ color: '#065f46' }}>🚨 የደህንነት ማስጠንቀቂያዎች (Alerts)</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '10px' }}>
              <thead>
                <tr style={{ backgroundColor: '#ecfdf5', textAlign: 'left' }}>
                  <th style={{ padding: '8px', color: '#065f46' }}>ሁኔታ</th>
                  <th style={{ padding: '8px', color: '#065f46' }}>መልእክት</th>
                  <th style={{ padding: '8px', color: '#065f46' }}>ሰዓት</th>
                </tr>
              </thead>
              <tbody>
                {data.alerts.map((item, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #ddd' }}>
                    <td style={{ padding: '8px', fontWeight: 'bold', color: '#dc3545' }}>{item.status}</td>
                    <td style={{ padding: '8px' }}>{item.message}</td>
                    <td style={{ padding: '8px' }}>{item.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

    </div>
  );
}