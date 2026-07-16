import React from 'react';
import { BrowserRouter as Router, Routes, Route, Link, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider, useSocket } from './context/SocketContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Dashboard from './pages/Dashboard';
import Profile from './pages/Profile';
import Medication from './pages/Medication';
import Calendar from './pages/Calendar';
import Notifications from './pages/Notifications';

function NavigationBar() {
  const { user, circles, currentCircle, selectCircle, logout } = useAuth();

  return (
    <nav style={{
      display: 'flex',
      alignItems: 'center',
      gap: '1.5rem',
      padding: '0.8rem 2rem',
      backgroundColor: 'var(--color-primary)',
      color: '#fff',
      fontFamily: 'var(--font-heading)',
      borderBottom: '2px solid var(--color-primary-hover)'
    }}>
      <Link to="/" style={{ color: '#fff', textDecoration: 'none', fontWeight: '800', fontSize: '1.3rem', letterSpacing: '-0.5px' }}>
        CareConnect
      </Link>

      {user && (
        <>
          <div style={{ marginLeft: '2rem', display: 'flex', gap: '1.2rem' }}>
            <Link to="/dashboard" style={{ color: '#C9D4CE', textDecoration: 'none', fontSize: '0.95rem', fontWeight: '500' }}>Dashboard</Link>
            <Link to="/medication" style={{ color: '#C9D4CE', textDecoration: 'none', fontSize: '0.95rem', fontWeight: '500' }}>Medication</Link>
            <Link to="/calendar" style={{ color: '#C9D4CE', textDecoration: 'none', fontSize: '0.95rem', fontWeight: '500' }}>Calendar</Link>
            <Link to="/notifications" style={{ color: '#C9D4CE', textDecoration: 'none', fontSize: '0.95rem', fontWeight: '500' }}>Alerts & Handoffs</Link>
            <Link to="/profile" style={{ color: '#C9D4CE', textDecoration: 'none', fontSize: '0.95rem', fontWeight: '500' }}>Profile</Link>
          </div>

          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '1.2rem' }}>
            {circles.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.8rem', color: '#B3C4BA' }}>Active Circle:</span>
                <select
                  value={currentCircle?._id || ''}
                  onChange={(e) => selectCircle(e.target.value)}
                  style={{
                    padding: '0.35rem 0.6rem !important',
                    borderRadius: 'var(--radius-sm) !important',
                    border: '1px solid rgba(255,255,255,0.2) !important',
                    backgroundColor: 'rgba(255,255,255,0.12)',
                    color: '#fff',
                    outline: 'none',
                    cursor: 'pointer',
                    fontSize: '0.85rem'
                  }}
                >
                  {circles.map(c => (
                    <option key={c._id} value={c._id} style={{ color: '#000' }}>{c.name}</option>
                  ))}
                </select>
              </div>
            )}
            
            <span style={{ fontSize: '0.85rem', color: '#A5D6A7', fontWeight: '600' }}>
              Hi, {user.name}
            </span>
            
            <button 
              onClick={() => logout()}
              style={{
                padding: '0.4rem 0.9rem',
                backgroundColor: 'rgba(255,255,255,0.12)',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.25)',
                borderRadius: 'var(--radius-sm)',
                cursor: 'pointer',
                fontWeight: 'bold',
                fontSize: '0.85rem',
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => {
                e.target.style.backgroundColor = 'rgba(255,255,255,0.2)';
                e.target.style.borderColor = 'rgba(255,255,255,0.4)';
              }}
              onMouseLeave={(e) => {
                e.target.style.backgroundColor = 'rgba(255,255,255,0.12)';
                e.target.style.borderColor = 'rgba(255,255,255,0.25)';
              }}
            >
              Logout
            </button>
          </div>
        </>
      )}

      {!user && (
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '1.2rem' }}>
          <Link to="/login" style={{ color: '#fff', textDecoration: 'none', fontSize: '0.9rem', fontWeight: '600' }}>Login</Link>
          <Link to="/signup" style={{ color: '#fff', textDecoration: 'none', fontSize: '0.9rem', fontWeight: '600' }}>Signup</Link>
        </div>
      )}
    </nav>
  );
}

function AlertsBanner() {
  const { alerts, clearAlerts } = useSocket();

  if (alerts.length === 0) return null;

  return (
    <div style={{
      backgroundColor: 'var(--status-red)',
      color: '#fff',
      padding: '0.8rem 2rem',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      fontFamily: 'var(--font-heading)',
      fontSize: '0.95rem',
      fontWeight: '600',
      boxShadow: '0 4px 20px rgba(201, 74, 41, 0.25)',
      position: 'sticky',
      top: 0,
      zIndex: 1000,
      borderBottom: '2px solid rgba(255,255,255,0.15)'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
        <span style={{ fontSize: '1.2rem' }}>🚨</span>
        <div>
          <strong>Missed Medication Alert:</strong> {alerts[0].description} 
          {alerts.length > 1 && ` (+ ${alerts.length - 1} more alerts pending)`}
        </div>
      </div>
      <button 
        onClick={clearAlerts}
        style={{
          backgroundColor: 'rgba(255,255,255,0.15)',
          color: '#fff',
          border: '1px solid rgba(255,255,255,0.4)',
          borderRadius: 'var(--radius-sm)',
          padding: '0.35rem 0.8rem',
          cursor: 'pointer',
          fontWeight: '700',
          fontSize: '0.85rem',
          outline: 'none',
          transition: 'all 0.2s ease'
        }}
        onMouseEnter={(e) => e.target.style.backgroundColor = 'rgba(255,255,255,0.25)'}
        onMouseLeave={(e) => e.target.style.backgroundColor = 'rgba(255,255,255,0.15)'}
      >
        Acknowledge
      </button>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <Router>
          <div className="app-container" style={{ minHeight: '100vh', backgroundColor: '#f8f9fa', display: 'flex', flexDirection: 'column' }}>
            <AlertsBanner />
            <NavigationBar />
            
            <main style={{ flex: 1, padding: '2rem', fontFamily: 'sans-serif' }}>
              <Routes>
                {/* Public Routes */}
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<Signup />} />

                {/* Protected Routes */}
                <Route path="/" element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                } />
                <Route path="/dashboard" element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                } />
                <Route path="/medication" element={
                  <ProtectedRoute>
                    <Medication />
                  </ProtectedRoute>
                } />
                <Route path="/calendar" element={
                  <ProtectedRoute>
                    <Calendar />
                  </ProtectedRoute>
                } />
                <Route path="/profile" element={
                  <ProtectedRoute>
                    <Profile />
                  </ProtectedRoute>
                } />
                <Route path="/notifications" element={
                  <ProtectedRoute>
                    <Notifications />
                  </ProtectedRoute>
                } />

                {/* Fallback */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
          </div>
        </Router>
      </SocketProvider>
    </AuthProvider>
  );
}

export default App;
