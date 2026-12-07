import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserPlus, X, LogOut } from 'lucide-react';
import api from '../api';
import { useAuth } from '../App';

const initial = (name) => (name || '?').trim().charAt(0).toUpperCase();

export function Avatar({ name, size = 32, title }) {
  return (
    <div
      title={title || name}
      style={{
        width: size, height: size, borderRadius: '50%', flexShrink: 0,
        background: 'rgba(99, 102, 241, 0.2)', color: 'var(--text-primary)',
        border: '2px solid var(--bg-primary)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: size * 0.42, fontWeight: 700,
      }}
    >
      {initial(name)}
    </div>
  );
}

/** Lists the people on a board. The owner can invite and remove; members can leave. */
export default function ShareModal({ project, onClose, onChanged }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const isOwner = project.role === 'owner';

  const people = [
    { ...project.owner, isOwner: true },
    ...project.members.map((m) => m.user),
  ];

  const invite = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { data } = await api.post(`/projects/${project.id}/members`, { email });
      setNotice(`${data.user.name} can now see and edit this board.`);
      setEmail('');
      onChanged();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not add that person.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (person) => {
    const leaving = person.id === user.id;
    if (!leaving && !window.confirm(`Remove ${person.name} from this project?`)) return;
    if (leaving && !window.confirm('Leave this project? You will lose access to the board.')) return;
    try {
      await api.delete(`/projects/${project.id}/members/${person.id}`);
      if (leaving) navigate('/');
      else onChanged();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not remove that person.');
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content animate-fade-in" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Share “{project.title}”</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {isOwner && (
          <form onSubmit={invite} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <input
              type="email"
              className="input-field"
              placeholder="Teammate's email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus
              required
            />
            <button type="submit" className="btn-primary" disabled={busy} style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', whiteSpace: 'nowrap' }}>
              <UserPlus size={16} /> {busy ? 'Adding…' : 'Invite'}
            </button>
          </form>
        )}
        {isOwner && !error && !notice && (
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginBottom: '1rem' }}>
            They need a ProjectSync account. Members can add, move and comment on tasks.
          </p>
        )}
        {error && <p style={{ color: 'var(--accent-red)', fontSize: '0.85rem', marginBottom: '1rem' }}>{error}</p>}
        {notice && <p style={{ color: 'var(--accent-green)', fontSize: '0.85rem', marginBottom: '1rem' }}>{notice}</p>}

        <h4 style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '0.5rem' }}>
          People with access · {people.length}
        </h4>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {people.map((person) => (
            <li key={person.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.5rem', borderRadius: '8px', background: 'rgba(255,255,255,0.03)' }}>
              <Avatar name={person.name} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                  {person.name}{person.id === user.id && <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}> (you)</span>}
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>{person.email}</div>
              </div>
              {person.isOwner ? (
                <span style={{ fontSize: '0.75rem', color: 'var(--accent-primary)', border: '1px solid rgba(99,102,241,0.4)', borderRadius: '12px', padding: '2px 8px' }}>Owner</span>
              ) : isOwner ? (
                <button className="btn-secondary" onClick={() => remove(person)} title={`Remove ${person.name}`} style={{ padding: '4px 8px', display: 'flex', alignItems: 'center' }} aria-label={`Remove ${person.name}`}>
                  <X size={14} />
                </button>
              ) : person.id === user.id ? (
                <button className="btn-secondary" onClick={() => remove(person)} style={{ padding: '4px 10px', fontSize: '0.8rem', display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
                  <LogOut size={14} /> Leave
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
