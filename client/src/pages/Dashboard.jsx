import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../services/api';

function Dashboard() {
  const { circles, currentCircle, fetchCircles } = useAuth();
  const { socket, onlineUsers } = useSocket();
  
  // Onboarding states
  const [circleName, setCircleName] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientAge, setRecipientAge] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [conditions, setConditions] = useState('');
  const [allergies, setAllergies] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  const [createError, setCreateError] = useState('');
  const [joinError, setJoinError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Observations, Activities, & Summary states
  const [observations, setObservations] = useState([]);
  const [activities, setActivities] = useState([]);
  const [role, setRole] = useState('readonly');
  
  // Summary counts
  const [medCount, setMedCount] = useState(0);
  const [medLoggedCount, setMedLoggedCount] = useState(0);
  const [nextAppts, setNextAppts] = useState([]);

  // Form states for observation
  const [obsType, setObsType] = useState('general-note');
  const [obsContent, setObsContent] = useState('');
  const [obsSeverity, setObsSeverity] = useState(3);
  const [obsError, setObsError] = useState('');
  const [obsSuccess, setObsSuccess] = useState('');

  const getLocalDateString = (date) => {
    const month = '' + (date.getMonth() + 1);
    const day = '' + date.getDate();
    const year = date.getFullYear();
    return [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-');
  };

  useEffect(() => {
    if (currentCircle) {
      const currentUser = JSON.parse(localStorage.getItem('user'));
      const member = currentCircle.members.find(m => m.userId?._id === currentUser?.id || m.userId === currentUser?.id);
      if (member) {
        setRole(member.role);
      }
      fetchObservations();
      fetchActivities();
      fetchDashboardSummaries();
    }
  }, [currentCircle]);

  // Handle real-time socket events
  useEffect(() => {
    if (!socket) return;

    socket.on('activity:new', (newEvent) => {
      console.log('Real-time activity received:', newEvent);
      setActivities(prev => [newEvent, ...prev]);
      fetchDashboardSummaries(); // Re-trigger summaries to keep dashboard progress bars updated
    });

    socket.on('observation:added', (newObs) => {
      console.log('Real-time observation received:', newObs);
      setObservations(prev => [newObs, ...prev]);
    });

    socket.on('medication:logged', () => {
      fetchDashboardSummaries(); // Re-trigger counts
    });

    return () => {
      socket.off('activity:new');
      socket.off('observation:added');
      socket.off('medication:logged');
    };
  }, [socket]);

  const fetchObservations = async () => {
    if (!currentCircle) return;
    try {
      const res = await api.get(`/observations/${currentCircle._id}`);
      if (res.data.success) {
        setObservations(res.data.observations);
      }
    } catch (err) {
      console.error('Failed to fetch observations:', err);
    }
  };

  const fetchActivities = async () => {
    if (!currentCircle) return;
    try {
      const res = await api.get(`/circles/activity/${currentCircle._id}`);
      if (res.data.success) {
        setActivities(res.data.activities);
      }
    } catch (err) {
      console.error('Failed to fetch activities:', err);
    }
  };

  const fetchDashboardSummaries = async () => {
    if (!currentCircle) return;
    try {
      const todayStr = getLocalDateString(new Date());
      
      // Parallel requests for medications, logs, and appointments
      const [medsRes, logsRes, apptsRes] = await Promise.all([
        api.get(`/medications/${currentCircle._id}`),
        api.get(`/medications/log/${currentCircle._id}?date=${todayStr}`),
        api.get(`/appointments/${currentCircle._id}`)
      ]);

      if (medsRes.data.success && logsRes.data.success && apptsRes.data.success) {
        // Calculate active scheduled doses for today
        let totalDoses = 0;
        const today = new Date(todayStr);
        
        medsRes.data.medications.forEach(med => {
          const start = new Date(med.startDate);
          start.setHours(0,0,0,0);
          const end = new Date(med.endDate);
          end.setHours(23,59,59,999);
          if (today >= start && today <= end) {
            totalDoses += med.timesPerDay.length;
          }
        });

        setMedCount(totalDoses);
        setMedLoggedCount(logsRes.data.logs.length);

        // Get top 2 upcoming appointments
        const now = new Date();
        const upcoming = apptsRes.data.appointments
          .filter(a => new Date(a.dateTime) >= now)
          .slice(0, 2);
        setNextAppts(upcoming);
      }
    } catch (err) {
      console.error('Failed to fetch summaries:', err);
    }
  };

  const handleCreateCircle = async (e) => {
    e.preventDefault();
    setCreateError('');
    setSubmitting(true);

    try {
      const payload = {
        name: circleName,
        careRecipient: {
          name: recipientName,
          age: parseInt(recipientAge, 10),
          emergencyContact,
          conditions: conditions ? conditions.split(',').map(c => c.trim()) : [],
          allergies: allergies ? allergies.split(',').map(a => a.trim()) : []
        }
      };

      const res = await api.post('/circles', payload);
      if (res.data.success) {
        setCircleName('');
        setRecipientName('');
        setRecipientAge('');
        setEmergencyContact('');
        setConditions('');
        setAllergies('');
        await fetchCircles();
      }
    } catch (err) {
      setCreateError(err.response?.data?.error || 'Failed to create Care Circle');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinCircle = async (e) => {
    e.preventDefault();
    setJoinError('');
    setSubmitting(true);

    try {
      const res = await api.post('/circles/join', { inviteCode });
      if (res.data.success) {
        setInviteCode('');
        await fetchCircles();
      }
    } catch (err) {
      setJoinError(err.response?.data?.error || 'Failed to join Care Circle');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddObservation = async (e) => {
    e.preventDefault();
    setObsError('');
    setObsSuccess('');

    try {
      const payload = {
        careCircleId: currentCircle._id,
        type: obsType,
        content: obsContent,
        severity: obsType === 'symptom' ? obsSeverity : undefined
      };

      const res = await api.post('/observations', payload);
      if (res.data.success) {
        setObsSuccess('Observation added successfully!');
        setObsContent('');
        setObsType('general-note');
        setObsSeverity(3);
        fetchObservations(); 
      }
    } catch (err) {
      setObsError(err.response?.data?.error || 'Failed to add observation.');
    }
  };

  const handleDeleteObservation = async (obsId) => {
    if (!window.confirm('Are you sure you want to delete this observation log?')) {
      return;
    }
    try {
      const res = await api.delete(`/observations/${currentCircle._id}/${obsId}`);
      if (res.data.success) {
        fetchObservations();
      }
    } catch (err) {
      console.error('Failed to delete observation:', err);
    }
  };

  // Render Onboarding if user has no circles
  if (circles.length === 0) {
    return (
      <div style={{ maxWidth: '900px', margin: '2rem auto', fontFamily: 'sans-serif' }}>
        <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
          <h1 style={{ color: '#2c3e50', fontSize: '2.5rem', marginBottom: '0.5rem' }}>Welcome to CareConnect</h1>
          <p style={{ color: '#7f8c8d', fontSize: '1.1rem' }}>Coordinate care schedules, medication logs, and health statuses in real time.</p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3rem' }}>
          {/* Create Circle Panel */}
          <div style={{
            padding: '2.5rem',
            backgroundColor: '#fff',
            borderRadius: '8px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
            borderTop: '5px solid #3498db'
          }}>
            <h3 style={{ marginTop: 0, marginBottom: '1rem', color: '#2c3e50', fontSize: '1.4rem' }}>Create a new Care Circle</h3>
            <p style={{ color: '#7f8c8d', fontSize: '0.9rem', marginBottom: '1.5rem' }}>Start a private care management group for your loved one. You will be set as the Administrator.</p>

            {createError && (
              <div style={{ padding: '0.8rem', marginBottom: '1rem', backgroundColor: '#fde8e8', color: '#e74c3c', borderRadius: '4px', fontSize: '0.85rem' }}>
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateCircle}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Circle Name</label>
                <input
                  type="text"
                  placeholder="e.g. Grandma Doe's Care Circle"
                  value={circleName}
                  onChange={(e) => setCircleName(e.target.value)}
                  required
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                />
              </div>

              <h4 style={{ color: '#34495e', borderBottom: '1px solid #eee', paddingBottom: '0.3rem', margin: '1.5rem 0 1rem 0' }}>Care Recipient Details</h4>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Recipient Full Name</label>
                <input
                  type="text"
                  placeholder="e.g. Jane Doe"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  required
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Age</label>
                  <input
                    type="number"
                    placeholder="82"
                    value={recipientAge}
                    onChange={(e) => setRecipientAge(e.target.value)}
                    required
                    style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                  />
                </div>
                <div style={{ flex: 2 }}>
                  <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Emergency Contact Number</label>
                  <input
                    type="text"
                    placeholder="e.g. 555-0199"
                    value={emergencyContact}
                    onChange={(e) => setEmergencyContact(e.target.value)}
                    required
                    style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Medical Conditions (comma-separated)</label>
                <input
                  type="text"
                  placeholder="e.g. Hypertension, Mild Dementia"
                  value={conditions}
                  onChange={(e) => setConditions(e.target.value)}
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ marginBottom: '1.5rem' }}>
                <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Allergies (comma-separated)</label>
                <input
                  type="text"
                  placeholder="e.g. Penicillin, Peanuts"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  backgroundColor: '#3498db',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  fontWeight: 'bold',
                  cursor: 'pointer'
                }}
              >
                {submitting ? 'Creating...' : 'Create Care Circle'}
              </button>
            </form>
          </div>

          {/* Join Circle Panel */}
          <div style={{
            padding: '2.5rem',
            backgroundColor: '#fff',
            borderRadius: '8px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
            borderTop: '5px solid #2ecc71',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between'
          }}>
            <div>
              <h3 style={{ marginTop: 0, marginBottom: '1rem', color: '#2c3e50', fontSize: '1.4rem' }}>Join an existing Circle</h3>
              <p style={{ color: '#7f8c8d', fontSize: '0.9rem', marginBottom: '1.5rem' }}>Have an invite code from another caregiver? Enter it here to join their circle as a Caregiver.</p>

              {joinError && (
                <div style={{ padding: '0.8rem', marginBottom: '1rem', backgroundColor: '#fde8e8', color: '#e74c3c', borderRadius: '4px', fontSize: '0.85rem' }}>
                  {joinError}
                </div>
              )}

              <form onSubmit={handleJoinCircle}>
                <div style={{ marginBottom: '1.5rem' }}>
                  <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.85rem' }}>Invite Code</label>
                  <input
                    type="text"
                    placeholder="e.g. CC-X89J4L"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    required
                    style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box', fontSize: '1.1rem', letterSpacing: '2px', textAlign: 'center' }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    width: '100%',
                    padding: '0.75rem',
                    backgroundColor: '#2ecc71',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '4px',
                    fontWeight: 'bold',
                    cursor: 'pointer'
                  }}
                >
                  {submitting ? 'Joining...' : 'Join Circle'}
                </button>
              </form>
            </div>
            
            <div style={{
              marginTop: '2rem',
              padding: '1rem',
              backgroundColor: '#f8f9fa',
              borderRadius: '4px',
              borderLeft: '4px solid #f1c40f',
              fontSize: '0.85rem',
              color: '#555'
            }}>
              <strong>Quick Tip:</strong> An administrator ('primary') can find the Invite Code displayed directly on their dashboard after creating a circle.
            </div>
          </div>
        </div>
      </div>
    );
  }

  // If we have circles, render the current circle dashboard info
  const circle = currentCircle;
  if (!circle) return <div>Loading circle information...</div>;

  const isReadonly = role === 'readonly';

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto', fontFamily: 'sans-serif' }}>
      
      {/* Circle Title Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '1.5rem',
        paddingBottom: '1rem',
        borderBottom: '2px solid #ecf0f1'
      }}>
        <div>
          <h1 style={{ color: '#2c3e50', margin: 0 }}>{circle.name}</h1>
          <p style={{ color: '#7f8c8d', margin: '0.2rem 0 0 0' }}>Dashboard Overview</p>
        </div>
        <div style={{
          backgroundColor: '#e8f4fd',
          border: '1px dashed #3498db',
          padding: '0.6rem 1rem',
          borderRadius: '4px',
          textAlign: 'right'
        }}>
          <span style={{ fontSize: '0.8rem', color: '#7f8c8d', display: 'block' }}>Invite Code for Caregivers:</span>
          <strong style={{ fontSize: '1.2rem', color: '#2980b9', letterSpacing: '1px' }}>{circle.inviteCode}</strong>
        </div>
      </div>

      {/* Daily Metrics Summary Row */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '2rem',
        marginBottom: '2rem'
      }}>
        {/* Medication checklist progress card */}
        <div style={{
          backgroundColor: '#fff',
          padding: '1.5rem',
          borderRadius: '8px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
          borderLeft: '5px solid #2ecc71',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div>
            <h4 style={{ margin: '0 0 0.5rem 0', color: '#2c3e50' }}>Today's Medications</h4>
            <span style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#2ecc71' }}>
              {medLoggedCount} / {medCount} Doses
            </span>
            <span style={{ display: 'block', fontSize: '0.8rem', color: '#7f8c8d', marginTop: '0.2rem' }}>
              Checked off by caregivers
            </span>
          </div>
          <div style={{
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            backgroundColor: '#eafaf1',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '1.8rem'
          }}>
            💊
          </div>
        </div>

        {/* Next Appointment summary card */}
        <div style={{
          backgroundColor: '#fff',
          padding: '1.5rem',
          borderRadius: '8px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
          borderLeft: '5px solid #3498db',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{ flex: 1, paddingRight: '1rem' }}>
            <h4 style={{ margin: '0 0 0.5rem 0', color: '#2c3e50' }}>Next Appointment</h4>
            {nextAppts.length > 0 ? (
              <div>
                <strong style={{ fontSize: '1.05rem', color: '#2980b9', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {nextAppts[0].title}
                </strong>
                <span style={{ display: 'block', fontSize: '0.8rem', color: '#555', marginTop: '0.2rem' }}>
                  {new Date(nextAppts[0].dateTime).toLocaleDateString()} at {new Date(nextAppts[0].dateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ) : (
              <span style={{ color: '#95a5a6', fontSize: '0.9rem', fontStyle: 'italic' }}>
                No upcoming visits scheduled
              </span>
            )}
          </div>
          <div style={{
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            backgroundColor: '#ebf5fb',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '1.8rem'
          }}>
            🗓
          </div>
        </div>
      </div>

      {/* Main Layout Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '2rem' }}>
        
        {/* Left Column: Profile & Observations */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          
          {/* Recipient Profile Details */}
          <div style={{
            backgroundColor: '#fff',
            padding: '2rem',
            borderRadius: '8px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
          }}>
            <h3 style={{ marginTop: 0, borderBottom: '1px solid #eee', paddingBottom: '0.5rem', color: '#2c3e50' }}>
              Care Recipient Profile
            </h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '1rem' }}>
              <tbody>
                <tr>
                  <td style={{ padding: '0.8rem 0', fontWeight: 'bold', color: '#7f8c8d', width: '35%' }}>Full Name:</td>
                  <td style={{ padding: '0.8rem 0', color: '#2c3e50', fontSize: '1.1rem', fontWeight: 'bold' }}>
                    {circle.careRecipient.name}
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: '0.8rem 0', fontWeight: 'bold', color: '#7f8c8d' }}>Age:</td>
                  <td style={{ padding: '0.8rem 0', color: '#2c3e50' }}>{circle.careRecipient.age} years old</td>
                </tr>
                <tr>
                  <td style={{ padding: '0.8rem 0', fontWeight: 'bold', color: '#7f8c8d' }}>Emergency Contact:</td>
                  <td style={{ padding: '0.8rem 0', color: '#e74c3c', fontWeight: 'bold' }}>
                    {circle.careRecipient.emergencyContact}
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: '0.8rem 0', fontWeight: 'bold', color: '#7f8c8d', verticalAlign: 'top' }}>Medical Conditions:</td>
                  <td style={{ padding: '0.8rem 0' }}>
                    {circle.careRecipient.conditions?.length > 0 ? (
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        {circle.careRecipient.conditions.map((c, i) => (
                          <span key={i} style={{ padding: '0.2rem 0.5rem', backgroundColor: '#e8f4fd', color: '#2980b9', borderRadius: '4px', fontSize: '0.85rem' }}>{c}</span>
                        ))}
                      </div>
                    ) : (
                      <span style={{ color: '#bdc3c7', fontStyle: 'italic' }}>None listed</span>
                    )}
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: '0.8rem 0', fontWeight: 'bold', color: '#7f8c8d', verticalAlign: 'top' }}>Allergies:</td>
                  <td style={{ padding: '0.8rem 0' }}>
                    {circle.careRecipient.allergies?.length > 0 ? (
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        {circle.careRecipient.allergies.map((a, i) => (
                          <span key={i} style={{ padding: '0.2rem 0.5rem', backgroundColor: '#fde8e8', color: '#c0392b', borderRadius: '4px', fontSize: '0.85rem' }}>{a}</span>
                        ))}
                      </div>
                    ) : (
                      <span style={{ color: '#bdc3c7', fontStyle: 'italic' }}>None listed</span>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Observations, Handoffs, and Symptoms Feed */}
          <div style={{
            backgroundColor: '#fff',
            padding: '2rem',
            borderRadius: '8px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
          }}>
            <h3 style={{ marginTop: 0, borderBottom: '1px solid #eee', paddingBottom: '0.5rem', color: '#2c3e50' }}>
              Observations & Shift Handoffs
            </h3>

            {/* Post Observation Form (Primary & Caregivers) */}
            {!isReadonly && (
              <div style={{
                backgroundColor: '#f8f9fa',
                padding: '1.2rem',
                borderRadius: '6px',
                marginBottom: '1.5rem',
                marginTop: '1rem',
                border: '1px solid #e9ecef'
              }}>
                <h4 style={{ margin: '0 0 1rem 0', color: '#34495e' }}>Log Daily Observation / Shift Handoff</h4>
                {obsError && <div style={{ color: '#e74c3c', fontSize: '0.85rem', marginBottom: '0.5rem' }}>{obsError}</div>}
                {obsSuccess && <div style={{ color: '#2ecc71', fontSize: '0.85rem', marginBottom: '0.5rem' }}>{obsSuccess}</div>}
                
                <form onSubmit={handleAddObservation}>
                  <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '0.3rem' }}>Type</label>
                      <select
                        value={obsType}
                        onChange={(e) => setObsType(e.target.value)}
                        style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc' }}
                      >
                        <option value="general-note">General Note</option>
                        <option value="symptom">Symptom Log</option>
                        <option value="shift-handoff">Shift Handoff Note</option>
                      </select>
                    </div>

                    {obsType === 'symptom' && (
                      <div style={{ flex: 1 }}>
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '0.3rem' }}>Severity (1-5)</label>
                        <select
                          value={obsSeverity}
                          onChange={(e) => setObsSeverity(parseInt(e.target.value, 10))}
                          style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc' }}
                        >
                          <option value="1">1 - Mild / Unnoticeable</option>
                          <option value="2">2 - Moderate</option>
                          <option value="3">3 - Distressing</option>
                          <option value="4">4 - Severe</option>
                          <option value="5">5 - Critical / Emergency</option>
                        </select>
                      </div>
                    )}
                  </div>

                  <div style={{ marginBottom: '1rem' }}>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '0.3rem' }}>Observation Description</label>
                    <textarea
                      placeholder={obsType === 'shift-handoff' ? "e.g., Mom slept from 2-4pm, ate beef soup, checked glucose which was 120." : "e.g., Complained of mild knee pain, sat in wheelchair..."}
                      value={obsContent}
                      onChange={(e) => setObsContent(e.target.value)}
                      required
                      rows="3"
                      style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box', fontFamily: 'sans-serif' }}
                    />
                  </div>

                  <button
                    type="submit"
                    style={{
                      padding: '0.5rem 1rem',
                      backgroundColor: '#34495e',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '4px',
                      fontWeight: 'bold',
                      cursor: 'pointer'
                    }}
                  >
                    Post Observation
                  </button>
                </form>
              </div>
            )}

            {/* Observations History List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
              {observations.length === 0 ? (
                <p style={{ color: '#95a5a6', fontStyle: 'italic' }}>No observation logs recorded yet.</p>
              ) : (
                observations.map(obs => (
                  <div key={obs._id} style={{
                    padding: '1rem',
                    borderRadius: '6px',
                    border: '1px solid #eee',
                    backgroundColor: obs.type === 'symptom' ? '#fdf2f2' : obs.type === 'shift-handoff' ? '#fffaf0' : '#fcfcfc',
                    position: 'relative'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                      <div>
                        <span style={{
                          padding: '0.2rem 0.5rem',
                          borderRadius: '4px',
                          fontSize: '0.75rem',
                          fontWeight: 'bold',
                          color: '#fff',
                          backgroundColor: obs.type === 'symptom' ? '#e74c3c' : obs.type === 'shift-handoff' ? '#f39c12' : '#7f8c8d',
                          marginRight: '0.5rem'
                        }}>
                          {obs.type.replace('-', ' ').toUpperCase()}
                        </span>
                        
                        {obs.type === 'symptom' && obs.severity && (
                          <span style={{ fontSize: '0.8rem', color: '#c0392b', fontWeight: 'bold' }}>
                            (Severity: {obs.severity}/5)
                          </span>
                        )}
                      </div>
                      
                      {!isReadonly && (
                        <button
                          onClick={() => handleDeleteObservation(obs._id)}
                          style={{ border: 'none', background: 'none', color: '#bdc3c7', cursor: 'pointer', fontSize: '0.9rem' }}
                          title="Delete log"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    <p style={{ margin: '0 0 0.5rem 0', color: '#2c3e50', fontSize: '0.95rem', lineHeight: '1.4rem' }}>{obs.content}</p>
                    
                    <div style={{ fontSize: '0.8rem', color: '#7f8c8d' }}>
                      Logged by <strong>{obs.createdBy?.name || 'Caregiver'}</strong> on {new Date(obs.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Circle Members & Live Feed */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          
          {/* Circle Members Panel */}
          <div style={{
            backgroundColor: '#fff',
            padding: '2rem',
            borderRadius: '8px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
          }}>
            <h3 style={{ marginTop: 0, borderBottom: '1px solid #eee', paddingBottom: '0.5rem', color: '#2c3e50' }}>
              Care Circle Members
            </h3>
            <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {circle.members?.map((member, index) => {
                const memberId = member.userId?._id || member.userId;
                const isOnline = onlineUsers.includes(memberId?.toString());

                return (
                  <div key={index} style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.5rem 0',
                    borderBottom: index < circle.members.length - 1 ? '1px solid #f8f9fa' : 'none'
                  }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <strong style={{ color: '#2c3e50' }}>{member.userId?.name || 'Caregiver'}</strong>
                        <span 
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            backgroundColor: isOnline ? '#2ecc71' : '#bdc3c7',
                            display: 'inline-block'
                          }} 
                          title={isOnline ? 'Online' : 'Offline'}
                        />
                      </div>
                      <span style={{ fontSize: '0.8rem', color: '#7f8c8d' }}>{member.userId?.email}</span>
                    </div>
                    <span style={{
                      padding: '0.2rem 0.6rem',
                      fontSize: '0.75rem',
                      borderRadius: '12px',
                      fontWeight: 'bold',
                      backgroundColor: member.role === 'primary' ? '#f1c40f' : member.role === 'caregiver' ? '#3498db' : '#95a5a6',
                      color: '#fff'
                    }}>
                      {member.role.toUpperCase()}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Activity Feed Panel */}
          <div style={{
            backgroundColor: '#fff',
            padding: '2rem',
            borderRadius: '8px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
            maxHeight: '500px',
            overflowY: 'auto'
          }}>
            <h3 style={{ marginTop: 0, borderBottom: '1px solid #eee', paddingBottom: '0.5rem', color: '#2c3e50', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              ⚡ Live Care Feed
            </h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
              {activities.length === 0 ? (
                <p style={{ color: '#95a5a6', fontStyle: 'italic', fontSize: '0.9rem' }}>No recent care activities.</p>
              ) : (
                activities.map(act => {
                  const isAlert = act.actionType === 'medication_alert';
                  return (
                    <div key={act._id} style={{
                      padding: '0.8rem',
                      borderRadius: '6px',
                      borderLeft: isAlert ? '4px solid #e74c3c' : '4px solid #2ecc71',
                      backgroundColor: isAlert ? '#fdf2f2' : '#f8f9fa',
                      fontSize: '0.85rem'
                    }}>
                      <div style={{ color: '#2c3e50', fontWeight: '500', marginBottom: '0.2rem' }}>
                        {act.description}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#95a5a6' }}>
                        {new Date(act.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {new Date(act.timestamp).toLocaleDateString()}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

export default Dashboard;
