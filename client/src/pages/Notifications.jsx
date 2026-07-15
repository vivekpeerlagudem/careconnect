import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

function Notifications() {
  const { currentCircle } = useAuth();
  const [filter, setFilter] = useState('all'); // 'all' | 'alerts' | 'handoffs'
  const [activities, setActivities] = useState([]);
  const [observations, setObservations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (currentCircle) {
      fetchHistory();
    }
  }, [currentCircle]);

  const fetchHistory = async () => {
    if (!currentCircle) return;
    setLoading(true);
    setError('');
    try {
      // Get all activities (for alerts)
      const actRes = await api.get(`/circles/activity/${currentCircle._id}`);
      // Get all observations (for handoffs)
      const obsRes = await api.get(`/observations/${currentCircle._id}`);

      if (actRes.data.success && obsRes.data.success) {
        setActivities(actRes.data.activities);
        setObservations(obsRes.data.observations);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load notifications history.');
    } finally {
      setLoading(false);
    }
  };

  if (!currentCircle) {
    return (
      <div style={{ textAlign: 'center', marginTop: '3rem' }}>
        <h3>No active Care Circle</h3>
        <p>Please select or create a Care Circle from the dashboard to view notifications.</p>
      </div>
    );
  }

  // Merge and format logs
  const alertsList = activities
    .filter(act => act.actionType === 'medication_alert')
    .map(act => ({
      id: act._id,
      type: 'alert',
      title: 'Missed Medication Alert',
      content: act.description,
      timestamp: act.timestamp,
      author: act.actorId?.name || 'System'
    }));

  const handoffsList = observations
    .filter(obs => obs.type === 'shift-handoff')
    .map(obs => ({
      id: obs._id,
      type: 'handoff',
      title: 'Shift Handoff Note',
      content: obs.content,
      timestamp: obs.createdAt,
      author: obs.createdBy?.name || 'Caregiver'
    }));

  // Combine and sort reverse-chronologically
  const combinedHistory = [...alertsList, ...handoffsList].sort(
    (a, b) => new Date(b.timestamp) - new Date(a.timestamp)
  );

  const filteredHistory = combinedHistory.filter(item => {
    if (filter === 'alerts') return item.type === 'alert';
    if (filter === 'handoffs') return item.type === 'handoff';
    return true;
  });

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h2 style={{ margin: 0, color: '#2c3e50' }}>Notifications History</h2>
          <p style={{ color: '#7f8c8d', margin: '0.2rem 0 0 0' }}>Review system medication warnings and past caregiver handoff reports</p>
        </div>
        
        {/* Filters */}
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button 
            onClick={() => setFilter('all')} 
            style={{
              padding: '0.4rem 0.8rem',
              borderRadius: '4px',
              border: '1px solid #ccc',
              cursor: 'pointer',
              fontWeight: 'bold',
              backgroundColor: filter === 'all' ? '#3498db' : '#fff',
              color: filter === 'all' ? '#fff' : '#2c3e50',
              borderColor: filter === 'all' ? '#3498db' : '#ccc'
            }}
          >
            All Logs
          </button>
          <button 
            onClick={() => setFilter('alerts')} 
            style={{
              padding: '0.4rem 0.8rem',
              borderRadius: '4px',
              border: '1px solid #ccc',
              cursor: 'pointer',
              fontWeight: 'bold',
              backgroundColor: filter === 'alerts' ? '#e74c3c' : '#fff',
              color: filter === 'alerts' ? '#fff' : '#2c3e50',
              borderColor: filter === 'alerts' ? '#e74c3c' : '#ccc'
            }}
          >
            Alerts Only
          </button>
          <button 
            onClick={() => setFilter('handoffs')} 
            style={{
              padding: '0.4rem 0.8rem',
              borderRadius: '4px',
              border: '1px solid #ccc',
              cursor: 'pointer',
              fontWeight: 'bold',
              backgroundColor: filter === 'handoffs' ? '#f39c12' : '#fff',
              color: filter === 'handoffs' ? '#fff' : '#2c3e50',
              borderColor: filter === 'handoffs' ? '#f39c12' : '#ccc'
            }}
          >
            Handoffs Only
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: '1rem', marginBottom: '1.5rem', backgroundColor: '#fde8e8', color: '#e74c3c', borderRadius: '4px', border: '1px solid #fbd5d5' }}>
          {error}
        </div>
      )}

      {loading ? (
        <p>Loading notification archives...</p>
      ) : filteredHistory.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem', backgroundColor: '#fff', borderRadius: '8px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
          <p style={{ color: '#7f8c8d', margin: 0 }}>No archived logs matching this filter.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {filteredHistory.map(item => {
            const isAlert = item.type === 'alert';
            return (
              <div key={item.id} style={{
                padding: '1.2rem',
                backgroundColor: '#fff',
                borderRadius: '8px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
                borderLeft: isAlert ? '5px solid #e74c3c' : '5px solid #f39c12',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start'
              }}>
                <div style={{ flex: 1, paddingRight: '1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                    <span style={{
                      padding: '0.2rem 0.5rem',
                      borderRadius: '4px',
                      fontSize: '0.75rem',
                      fontWeight: 'bold',
                      color: '#fff',
                      backgroundColor: isAlert ? '#e74c3c' : '#f39c12'
                    }}>
                      {item.title.toUpperCase()}
                    </span>
                    <span style={{ fontSize: '0.8rem', color: '#95a5a6' }}>
                      {new Date(item.timestamp).toLocaleString()}
                    </span>
                  </div>
                  
                  <p style={{ margin: 0, color: '#2c3e50', fontSize: '0.95rem', lineHeight: '1.4rem' }}>
                    {item.content}
                  </p>
                </div>
                
                <div style={{ fontSize: '0.8rem', color: '#7f8c8d', textAlign: 'right', minWidth: '120px' }}>
                  Author: <strong style={{ color: '#34495e' }}>{item.author}</strong>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default Notifications;
