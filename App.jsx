import React, { useState } from 'react';
import AdminPage from './pages/AdminPage';
import AttendancePage from './pages/AttendancePage';

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  return (
    <div>
      {!isLoggedIn ? (
        <AdminPage onLoginSuccess={() => setIsLoggedIn(true)} />
      ) : (
        <AttendancePage onLogout={() => setIsLoggedIn(false)} />
      )}
    </div>
  );
}
