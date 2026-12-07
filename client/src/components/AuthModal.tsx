import { useEffect, useState, type FormEvent } from 'react';
import { Briefcase, ShieldCheck, User as UserIcon, X } from 'lucide-react';
import { api, setStoredToken } from '../api/client';
import { useLookups } from '../hooks/useLookups';
import { SearchableSelect } from './SearchableSelect';
import type { User } from '../types';

interface AuthModalProps {
  currentUser: User | null;
  onClose: () => void;
  onSuccess: (user: User, message: string) => void;
}

export function AuthModal({ currentUser, onClose, onSuccess }: AuthModalProps) {
  const { cities } = useLookups();
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'client' | 'jastiper'>('client');
  const [city, setCity] = useState('Jakarta Selatan');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleDemoLogin = async (demoEmail: string, label: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await api.login({ email: demoEmail, password: 'demo1234' });
      setStoredToken(res.token);
      onSuccess(res.user, `Berhasil masuk sebagai ${label}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (tab === 'login') {
        const res = await api.login({ email, password });
        setStoredToken(res.token);
        onSuccess(res.user, `Selamat datang kembali, ${res.user.name}!`);
      } else {
        const res = await api.register({ name, email, password, role, city });
        setStoredToken(res.token);
        onSuccess(res.user, `Akun ${role === 'jastiper' ? 'Jastiper' : 'Penitip'} berhasil dibuat!`);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet" style={{ maxWidth: 480 }}>
        <div className="modal-header">
          <div>
            <h2 id="auth-modal-title" style={{ fontSize: '1.35rem' }}>
              {currentUser ? 'Ganti Akun JastipGo' : 'Masuk atau Daftar JastipGo'}
            </h2>
            <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', marginTop: 4 }}>
              Coba langsung dengan akun demo Penitip atau Jastiper, atau buat akun baru.
            </p>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        {/* 1-Click Demo Account Switcher */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
            Akses Cepat Akun Demo (1 Klik)
          </span>
          <div className="plan-option-grid">
            <button
              type="button"
              className={`plan-choice ${currentUser?.email === 'siti@jastipgo.id' ? 'active' : ''}`}
              disabled={loading}
              onClick={() => handleDemoLogin('siti@jastipgo.id', 'Siti Rahma (Penitip)')}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                <UserIcon size={15} color="var(--brand-teal)" />
                Siti Rahma
              </span>
              <span style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                Penitip (Client) · Jakarta Selatan
              </span>
            </button>

            <button
              type="button"
              className={`plan-choice ${currentUser?.email === 'budi@jastipgo.id' ? 'active' : ''}`}
              disabled={loading}
              onClick={() => handleDemoLogin('budi@jastipgo.id', 'Budi Santoso (Jastiper)')}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                <Briefcase size={15} color="var(--accent-stamp)" />
                Budi Santoso
              </span>
              <span style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                Jastiper Verified · Tokyo &amp; Ready Indo
              </span>
            </button>
          </div>
        </div>

        <div className="segmented-control" style={{ width: '100%' }}>
          <button
            type="button"
            className={`segmented-btn ${tab === 'login' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => setTab('login')}
          >
            Masuk
          </button>
          <button
            type="button"
            className={`segmented-btn ${tab === 'register' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => setTab('register')}
          >
            Daftar Akun Baru
          </button>
        </div>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {tab === 'register' && (
            <>
              <div className="field">
                <label htmlFor="auth-role">Peran Akun</label>
                <select
                  id="auth-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'client' | 'jastiper')}
                >
                  <option value="client">Penitip (Client) — Titip &amp; Beli Barang</option>
                  <option value="jastiper">Jastiper — Buka PO Handcarry &amp; Ready Indo</option>
                </select>
              </div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="auth-name">Nama Lengkap</label>
                  <input
                    id="auth-name"
                    required
                    placeholder="Contoh: Dina Pratama"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="auth-city">Kota Domisili</label>
                  <SearchableSelect
                    id="auth-city"
                    required
                    placeholder="Pilih atau ketik kota..."
                    value={city}
                    options={cities.map((c) => ({ value: c.name, label: c.name }))}
                    onChange={(val) => setCity(val)}
                  />
                </div>
              </div>
            </>
          )}

          <div className="field">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              required
              placeholder="nama@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="auth-password">Kata Sandi</label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              placeholder="Minimal 6 karakter"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            <ShieldCheck size={17} />
            {loading
              ? 'Memproses...'
              : tab === 'login'
                ? 'Masuk dengan Email'
                : 'Daftar & Mulai Pakai JastipGo'}
          </button>
        </form>
      </div>
    </div>
  );
}
