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
      fetchDashboardSummaries();
    });

    socket.on('observation:added', (newObs) => {
      console.log('Real-time observation received:', newObs);
      setObservations(prev => [newObs, ...prev]);
    });

    socket.on('medication:logged', () => {
      fetchDashboardSummaries();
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
      
      const [medsRes, logsRes, apptsRes] = await Promise.all([
        api.get(`/medications/${currentCircle._id}`),
        api.get(`/medications/log/${currentCircle._id}?date=${todayStr}`),
        api.get(`/appointments/${currentCircle._id}`)
      ]);

      if (medsRes.data.success && logsRes.data.success && apptsRes.data.success) {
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
      <div style={{ maxWidth: '900px', margin: '3rem auto', padding: '0 1rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
          <h1 style={{ color: 'var(--color-primary)', fontSize: '2.6rem', fontWeight: '800', marginBottom: '0.6rem', letterSpacing: '-1px' }}>Welcome to CareConnect</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '1.1rem', maxWidth: '600px', margin: '0 auto' }}>Coordinate schedules, daily medication checks, and symptom diary notes together in real-time.</p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2.5rem' }} className="grid-desktop-2">
          {/* Create Circle Panel */}
          <div className="care-card" style={{ borderTop: '6px solid var(--color-primary)' }}>
            <h3 style={{ marginBottom: '0.8rem', color: 'var(--color-primary)', fontSize: '1.4rem', fontWeight: '700' }}>Create a Care Circle</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.8rem', lineHeight: '1.4rem' }}>Setup a private care coordinator space for your family member. You will be assigned as the Primary Administrator.</p>

            {createError && (
              <div style={{ padding: '0.8rem', marginBottom: '1.2rem', backgroundColor: 'var(--status-red-light)', color: 'var(--status-red)', borderRadius: 'var(--radius-sm)', fontSize: '0.85rem', fontWeight: '600', border: '1px solid rgba(201,74,41,0.2)' }}>
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateCircle}>
              <div style={{ marginBottom: '1.2rem' }}>
                <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: '700', fontSize: '0.85rem', color: 'var(--text-main)' }}>Circle Name</label>
                <input
                  type="text"
                  placeholder="e.g. Grandma Doe's Care Circle"
                  value={circleName}
                  onChange={(e) => setCircleName(e.target.value)}
                  required
                  style={{ width: '100%' }}
                />
              </div>

              <h4 style={{ color: 'var(--color-primary)', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem', margin: '2rem 0 1.2rem 0', fontWeight: '700' }}>Care Recipient Details</h4>

              <div style={{ marginBottom: '1.2rem' }}>
                <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: '700', fontSize: '0.85rem', color: 'var(--text-main)' }}>Full Name</label>
                <input
                  type="text"
                  placeholder="e.g. Jane Doe"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  required
                  style={{ width: '100%' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '1.2rem', marginBottom: '1.2rem' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: '700', fontSize: '0.85rem', color: 'var(--text-main)' }}>Age</label>
                  <input
                    type="number"
                    placeholder="82"
                    value={recipientAge}
                    onChange={(e) => setRecipientAge(e.target.value)}
                    required
                    style={{ width: '100%' }}
                  />
                </div>
                <div style={{ flex: 2 }}>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: '700', fontSize: '0.85rem', color: 'var(--text-main)' }}>Emergency Contact</label>
                  <input
                    type="text"
                    placeholder="e.g. 555-0199"
                    value={emergencyContact}
                    onChange={(e) => setEmergencyContact(e.target.value)}
                    required
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '1.2rem' }}>
                <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: '700', fontSize: '0.85rem', color: 'var(--text-main)' }}>Medical Conditions (comma-separated)</label>
                <input
                  type="text"
                  placeholder="e.g. Hypertension, Dementia"
                  value={conditions}
                  onChange={(e) => setConditions(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>

              <div style={{ marginBottom: '1.8rem' }}>
                <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: '700', fontSize: '0.85rem', color: 'var(--text-main)' }}>Allergies (comma-separated)</label>
                <input
                  type="text"
                  placeholder="e.g. Penicillin, Peanuts"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-primary"
                style={{ width: '100%' }}
              >
                {submitting ? 'Creating...' : 'Create Care Circle'}
              </button>
            </form>
          </div>

          {/* Join Circle Panel */}
          <div className="care-card" style={{ borderTop: '6px solid var(--color-secondary)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div>
              <h3 style={{ marginBottom: '0.8rem', color: 'var(--color-secondary)', fontSize: '1.4rem', fontWeight: '700' }}>Join a Circle</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.8rem', lineHeight: '1.4rem' }}>Have an invite code from another family member? Enter it here to join their circle as a Caregiver.</p>

              {joinError && (
                <div style={{ padding: '0.8rem', marginBottom: '1.2rem', backgroundColor: 'var(--status-red-light)', color: 'var(--status-red)', borderRadius: 'var(--radius-sm)', fontSize: '0.85rem', fontWeight: '600', border: '1px solid rgba(201,74,41,0.2)' }}>
                  {joinError}
                </div>
              )}

              <form onSubmit={handleJoinCircle}>
                <div style={{ marginBottom: '1.8rem' }}>
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: '700', fontSize: '0.85rem', color: 'var(--text-main)' }}>Invite Code</label>
                  <input
                    type="text"
                    placeholder="e.g. CC-X89J4L"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    required
                    style={{ width: '100%', fontSize: '1.2rem', letterSpacing: '2px', textAlign: 'center', fontWeight: '700' }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-secondary"
                  style={{ width: '100%' }}
                >
                  {submitting ? 'Joining...' : 'Join Circle'}
                </button>
              </form>
            </div>
            
            <div style={{
              marginTop: '2rem',
              padding: '1.2rem',
              backgroundColor: 'var(--status-yellow-light)',
              borderRadius: 'var(--radius-md)',
              borderLeft: '4px solid var(--status-yellow)',
              fontSize: '0.85rem',
              color: 'var(--text-main)',
              lineHeight: '1.3rem'
            }}>
              <strong>Quick Tip:</strong> Invite codes are displayed directly at the top of the dashboard for circles you belong to.
            </div>
          </div>
        </div>
      </div>
    );
  }

  const circle = currentCircle;
  if (!circle) return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading circle profile...</div>;

  const isReadonly = role === 'readonly';

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '1rem' }}>
      
      {/* Circle Title Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '2rem',
        paddingBottom: '1.2rem',
        borderBottom: '2px solid var(--border-color)',
        flexWrap: 'wrap',
        gap: '1rem'
      }}>
        <div>
          <h1 style={{ color: 'var(--color-primary)', fontSize: '2.2rem', fontWeight: '800', margin: 0, letterSpacing: '-0.5px' }}>{circle.name}</h1>
          <p style={{ color: 'var(--text-muted)', margin: '0.2rem 0 0 0', fontSize: '0.95rem' }}>Active Care Center Coordination</p>
        </div>
        <div style={{
          backgroundColor: 'var(--color-primary-light)',
          border: '1px dashed var(--color-primary)',
          padding: '0.6rem 1.2rem',
          borderRadius: 'var(--radius-md)',
          textAlign: 'right'
        }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--color-primary)', fontWeight: '700', textTransform: 'uppercase', display: 'block', marginBottom: '2px' }}>Caregiver Invite Code:</span>
          <strong style={{ fontSize: '1.25rem', color: 'var(--color-primary)', letterSpacing: '1px', fontWeight: '800' }}>{circle.inviteCode}</strong>
        </div>
      </div>

      {/* Daily Metrics Summary Row */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '1.5rem',
        marginBottom: '2rem'
      }} className="grid-desktop-2">
        
        {/* Medication checklist progress card */}
        <div className="care-card" style={{
          borderLeft: '6px solid var(--status-green)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '1.25rem 1.5rem'
        }}>
          <div>
            <h4 style={{ margin: '0 0 0.4rem 0', color: 'var(--text-muted)', fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: '700' }}>Today's Medications</h4>
            <span style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--status-green)' }}>
              {medLoggedCount} / {medCount} Doses
            </span>
            <span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
              Checked off by circle caregivers
            </span>
          </div>
          <div style={{
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            backgroundColor: 'var(--status-green-light)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '1.6rem'
          }}>
            💊
          </div>
        </div>

        {/* Next Appointment summary card */}
        <div className="care-card" style={{
          borderLeft: '6px solid var(--status-blue)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '1.25rem 1.5rem'
        }}>
          <div style={{ flex: 1, paddingRight: '1rem' }}>
            <h4 style={{ margin: '0 0 0.4rem 0', color: 'var(--text-muted)', fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: '700' }}>Next Appointment</h4>
            {nextAppts.length > 0 ? (
              <div>
                <strong style={{ fontSize: '1.1rem', color: 'var(--status-blue)', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: '700' }}>
                  {nextAppts[0].title}
                </strong>
                <span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                  {new Date(nextAppts[0].dateTime).toLocaleDateString()} at {new Date(nextAppts[0].dateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ) : (
              <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontStyle: 'italic', display: 'block', marginTop: '0.4rem' }}>
                No upcoming visits scheduled
              </span>
            )}
          </div>
          <div style={{
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            backgroundColor: 'var(--status-blue-light)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '1.6rem'
          }}>
            🗓
          </div>
        </div>
      </div>

      {/* Main Layout Grid */}
      <div className="grid-desktop-2">
        
        {/* Left Column: Profile & Observations */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          
          {/* Recipient Profile Details */}
          <div className="care-card">
            <h3 style={{ borderBottom: '2px solid var(--border-color)', paddingBottom: '0.8rem', color: 'var(--color-primary)', fontWeight: '700', fontSize: '1.25rem', marginBottom: '1rem' }}>
              Care Recipient Profile
            </h3>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '1rem 0', fontWeight: '700', color: 'var(--text-muted)', width: '35%', fontSize: '0.9rem' }}>Full Name:</td>
                  <td style={{ padding: '1rem 0', color: 'var(--text-main)', fontSize: '1.1rem', fontWeight: '800' }}>
                    {circle.careRecipient.name}
                  </td>
                </tr>
                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '1rem 0', fontWeight: '700', color: 'var(--text-muted)', fontSize: '0.9rem' }}>Age:</td>
                  <td style={{ padding: '1rem 0', color: 'var(--text-main)', fontSize: '0.95rem', fontWeight: '600' }}>{circle.careRecipient.age} years old</td>
                </tr>
                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '1rem 0', fontWeight: '700', color: 'var(--text-muted)', fontSize: '0.9rem' }}>Emergency Contact:</td>
                  <td style={{ padding: '1rem 0', color: 'var(--status-red)', fontWeight: '800', fontSize: '0.95rem' }}>
                    {circle.careRecipient.emergencyContact}
                  </td>
                </tr>
                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '1rem 0', fontWeight: '700', color: 'var(--text-muted)', verticalAlign: 'top', fontSize: '0.9rem' }}>Medical Conditions:</td>
                  <td style={{ padding: '0.8rem 0' }}>
                    {circle.careRecipient.conditions?.length > 0 ? (
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        {circle.careRecipient.conditions.map((c, i) => (
                          <span key={i} style={{ padding: '0.25rem 0.6rem', backgroundColor: 'var(--color-primary-light)', color: 'var(--color-primary)', borderRadius: 'var(--radius-sm)', fontSize: '0.8rem', fontWeight: '600' }}>{c}</span>
                        ))}
                      </div>
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.85rem' }}>None listed</span>
                    )}
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: '1rem 0', fontWeight: '700', color: 'var(--text-muted)', verticalAlign: 'top', fontSize: '0.9rem' }}>Allergies:</td>
                  <td style={{ padding: '0.8rem 0' }}>
                    {circle.careRecipient.allergies?.length > 0 ? (
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        {circle.careRecipient.allergies.map((a, i) => (
                          <span key={i} style={{ padding: '0.25rem 0.6rem', backgroundColor: 'var(--status-red-light)', color: 'var(--status-red)', borderRadius: 'var(--radius-sm)', fontSize: '0.8rem', fontWeight: '600' }}>{a}</span>
                        ))}
                      </div>
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.85rem' }}>None listed</span>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Observations, Handoffs, and Symptoms Feed */}
          <div className="care-card">
            <h3 style={{ borderBottom: '2px solid var(--border-color)', paddingBottom: '0.8rem', color: 'var(--color-primary)', fontWeight: '700', fontSize: '1.25rem', marginBottom: '1.2rem' }}>
              Observations & Shift Handoffs
            </h3>

            {/* Post Observation Form (Primary & Caregivers) */}
            {!isReadonly && (
              <div style={{
                backgroundColor: 'var(--bg-main)',
                padding: '1.2rem',
                borderRadius: 'var(--radius-md)',
                marginBottom: '1.5rem',
                border: '1px solid var(--border-color)'
              }}>
                <h4 style={{ margin: '0 0 1rem 0', color: 'var(--color-primary)', fontWeight: '700', fontSize: '0.95rem' }}>Log Observation / Handoff Sheet</h4>
                {obsError && <div style={{ color: 'var(--status-red)', fontSize: '0.85rem', marginBottom: '0.5rem', fontWeight: '600' }}>{obsError}</div>}
                {obsSuccess && <div style={{ color: 'var(--status-green)', fontSize: '0.85rem', marginBottom: '0.5rem', fontWeight: '600' }}>{obsSuccess}</div>}
                
                <form onSubmit={handleAddObservation}>
                  <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: '150px' }}>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.3rem', color: 'var(--text-main)' }}>Log Type</label>
                      <select
                        value={obsType}
                        onChange={(e) => setObsType(e.target.value)}
                        style={{ width: '100%' }}
                      >
                        <option value="general-note">General Observation</option>
                        <option value="symptom">Symptom Log</option>
                        <option value="shift-handoff">Shift Handoff Note</option>
                      </select>
                    </div>

                    {obsType === 'symptom' && (
                      <div style={{ flex: 1, minWidth: '150px' }}>
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.3rem', color: 'var(--text-main)' }}>Severity Scale</label>
                        <select
                          value={obsSeverity}
                          onChange={(e) => setObsSeverity(parseInt(e.target.value, 10))}
                          style={{ width: '100%' }}
                        >
                          <option value="1">1 - Mild / Unnoticeable</option>
                          <option value="2">2 - Moderate</option>
                          <option value="3">3 - Distressing</option>
                          <option value="4">4 - Severe</option>
                          <option value="5">5 - Critical / Alert</option>
                        </select>
                      </div>
                    )}
                  </div>

                  <div style={{ marginBottom: '1.2rem' }}>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.3rem', color: 'var(--text-main)' }}>Log Summary Details</label>
                    <textarea
                      placeholder={obsType === 'shift-handoff' ? "e.g., Jane slept comfortably, ate lunch fully. Administered 14:00 dose. Checked glucose: 110." : "e.g., Complained of dry cough after taking morning pill..."}
                      value={obsContent}
                      onChange={(e) => setObsContent(e.target.value)}
                      required
                      rows="3"
                      style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'var(--font-body)', fontSize: '0.9rem', resize: 'vertical' }}
                    />
                  </div>

                  <button
                    type="submit"
                    className="btn-primary"
                    style={{ padding: '0.5rem 1.2rem', fontSize: '0.9rem' }}
                  >
                    Post Observation
                  </button>
                </form>
              </div>
            )}

            {/* Observations History List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
              {observations.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.9rem' }}>No logs recorded in this circle yet.</p>
              ) : (
                observations.map(obs => (
                  <div key={obs._id} style={{
                    padding: '1.1rem',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-color)',
                    backgroundColor: obs.type === 'symptom' ? 'var(--status-red-light)' : obs.type === 'shift-handoff' ? 'var(--status-yellow-light)' : 'var(--bg-main)',
                    borderLeft: obs.type === 'symptom' ? '5px solid var(--status-red)' : obs.type === 'shift-handoff' ? '5px solid var(--status-yellow)' : '5px solid var(--status-blue)',
                    position: 'relative'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
                      <div>
                        <span style={{
                          padding: '0.25rem 0.6rem',
                          borderRadius: 'var(--radius-sm)',
                          fontSize: '0.7rem',
                          fontWeight: '700',
                          color: '#fff',
                          backgroundColor: obs.type === 'symptom' ? 'var(--status-red)' : obs.type === 'shift-handoff' ? 'var(--status-yellow)' : 'var(--status-blue)',
                          marginRight: '0.6rem',
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px'
                        }}>
                          {obs.type.replace('-', ' ')}
                        </span>
                        
                        {obs.type === 'symptom' && obs.severity && (
                          <span style={{ fontSize: '0.8rem', color: 'var(--status-red)', fontWeight: '700' }}>
                            (Severity: {obs.severity}/5)
                          </span>
                        )}
                      </div>
                      
                      {!isReadonly && (
                        <button
                          onClick={() => handleDeleteObservation(obs._id)}
                          style={{ border: 'none', background: 'none', color: '#B3AAA6', cursor: 'pointer', fontSize: '0.95rem', transition: 'color 0.2s ease' }}
                          onMouseEnter={(e) => e.target.style.color = 'var(--status-red)'}
                          onMouseLeave={(e) => e.target.style.color = '#B3AAA6'}
                          title="Delete log"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    <p style={{ margin: '0 0 0.6rem 0', color: 'var(--text-main)', fontSize: '0.95rem', lineHeight: '1.45rem', whiteSpace: 'pre-line' }}>{obs.content}</p>
                    
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                      <span>By <strong>{obs.createdBy?.name || 'Caregiver'}</strong></span>
                      <span>{new Date(obs.createdAt).toLocaleString()}</span>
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
          <div className="care-card">
            <h3 style={{ borderBottom: '2px solid var(--border-color)', paddingBottom: '0.8rem', color: 'var(--color-primary)', fontWeight: '700', fontSize: '1.25rem', marginBottom: '1rem' }}>
              Care Circle Members
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {circle.members?.map((member, index) => {
                const memberId = member.userId?._id || member.userId;
                const isOnline = onlineUsers.includes(memberId?.toString());

                return (
                  <div key={index} style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingBottom: '0.8rem',
                    borderBottom: index < circle.members.length - 1 ? '1px solid var(--border-color)' : 'none'
                  }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <strong style={{ color: 'var(--text-main)', fontSize: '0.95rem' }}>{member.userId?.name || 'Caregiver'}</strong>
                        {isOnline ? (
                          <span className="pulse-dot" title="Online" />
                        ) : (
                          <span 
                            style={{
                              width: '8px',
                              height: '8px',
                              borderRadius: '50%',
                              backgroundColor: 'var(--status-neutral)',
                              opacity: 0.5,
                              display: 'inline-block'
                            }} 
                            title="Offline"
                          />
                        )}
                      </div>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{member.userId?.email}</span>
                    </div>
                    <span 
                      className="badge-role" 
                      style={{
                        backgroundColor: member.role === 'primary' ? 'var(--status-yellow-light)' : member.role === 'caregiver' ? 'var(--status-blue-light)' : 'var(--status-neutral-light)',
                        color: member.role === 'primary' ? 'var(--status-yellow)' : member.role === 'caregiver' ? 'var(--status-blue)' : 'var(--status-neutral)',
                        border: member.role === 'primary' ? '1px solid rgba(209,144,32,0.2)' : member.role === 'caregiver' ? '1px solid rgba(74,111,138,0.2)' : '1px solid rgba(140,146,172,0.2)'
                      }}
                    >
                      {member.role}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Activity Feed Panel */}
          <div className="care-card" style={{ maxHeight: '550px', overflowY: 'auto' }}>
            <h3 style={{ borderBottom: '2px solid var(--border-color)', paddingBottom: '0.8rem', color: 'var(--color-primary)', fontWeight: '700', fontSize: '1.25rem', marginBottom: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              ⚡ Live Care Feed
            </h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem', position: 'relative', paddingLeft: '1rem', borderLeft: '2px solid var(--border-color)' }}>
              {activities.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.85rem' }}>No recent logs.</p>
              ) : (
                activities.map(act => {
                  const isAlert = act.actionType === 'medication_alert';
                  return (
                    <div key={act._id} style={{ position: 'relative' }}>
                      {/* Timeline dot placement */}
                      <span style={{
                        position: 'absolute',
                        left: '-21px',
                        top: '4px',
                        width: '10px',
                        height: '10px',
                        borderRadius: '50%',
                        backgroundColor: isAlert ? 'var(--status-red)' : 'var(--status-green)',
                        border: '2px solid #fff'
                      }} />
                      
                      <div style={{
                        padding: '0.8rem 1rem',
                        borderRadius: 'var(--radius-md)',
                        backgroundColor: isAlert ? 'var(--status-red-light)' : 'var(--bg-main)',
                        border: isAlert ? '1px solid rgba(201,74,41,0.15)' : '1px solid var(--border-color)',
                        fontSize: '0.85rem'
                      }}>
                        <div style={{ color: 'var(--text-main)', fontWeight: '500', lineHeight: '1.25rem' }}>
                          {act.description}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>
                          {new Date(act.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {new Date(act.timestamp).toLocaleDateString()}
                        </div>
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
