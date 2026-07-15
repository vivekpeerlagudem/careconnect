import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../services/api';

function Calendar() {
  const { currentCircle } = useAuth();
  const { socket } = useSocket();
  const [appointments, setAppointments] = useState([]);
  const [role, setRole] = useState('readonly');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Form states
  const [title, setTitle] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [dateTime, setDateTime] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (currentCircle) {
      const currentUser = JSON.parse(localStorage.getItem('user'));
      const member = currentCircle.members.find(m => m.userId?._id === currentUser?.id || m.userId === currentUser?.id);
      if (member) {
        setRole(member.role);
      }
      fetchAppointments();
    }
  }, [currentCircle]);

  // Handle real-time calendar updates via sockets
  useEffect(() => {
    if (!socket) return;

    socket.on('appointment:created', (newAppt) => {
      console.log('Real-time appointment created received:', newAppt);
      setAppointments(prev => {
        // Prevent duplicate entries
        if (prev.some(a => a._id === newAppt._id)) return prev;
        const updated = [...prev, newAppt];
        return updated.sort((a, b) => new Date(a.dateTime) - new Date(b.dateTime));
      });
    });

    socket.on('appointment:updated', (updatedAppt) => {
      console.log('Real-time appointment updated received:', updatedAppt);
      setAppointments(prev => prev.map(a => a._id === updatedAppt._id ? updatedAppt : a));
    });

    return () => {
      socket.off('appointment:created');
      socket.off('appointment:updated');
    };
  }, [socket]);

  const fetchAppointments = async () => {
    if (!currentCircle) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/appointments/${currentCircle._id}`);
      if (res.data.success) {
        setAppointments(res.data.appointments);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to fetch appointments.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateAppointment = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    try {
      const payload = {
        careCircleId: currentCircle._id,
        title,
        doctorName,
        dateTime: new Date(dateTime).toISOString(),
        location,
        notes
      };

      const res = await api.post('/appointments', payload);
      if (res.data.success) {
        setSuccess('Appointment created successfully!');
        setTitle('');
        setDoctorName('');
        setDateTime('');
        setLocation('');
        setNotes('');
        fetchAppointments(); // Fallback reload
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create appointment.');
    }
  };

  const handleDeleteAppointment = async (apptId) => {
    if (!window.confirm('Are you sure you want to delete this appointment?')) {
      return;
    }
    setError('');
    try {
      const res = await api.delete(`/appointments/${currentCircle._id}/${apptId}`);
      if (res.data.success) {
        fetchAppointments();
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete appointment.');
    }
  };

  if (!currentCircle) {
    return (
      <div style={{ textAlign: 'center', marginTop: '3rem' }}>
        <h3>No active Care Circle</h3>
        <p>Please select or create a Care Circle from the dashboard to view the calendar.</p>
      </div>
    );
  }

  const isReadonly = role === 'readonly';

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', fontFamily: 'sans-serif' }}>
      <div style={{ marginBottom: '2rem' }}>
        <h2 style={{ margin: 0, color: '#2c3e50' }}>Appointment Calendar</h2>
        <p style={{ color: '#7f8c8d', margin: '0.2rem 0 0 0' }}>Manage clinical visits, therapy sessions, and checkups</p>
      </div>

      {error && (
        <div style={{ padding: '1rem', marginBottom: '1.5rem', backgroundColor: '#fde8e8', color: '#e74c3c', borderRadius: '4px', border: '1px solid #fbd5d5' }}>
          {error}
        </div>
      )}
      {success && (
        <div style={{ padding: '1rem', marginBottom: '1.5rem', backgroundColor: '#edfbd8', color: '#27ae60', borderRadius: '4px', border: '1px solid #d5fbc5' }}>
          {success}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: isReadonly ? '1fr' : '1.3fr 1fr', gap: '2rem' }}>
        {/* Appointments List */}
        <div style={{ backgroundColor: '#fff', padding: '1.5rem', borderRadius: '8px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
          <h3 style={{ marginTop: 0, borderBottom: '1px solid #eee', paddingBottom: '0.5rem', color: '#2c3e50' }}>Upcoming Appointments</h3>
          
          {loading ? (
            <p>Loading appointments...</p>
          ) : appointments.length === 0 ? (
            <p style={{ color: '#7f8c8d', fontStyle: 'italic' }}>No appointments scheduled.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem', marginTop: '1rem' }}>
              {appointments.map(appt => {
                const dateObj = new Date(appt.dateTime);
                const isPast = dateObj < new Date();

                return (
                  <div key={appt._id} style={{
                    padding: '1.2rem',
                    border: '1px solid #eee',
                    borderRadius: '6px',
                    backgroundColor: isPast ? '#fafafa' : '#fff',
                    opacity: isPast ? 0.75 : 1,
                    position: 'relative'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                      <h4 style={{ margin: 0, color: '#2c3e50', fontSize: '1.1rem' }}>{appt.title}</h4>
                      {!isReadonly && (
                        <button
                          onClick={() => handleDeleteAppointment(appt._id)}
                          style={{
                            padding: '0.2rem 0.5rem',
                            backgroundColor: '#e74c3c',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '4px',
                            cursor: 'pointer',
                            fontSize: '0.75rem'
                          }}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                    
                    <div style={{ fontSize: '0.9rem', color: '#555', lineHeight: '1.4rem' }}>
                      <strong>🗓 Date/Time:</strong> {dateObj.toLocaleDateString()} at {dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      {appt.doctorName && (
                        <div><strong>👨‍⚕️ Provider:</strong> {appt.doctorName}</div>
                      )}
                      {appt.location && (
                        <div><strong>📍 Location:</strong> {appt.location}</div>
                      )}
                      {appt.notes && (
                        <div style={{ marginTop: '0.5rem', padding: '0.5rem', backgroundColor: '#f8f9fa', borderRadius: '4px', fontSize: '0.85rem', color: '#7f8c8d' }}>
                          <strong>Notes:</strong> {appt.notes}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Create Appointment Form (Primary & Caregiver only) */}
        {!isReadonly && (
          <div style={{ backgroundColor: '#fff', padding: '1.5rem', borderRadius: '8px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', height: 'fit-content' }}>
            <h3 style={{ marginTop: 0, borderBottom: '1px solid #eee', paddingBottom: '0.5rem', color: '#2c3e50' }}>Add Appointment</h3>
            
            <form onSubmit={handleCreateAppointment} style={{ marginTop: '1rem' }}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Appointment Title</label>
                <input
                  type="text"
                  placeholder="e.g. Dental cleaning"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Doctor / Provider Name</label>
                <input
                  type="text"
                  placeholder="e.g. Dr. Jane Smith"
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Date & Time</label>
                <input
                  type="datetime-local"
                  value={dateTime}
                  onChange={(e) => setDateTime(e.target.value)}
                  required
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Location</label>
                <input
                  type="text"
                  placeholder="e.g. County Dental Plaza"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ marginBottom: '1.5rem' }}>
                <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Notes</label>
                <textarea
                  placeholder="e.g. Remember to bring prescription details..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows="3"
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box', fontFamily: 'sans-serif' }}
                />
              </div>

              <button
                type="submit"
                style={{
                  width: '100%',
                  padding: '0.7rem',
                  backgroundColor: '#3498db',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  fontWeight: 'bold',
                  cursor: 'pointer'
                }}
              >
                Add Appointment
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

export default Calendar;
