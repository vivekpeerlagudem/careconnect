import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../services/api';

const listToText = (items = []) => items.join('\n');
const textToList = (value) => value.split(/[\n,]/).map(item => item.trim()).filter(Boolean);

function Profile() {
  const { currentCircle, user, fetchCircles } = useAuth();
  const { onlineUsers } = useSocket();
  const [circle, setCircle] = useState(null);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: '', age: '', emergencyContact: '', conditions: '', allergies: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadCircle = async () => {
    if (!currentCircle?._id) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/circles/${currentCircle._id}`);
      if (res.data.success) {
        const nextCircle = res.data.circle;
        setCircle(nextCircle);
        setForm({
          name: nextCircle.careRecipient.name || '',
          age: nextCircle.careRecipient.age ?? '',
          emergencyContact: nextCircle.careRecipient.emergencyContact || '',
          conditions: listToText(nextCircle.careRecipient.conditions),
          allergies: listToText(nextCircle.careRecipient.allergies)
        });
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load Care Circle details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setEditing(false);
    setSuccess('');
    setCircle(null);
    loadCircle();
  }, [currentCircle?._id]);

  const currentUserId = user?.id;
  const ownMember = circle?.members?.find(member => (member.userId?._id || member.userId)?.toString() === currentUserId);
  const isPrimary = ownMember?.role === 'primary';

  const handleSave = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    try {
      const res = await api.put(`/circles/${circle._id}`, {
        careRecipient: {
          name: form.name,
          age: Number(form.age),
          emergencyContact: form.emergencyContact,
          conditions: textToList(form.conditions),
          allergies: textToList(form.allergies)
        }
      });
      if (res.data.success) {
        setCircle(res.data.circle);
        setEditing(false);
        setSuccess('Care recipient details updated.');
        await fetchCircles();
      }
    } catch (err) {
      setError(err.response?.data?.error || err.response?.data?.errors?.map(item => item.message).join(', ') || 'Failed to update care recipient details.');
    }
  };

  const handleRemoveMember = async (member) => {
    const memberId = member.userId?._id || member.userId;
    const memberName = member.userId?.name || 'this member';
    if (!window.confirm(`Remove ${memberName} from this Care Circle?`)) return;

    setError('');
    setSuccess('');
    try {
      const res = await api.delete(`/circles/${circle._id}/members/${memberId}`);
      if (res.data.success) {
        setSuccess(`${memberName} was removed from the Care Circle.`);
        if (memberId.toString() === currentUserId) setCircle(null);
        else await loadCircle();
        await fetchCircles();
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to remove member.');
    }
  };

  const handleRegenerateInvite = async () => {
    if (!window.confirm('Regenerate the invite code? The current code will stop working immediately.')) return;

    setError('');
    setSuccess('');
    try {
      const res = await api.post(`/circles/${circle._id}/regenerate-invite`);
      if (res.data.success) {
        setCircle(previous => ({ ...previous, inviteCode: res.data.inviteCode }));
        setSuccess('A new invite code is active. The old code no longer works.');
        await fetchCircles();
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to regenerate invite code.');
    }
  };

  if (!currentCircle) {
    return <div style={{ textAlign: 'center', marginTop: '3rem' }}><h2>No active Care Circle</h2><p>Please select or create a Care Circle from the dashboard.</p></div>;
  }

  if (loading && !circle) return <p style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Loading circle profile...</p>;
  if (!circle) return <p style={{ textAlign: 'center', color: 'var(--status-red)' }}>{error || 'Care Circle details are unavailable.'}</p>;

  const recipient = circle.careRecipient;

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto', fontFamily: 'var(--font-body)' }}>
      <div style={{ marginBottom: 'var(--space-xl)' }}>
        <h1 style={{ color: 'var(--color-primary)', marginBottom: 'var(--space-xs)' }}>Circle & Care Recipient Profile</h1>
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>Manage recipient information, circle members, and invitation access.</p>
      </div>

      {error && <div style={{ marginBottom: 'var(--space-md)', padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', background: 'var(--status-red-light)', color: 'var(--status-red)' }}>{error}</div>}
      {success && <div style={{ marginBottom: 'var(--space-md)', padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', background: 'var(--status-green-light)', color: 'var(--status-green)' }}>{success}</div>}

      <div className="care-card" style={{ marginBottom: 'var(--space-lg)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-md)', alignItems: 'flex-start', marginBottom: 'var(--space-lg)' }}>
          <div>
            <h2 style={{ color: 'var(--color-primary)', marginBottom: 'var(--space-xs)' }}>Care Recipient Details</h2>
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>Core information shared with the care team.</p>
          </div>
          {isPrimary && !editing && <button className="btn-secondary" type="button" onClick={() => setEditing(true)}>Edit details</button>}
        </div>

        {editing ? (
          <form onSubmit={handleSave}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 'var(--space-md)' }}>
              <label>Name<input required value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label>
              <label>Age<input required type="number" min="0" value={form.age} onChange={event => setForm({ ...form, age: event.target.value })} /></label>
              <label style={{ gridColumn: '1 / -1' }}>Emergency contact<input required value={form.emergencyContact} onChange={event => setForm({ ...form, emergencyContact: event.target.value })} /></label>
              <label>Medical conditions<textarea rows="4" value={form.conditions} onChange={event => setForm({ ...form, conditions: event.target.value })} placeholder="One condition per line" /></label>
              <label>Allergies<textarea rows="4" value={form.allergies} onChange={event => setForm({ ...form, allergies: event.target.value })} placeholder="One allergy per line" /></label>
            </div>
            <div style={{ display: 'flex', gap: 'var(--space-sm)', marginTop: 'var(--space-lg)' }}>
              <button className="btn-primary" type="submit">Save changes</button>
              <button className="btn-secondary" type="button" onClick={() => {
                setForm({
                  name: recipient.name || '',
                  age: recipient.age ?? '',
                  emergencyContact: recipient.emergencyContact || '',
                  conditions: listToText(recipient.conditions),
                  allergies: listToText(recipient.allergies)
                });
                setEditing(false);
                setError('');
              }}>Cancel</button>
            </div>
          </form>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 'var(--space-lg)' }}>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>NAME</span><div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{recipient.name}</div></div>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>AGE</span><div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{recipient.age}</div></div>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>EMERGENCY CONTACT</span><div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{recipient.emergencyContact}</div></div>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>MEDICAL CONDITIONS</span><div>{recipient.conditions?.length ? recipient.conditions.join(', ') : 'None recorded'}</div></div>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>ALLERGIES</span><div>{recipient.allergies?.length ? recipient.allergies.join(', ') : 'None recorded'}</div></div>
          </div>
        )}
      </div>

      <div className="grid-desktop-2">
        <section className="care-card">
          <h2 style={{ color: 'var(--color-primary)', marginBottom: 'var(--space-xs)' }}>Circle Members</h2>
          <p style={{ marginTop: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>{circle.members.length} active member{circle.members.length === 1 ? '' : 's'}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
            {circle.members.map(member => {
              const memberId = (member.userId?._id || member.userId)?.toString();
              const online = onlineUsers.includes(memberId);
              const roleColors = member.role === 'primary' ? ['var(--status-yellow-light)', 'var(--status-yellow)'] : member.role === 'caregiver' ? ['var(--status-blue-light)', 'var(--status-blue)'] : ['var(--status-neutral-light)', 'var(--status-neutral)'];
              return <div key={member._id || memberId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-sm)', padding: 'var(--space-md) 0', borderBottom: '1px solid var(--border-color)' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}><span className={online ? 'pulse-dot' : ''} style={online ? undefined : { width: 8, height: 8, borderRadius: '50%', display: 'inline-block', background: 'var(--status-neutral)' }} /><strong>{member.userId?.name || 'Caregiver'}</strong></div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem', overflowWrap: 'anywhere' }}>{member.userId?.email || 'Email unavailable'} · Joined {new Date(member.joinedAt).toLocaleDateString()}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                  <span className="badge-role" style={{ background: roleColors[0], color: roleColors[1] }}>{member.role}</span>
                  {isPrimary && <button type="button" onClick={() => handleRemoveMember(member)} style={{ border: 'none', background: 'transparent', color: 'var(--status-red)', cursor: 'pointer', fontWeight: 700 }}>Remove</button>}
                </div>
              </div>;
            })}
          </div>
        </section>

        <section className="care-card" style={{ height: 'fit-content' }}>
          <h2 style={{ color: 'var(--color-primary)', marginBottom: 'var(--space-xs)' }}>Invite Code</h2>
          <p style={{ marginTop: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>Share this code with a caregiver who should join this circle.</p>
          <div style={{ padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', background: 'var(--color-primary-light)', color: 'var(--color-primary)', fontWeight: 800, letterSpacing: '0.08em', textAlign: 'center', fontSize: '1.15rem' }}>{circle.inviteCode}</div>
          {isPrimary && <button type="button" className="btn-secondary" style={{ width: '100%', marginTop: 'var(--space-md)' }} onClick={handleRegenerateInvite}>Regenerate invite code</button>}
        </section>
      </div>
    </div>
  );
}

export default Profile;
