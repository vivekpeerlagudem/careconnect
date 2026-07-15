import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../services/api';

function Medication() {
  const { currentCircle } = useAuth();
  const { socket } = useSocket();
  const [activeTab, setActiveTab] = useState('log'); // 'log' or 'schedule'
  const [role, setRole] = useState('readonly');

  // Medication regimens list
  const [medications, setMedications] = useState([]);
  
  // Today's logs
  const [logs, setLogs] = useState({}); // mapped as { "medicationId_timeString": logObject }
  const [selectedDate, setSelectedDate] = useState(getTodayString());

  // Regimen Form states
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [timesString, setTimesString] = useState('08:00, 20:00'); // comma separated 24hr times
  const [startDate, setStartDate] = useState(getTodayString());
  const [endDate, setEndDate] = useState(getTodayString(30)); // 30 days out by default

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  // Log note state
  const [notes, setNotes] = useState('');
  const [activeLoggingSlot, setActiveLoggingSlot] = useState(null); // { medicationId, time }

  // Helpers to get date string in YYYY-MM-DD
  function getTodayString(daysOffset = 0) {
    const d = new Date();
    d.setDate(d.getDate() + daysOffset);
    const month = '' + (d.getMonth() + 1);
    const day = '' + d.getDate();
    const year = d.getFullYear();
    return [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-');
  }

  useEffect(() => {
    if (currentCircle) {
      // Find current user's role in this circle
      const currentUser = JSON.parse(localStorage.getItem('user'));
      const member = currentCircle.members.find(m => m.userId?._id === currentUser?.id || m.userId === currentUser?.id);
      if (member) {
        setRole(member.role);
      }
      fetchData();
    }
  }, [currentCircle, selectedDate]);

  // Listen for real-time medication log updates via sockets
  useEffect(() => {
    if (!socket) return;

    socket.on('medication:logged', (loggedDose) => {
      console.log('Real-time medication log check received:', loggedDose);
      // Double check if the log belongs to the date we are currently viewing
      const logDateStr = getLocalDateString(new Date(loggedDose.scheduledDate));
      if (logDateStr === selectedDate) {
        const medId = loggedDose.medicationId?._id || loggedDose.medicationId;
        setLogs(prev => ({
          ...prev,
          [`${medId}_${loggedDose.scheduledTime}`]: loggedDose
        }));
      }
    });

    return () => {
      socket.off('medication:logged');
    };
  }, [socket, selectedDate]);

  const getLocalDateString = (date) => {
    const month = '' + (date.getMonth() + 1);
    const day = '' + date.getDate();
    const year = date.getFullYear();
    return [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-');
  };

  const fetchData = async () => {
    if (!currentCircle) return;
    setLoading(true);
    setError('');
    try {
      // Fetch medication regimens
      const medsRes = await api.get(`/medications/${currentCircle._id}`);
      if (medsRes.data.success) {
        setMedications(medsRes.data.medications);
      }

      // Fetch logs for the selected date
      const logsRes = await api.get(`/medications/log/${currentCircle._id}?date=${selectedDate}`);
      if (logsRes.data.success) {
        const logsMap = {};
        logsRes.data.logs.forEach(l => {
          const medId = l.medicationId?._id || l.medicationId;
          logsMap[`${medId}_${l.scheduledTime}`] = l;
        });
        setLogs(logsMap);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to fetch medication data.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSchedule = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    
    // Parse times
    const timesPerDay = timesString
      .split(',')
      .map(t => t.trim())
      .filter(t => /^([0-9]|0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$/.test(t));

    if (timesPerDay.length === 0) {
      setError('Please provide at least one valid time in HH:MM format (e.g. 08:00).');
      return;
    }

    try {
      const payload = {
        careCircleId: currentCircle._id,
        name,
        dosage,
        timesPerDay,
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString()
      };

      const res = await api.post('/medications', payload);
      if (res.data.success) {
        setSuccess('Medication regimen scheduled successfully!');
        setName('');
        setDosage('');
        setTimesString('08:00, 20:00');
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to schedule medication.');
    }
  };

  const handleDeleteSchedule = async (medId) => {
    if (!window.confirm('Are you sure you want to delete this medication schedule? All associated logs will be deleted.')) {
      return;
    }
    setError('');
    try {
      const res = await api.delete(`/medications/${currentCircle._id}/${medId}`);
      if (res.data.success) {
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete schedule.');
    }
  };

  const handleLogStatus = async (medicationId, scheduledTime, status) => {
    setError('');
    try {
      const payload = {
        careCircleId: currentCircle._id,
        medicationId,
        scheduledTime,
        scheduledDate: selectedDate,
        status,
        notes: activeLoggingSlot?.medicationId === medicationId && activeLoggingSlot?.time === scheduledTime ? notes : ''
      };

      const res = await api.post('/medications/log', payload);
      if (res.data.success) {
        setNotes('');
        setActiveLoggingSlot(null);
        fetchData(); // Reload logs fallback (though websocket event will also fire)
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to log medication status.');
    }
  };

  if (!currentCircle) {
    return (
      <div style={{ textAlign: 'center', marginTop: '3rem' }}>
        <h3>No active Care Circle</h3>
        <p>Please select or create a Care Circle from the dashboard to view medications.</p>
      </div>
    );
  }

  const isPrimary = role === 'primary';
  const isReadonly = role === 'readonly';

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', fontFamily: 'sans-serif' }}>
      
      {/* Header and Filter */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h2 style={{ margin: 0, color: '#2c3e50' }}>Medication Manager</h2>
          <p style={{ color: '#7f8c8d', margin: '0.2rem 0 0 0' }}>Manage schedule & log checks for <strong>{currentCircle.careRecipient.name}</strong></p>
        </div>
        <div>
          <label style={{ marginRight: '0.5rem', fontWeight: 'bold', color: '#34495e', fontSize: '0.9rem' }}>Filter Date:</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            style={{ padding: '0.4rem', borderRadius: '4px', border: '1px solid #ccc' }}
          />
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '2px solid #ddd', marginBottom: '2rem' }}>
        <button
          onClick={() => setActiveTab('log')}
          style={{
            padding: '0.8rem 1.5rem',
            border: 'none',
            background: 'none',
            fontSize: '1rem',
            fontWeight: 'bold',
            color: activeTab === 'log' ? '#3498db' : '#7f8c8d',
            borderBottom: activeTab === 'log' ? '3px solid #3498db' : 'none',
            cursor: 'pointer'
          }}
        >
          Daily Medication Checklist
        </button>
        <button
          onClick={() => setActiveTab('schedule')}
          style={{
            padding: '0.8rem 1.5rem',
            border: 'none',
            background: 'none',
            fontSize: '1rem',
            fontWeight: 'bold',
            color: activeTab === 'schedule' ? '#3498db' : '#7f8c8d',
            borderBottom: activeTab === 'schedule' ? '3px solid #3498db' : 'none',
            cursor: 'pointer'
          }}
        >
          Regimen Schedules {isPrimary && '(Edit)'}
        </button>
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

      {/* Checklist Tab */}
      {activeTab === 'log' && (
        <div>
          {loading ? (
            <p>Loading checklist...</p>
          ) : medications.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3rem', backgroundColor: '#fff', borderRadius: '8px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
              <p style={{ color: '#7f8c8d', margin: 0 }}>No medications scheduled for this Care Circle.</p>
              {isPrimary && <p style={{ fontSize: '0.9rem', color: '#3498db', cursor: 'pointer', fontWeight: 'bold' }} onClick={() => setActiveTab('schedule')}>Schedule a Medication</p>}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {medications.map(med => {
                const start = new Date(med.startDate);
                start.setHours(0,0,0,0);
                const end = new Date(med.endDate);
                end.setHours(23,59,59,999);
                const current = new Date(selectedDate);
                if (current < start || current > end) return null;

                return (
                  <div key={med._id} style={{
                    backgroundColor: '#fff',
                    padding: '1.5rem',
                    borderRadius: '8px',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
                    borderLeft: '5px solid #3498db'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid #f2f2f2', paddingBottom: '0.5rem' }}>
                      <h3 style={{ margin: 0, color: '#2c3e50' }}>{med.name}</h3>
                      <span style={{ fontSize: '0.9rem', backgroundColor: '#f1f2f6', padding: '0.2rem 0.5rem', borderRadius: '4px', fontWeight: 'bold' }}>{med.dosage}</span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      {med.timesPerDay.map(time => {
                        const logKey = `${med._id}_${time}`;
                        const log = logs[logKey];

                        return (
                          <div key={time} style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '0.8rem',
                            backgroundColor: '#fdfdfd',
                            border: '1px solid #eee',
                            borderRadius: '6px'
                          }}>
                            <div>
                              <strong style={{ fontSize: '1.1rem', color: '#2c3e50', marginRight: '0.5rem' }}>⏰ {time}</strong>
                              {log ? (
                                <span style={{
                                  padding: '0.2rem 0.6rem',
                                  borderRadius: '12px',
                                  fontSize: '0.8rem',
                                  fontWeight: 'bold',
                                  color: '#fff',
                                  backgroundColor: log.status === 'given' ? '#2ecc71' : log.status === 'missed' ? '#e74c3c' : '#f39c12'
                                }}>
                                  {log.status.toUpperCase()}
                                </span>
                              ) : (
                                <span style={{ fontSize: '0.85rem', color: '#bdc3c7', fontStyle: 'italic' }}>Pending Check</span>
                              )}
                              {log && (
                                <span style={{ fontSize: '0.8rem', color: '#7f8c8d', marginLeft: '0.8rem' }}>
                                  Logged by {log.loggedBy?.name || 'Caregiver'} at {new Date(log.loggedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  {log.notes && ` (Note: "${log.notes}")`}
                                </span>
                              )}
                            </div>

                            {!isReadonly && (
                              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                {activeLoggingSlot?.medicationId === med._id && activeLoggingSlot?.time === time ? (
                                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    <input
                                      type="text"
                                      placeholder="Add quick notes..."
                                      value={notes}
                                      onChange={(e) => setNotes(e.target.value)}
                                      style={{ padding: '0.3rem', borderRadius: '4px', border: '1px solid #ccc', fontSize: '0.85rem' }}
                                    />
                                    <button onClick={() => handleLogStatus(med._id, time, 'given')} style={{ padding: '0.3rem 0.6rem', backgroundColor: '#2ecc71', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.85rem' }}>Given</button>
                                    <button onClick={() => handleLogStatus(med._id, time, 'skipped')} style={{ padding: '0.3rem 0.6rem', backgroundColor: '#f39c12', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.85rem' }}>Skip</button>
                                    <button onClick={() => handleLogStatus(med._id, time, 'missed')} style={{ padding: '0.3rem 0.6rem', backgroundColor: '#e74c3c', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.85rem' }}>Missed</button>
                                    <button onClick={() => setActiveLoggingSlot(null)} style={{ padding: '0.3rem', border: 'none', background: 'none', cursor: 'pointer', color: '#7f8c8d' }}>✕</button>
                                  </div>
                                ) : (
                                  <>
                                    <button
                                      onClick={() => {
                                        setActiveLoggingSlot({ medicationId: med._id, time });
                                        setNotes(log?.notes || '');
                                      }}
                                      style={{
                                        padding: '0.4rem 0.8rem',
                                        backgroundColor: '#3498db',
                                        color: '#fff',
                                        border: 'none',
                                        borderRadius: '4px',
                                        cursor: 'pointer',
                                        fontSize: '0.85rem'
                                      }}
                                    >
                                      {log ? 'Update Log' : 'Log Status'}
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Schedule Tab */}
      {activeTab === 'schedule' && (
        <div style={{ display: 'grid', gridTemplateColumns: isPrimary ? '1.2fr 1fr' : '1fr', gap: '2rem' }}>
          
          {/* Active list */}
          <div style={{ backgroundColor: '#fff', padding: '1.5rem', borderRadius: '8px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
            <h3 style={{ marginTop: 0, borderBottom: '1px solid #eee', paddingBottom: '0.5rem', color: '#2c3e50' }}>Active Regimen Schedules</h3>
            {medications.length === 0 ? (
              <p style={{ color: '#7f8c8d', fontSize: '0.9rem' }}>No active medication schedules.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
                {medications.map(med => (
                  <div key={med._id} style={{ padding: '1rem', border: '1px solid #eee', borderRadius: '6px', position: 'relative' }}>
                    <h4 style={{ margin: '0 0 0.3rem 0', color: '#2c3e50' }}>{med.name}</h4>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#555' }}>
                      <strong>Dosage:</strong> {med.dosage} <br />
                      <strong>Times:</strong> {med.timesPerDay.join(', ')} <br />
                      <strong>Active Period:</strong> {new Date(med.startDate).toLocaleDateString()} to {new Date(med.endDate).toLocaleDateString()}
                    </p>
                    {isPrimary && (
                      <button
                        onClick={() => handleDeleteSchedule(med._id)}
                        style={{
                          position: 'absolute',
                          top: '1rem',
                          right: '1rem',
                          padding: '0.3rem 0.5rem',
                          backgroundColor: '#e74c3c',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '0.8rem'
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Form (Primary only) */}
          {isPrimary && (
            <div style={{ backgroundColor: '#fff', padding: '1.5rem', borderRadius: '8px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
              <h3 style={{ marginTop: 0, borderBottom: '1px solid #eee', paddingBottom: '0.5rem', color: '#2c3e50' }}>Schedule New Medication</h3>
              
              <form onSubmit={handleCreateSchedule} style={{ marginTop: '1rem' }}>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Medication Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Ibuprofen"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Dosage</label>
                  <input
                    type="text"
                    placeholder="e.g. 400mg"
                    value={dosage}
                    onChange={(e) => setDosage(e.target.value)}
                    required
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Daily Administration Times (comma-separated, 24hr format)</label>
                  <input
                    type="text"
                    placeholder="08:00, 14:00, 20:00"
                    value={timesString}
                    onChange={(e) => setTimesString(e.target.value)}
                    required
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                  />
                  <span style={{ fontSize: '0.75rem', color: '#7f8c8d' }}>Must match HH:MM. Example: "09:00, 21:00"</span>
                </div>

                <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Start Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      required
                      style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>End Date</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      required
                      style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  style={{
                    width: '100%',
                    padding: '0.7rem',
                    backgroundColor: '#2ecc71',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '4px',
                    fontWeight: 'bold',
                    cursor: 'pointer'
                  }}
                >
                  Create Schedule
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default Medication;
