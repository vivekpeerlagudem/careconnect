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
      gap: '1rem',
      padding: '1rem 2rem',
      backgroundColor: '#1a252f',
      color: '#fff',
      fontFamily: 'sans-serif'
    }}>
      <Link to="/" style={{ color: '#fff', textDecoration: 'none', fontWeight: 'bold', fontSize: '1.2rem' }}>
        CareConnect
      </Link>

      {user && (
        <>
          <div style={{ marginLeft: '1.5rem', display: 'flex', gap: '1rem' }}>
            <Link to="/dashboard" style={{ color: '#bdc3c7', textDecoration: 'none' }}>Dashboard</Link>
            <Link to="/medication" style={{ color: '#bdc3c7', textDecoration: 'none' }}>Medication</Link>
            <Link to="/calendar" style={{ color: '#bdc3c7', textDecoration: 'none' }}>Calendar</Link>
            <Link to="/notifications" style={{ color: '#bdc3c7', textDecoration: 'none' }}>Alerts & Handoffs</Link>
            <Link to="/profile" style={{ color: '#bdc3c7', textDecoration: 'none' }}>Profile</Link>
          </div>

          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '1rem' }}>
            {circles.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.85rem', color: '#7f8c8d' }}>Active Circle:</span>
                <select
                  value={currentCircle?._id || ''}
                  onChange={(e) => selectCircle(e.target.value)}
                  style={{
                    padding: '0.3rem 0.5rem',
                    borderRadius: '4px',
                    border: '1px solid #34495e',
                    backgroundColor: '#2c3e50',
                    color: '#fff',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  {circles.map(c => (
                    <option key={c._id} value={c._id}>{c.name}</option>
                  ))}
                </select>
              </div>
            )}
            
            <span style={{ fontSize: '0.9rem', color: '#2ecc71', fontWeight: '500' }}>
              Hi, {user.name}
            </span>
            
            <button 
              onClick={() => logout()}
              style={{
                padding: '0.4rem 0.8rem',
                backgroundColor: '#e74c3c',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontWeight: 'bold'
              }}
            >
              Logout
            </button>
          </div>
        </>
      )}

      {!user && (
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '1rem' }}>
          <Link to="/login" style={{ color: '#fff', textDecoration: 'none' }}>Login</Link>
          <Link to="/signup" style={{ color: '#fff', textDecoration: 'none' }}>Signup</Link>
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
      backgroundColor: '#e74c3c',
      color: '#fff',
      padding: '1rem 2rem',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      fontFamily: 'sans-serif',
      fontSize: '0.95rem',
      fontWeight: 'bold',
      boxShadow: '0 4px 10px rgba(0,0,0,0.15)',
      position: 'sticky',
      top: 0,
      zIndex: 1000
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <span>🚨</span>
        <div>
          <strong>Missed Medication Alert:</strong> {alerts[0].description} 
          {alerts.length > 1 && ` (+ ${alerts.length - 1} more alerts pending)`}
        </div>
      </div>
      <button 
        onClick={clearAlerts}
        style={{
          backgroundColor: 'rgba(255,255,255,0.2)',
          color: '#fff',
          border: '1px solid #fff',
          borderRadius: '4px',
          padding: '0.3rem 0.6rem',
          cursor: 'pointer',
          fontWeight: 'bold',
          outline: 'none'
        }}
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
