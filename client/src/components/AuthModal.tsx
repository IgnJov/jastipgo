import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Briefcase, Eye, EyeOff, ShieldCheck, Sparkles, User as UserIcon, X } from 'lucide-react';
import { api, setStoredToken } from '../api/client';
import { useLookups } from '../hooks/useLookups';
import { SearchableSelect } from './SearchableSelect';
import { AffixInput, ChoiceCardGroup, FormField } from './ui/FormPrimitives';
import type { User } from '../types';

interface AuthModalProps {
  currentUser: User | null;
  onClose: () => void;
  onSuccess: (user: User, message: string) => void;
}

export function AuthModal({ currentUser, onClose, onSuccess }: AuthModalProps) {
  const { cities } = useLookups();
  const isGuestUser = Boolean(currentUser?.isGuest);
  const syncedGuestKeyRef = useRef<string>('');
  const [tab, setTab] = useState<'login' | 'register' | 'upgrade'>(
    isGuestUser ? 'upgrade' : 'login',
  );
  const [name, setName] = useState(isGuestUser && currentUser ? currentUser.name : '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<'client' | 'jastiper'>('client');
  const [city, setCity] = useState(
    isGuestUser && currentUser?.city ? currentUser.city : 'Jakarta Selatan',
  );
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const key = currentUser ? `${currentUser.id}:${Boolean(currentUser.isGuest)}` : '';
    if (key === syncedGuestKeyRef.current) return;
    syncedGuestKeyRef.current = key;
    if (currentUser?.isGuest) {
      setTab('upgrade');
      setName(currentUser.name || '');
      if (currentUser.city) setCity(currentUser.city);
    }
  }, [currentUser]);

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

  const handleGuestStart = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await api.guestLogin({
        name: name.trim() || undefined,
        city,
      });
      setStoredToken(res.token);
      onSuccess(res.user, 'Masuk dalam Mode Tamu! Anda dapat langsung menitip barang tanpa daftar.');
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
      if (tab === 'upgrade' && isGuestUser) {
        const res = await api.upgradeGuest({ name, email, password, city });
        onSuccess(res.user, 'Akun Tamu berhasil disimpan menjadi akun permanen!');
      } else if (tab === 'login') {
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
              {isGuestUser
                ? 'Simpan Akun Tamu atau Ganti Akun'
                : currentUser
                  ? 'Ganti Akun JastipGo'
                  : 'Masuk atau Mulai sebagai Tamu'}
            </h2>
            <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', marginTop: 4 }}>
              {isGuestUser
                ? 'Tambahkan email & kata sandi agar riwayat pesanan Anda tetap aman di perangkat lain.'
                : 'Penitip (Client) bisa langsung pesan tanpa login lewat Mode Tamu, atau pilih akun demo.'}
            </p>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        {/* 1-Click Guest Entry for Unauthenticated Clients */}
        {!currentUser && (
          <button
            type="button"
            className="btn btn-teal"
            style={{ width: '100%', justifyContent: 'center' }}
            disabled={loading}
            onClick={handleGuestStart}
          >
            <Sparkles size={16} />
            Lanjut sebagai Tamu (Tanpa Daftar)
          </button>
        )}

        {isGuestUser && tab !== 'upgrade' && (
          <div
            style={{
              background: '#fef3c7',
              border: '1px solid #f59e0b',
              borderRadius: 10,
              padding: '8px 12px',
              fontSize: '0.82rem',
              color: '#78350f',
            }}
          >
            Anda masih memakai Mode Tamu. Jika pindah ke akun lain sebelum klik{' '}
            <strong>Simpan Akun</strong>, riwayat pesanan Tamu ini tidak bisa diakses lagi.
          </div>
        )}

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
          {isGuestUser && (
            <button
              type="button"
              className={`segmented-btn ${tab === 'upgrade' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => setTab('upgrade')}
            >
              Simpan Akun
            </button>
          )}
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
            Daftar Baru
          </button>
        </div>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="f-stack">
          {(tab === 'register' || tab === 'upgrade') && (
            <>
              {tab === 'register' && (
                <FormField label="Peran Akun" required>
                  <ChoiceCardGroup
                    ariaLabel="Peran Akun"
                    value={role}
                    onChange={(next) => setRole(next)}
                    options={[
                      {
                        value: 'client',
                        title: 'Penitip (Client)',
                        subtitle: 'Titip & beli barang',
                        icon: <UserIcon size={14} color="var(--brand-teal)" />,
                      },
                      {
                        value: 'jastiper',
                        title: 'Jastiper',
                        subtitle: 'Buka PO & Ready Indo',
                        icon: <Briefcase size={14} color="var(--brand-teal)" />,
                      },
                    ]}
                  />
                </FormField>
              )}
              <div className="form-grid">
                <FormField label="Nama Lengkap" htmlFor="auth-name" required>
                  <AffixInput
                    id="auth-name"
                    required
                    placeholder="Contoh: Dina Pratama"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </FormField>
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

          <FormField label="Email" htmlFor="auth-email" required>
            <AffixInput
              id="auth-email"
              type="email"
              required
              placeholder="nama@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </FormField>

          <FormField label="Kata Sandi" htmlFor="auth-password" required hint="Min. 6 karakter">
            <AffixInput
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              placeholder="Minimal 6 karakter"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              suffix={
                <button
                  type="button"
                  aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  style={{
                    border: 0,
                    background: 'transparent',
                    color: 'var(--ink-secondary)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: 0,
                  }}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              }
            />
          </FormField>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            <ShieldCheck size={17} />
            {loading
              ? 'Memproses...'
              : tab === 'upgrade'
                ? 'Simpan Akun Permanen'
                : tab === 'login'
                  ? 'Masuk dengan Email'
                  : 'Daftar & Mulai Pakai JastipGo'}
          </button>
        </form>
      </div>
    </div>
  );
}
