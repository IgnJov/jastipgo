import {
  Briefcase,
  Calculator,
  Compass,
  HelpCircle,
  LogOut,
  Package,
  Plane,
  ShoppingBag,
} from 'lucide-react';
import type { User } from '../types';
import { getInitials } from '../utils/format';

export type NavTab = 'explore' | 'requests' | 'calculator' | 'orders' | 'studio';

interface NavbarProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  user: User | null;
  pendingOrdersCount: number;
  onOpenAuth: () => void;
  onOpenHelp: () => void;
  onLogout: () => void;
}

export function Navbar({
  activeTab,
  onNavigate,
  user,
  pendingOrdersCount,
  onOpenAuth,
  onOpenHelp,
  onLogout,
}: NavbarProps) {
  const navItems: { id: NavTab; label: string; mobileLabel: string; icon: typeof Compass; badge?: number }[] = [
    { id: 'explore', label: 'Jelajah', mobileLabel: 'Jelajah', icon: Compass },
    { id: 'requests', label: 'Titip Barang', mobileLabel: 'Titip', icon: ShoppingBag },
    { id: 'calculator', label: 'Kalkulator', mobileLabel: 'Hitung', icon: Calculator },
    {
      id: 'orders',
      label: 'Pesanan Saya',
      mobileLabel: 'Pesanan',
      icon: Package,
      badge: user?.role === 'client' && pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
    },
    {
      id: 'studio',
      label: 'Studio Jastiper',
      mobileLabel: 'Studio',
      icon: Briefcase,
      badge: user?.role === 'jastiper' && pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
    },
  ];

  return (
    <>
      <header className="top-nav">
        <div className="top-nav-inner">
          <button
            type="button"
            className="brand-mark"
            onClick={() => onNavigate('explore')}
            aria-label="JastipGo Beranda"
          >
            <span className="brand-stamp-icon" aria-hidden="true">
              <Plane size={17} />
            </span>
            <span>
              Jastip<span className="brand-mark-accent">Go</span>
            </span>
          </button>

          <nav className="desktop-nav-links" aria-label="Navigasi utama">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={activeTab === item.id ? 'page' : undefined}
                  className={`nav-link-btn ${activeTab === item.id ? 'active' : ''}`}
                  onClick={() => onNavigate(item.id)}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                  {item.badge ? <span className="nav-badge-count">{item.badge}</span> : null}
                </button>
              );
            })}
          </nav>

          <div className="user-pill-area">
            <button
              type="button"
              className="btn-nav-help"
              onClick={onOpenHelp}
              aria-label="Panduan JastipGo dan Rekber"
              title="Panduan JastipGo & Rekber"
            >
              <HelpCircle size={16} />
              <span className="btn-nav-help-label">Panduan</span>
            </button>
            {user ? (
              <>
                <button
                  type="button"
                  className="user-chip-btn"
                  onClick={onOpenAuth}
                  title="Ganti akun atau lihat peran"
                >
                  <span className="user-avatar-circle">{getInitials(user.name)}</span>
                  <span className="user-chip-text">
                    <span className="user-chip-name">{user.name}</span>
                    <span className="user-chip-role">
                      {user.role === 'jastiper'
                        ? 'Jastiper Verified'
                        : user.isGuest
                          ? 'Mode Tamu · Simpan Akun'
                          : 'Penitip (Client)'}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  className="btn-logout-icon"
                  onClick={onLogout}
                  aria-label="Keluar akun"
                  title="Keluar"
                >
                  <LogOut size={16} />
                </button>
              </>
            ) : (
              <button type="button" className="btn-header-login" onClick={onOpenAuth}>
                Masuk / Daftar
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="mobile-bottom-nav" aria-label="Navigasi seluler">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={activeTab === item.id ? 'page' : undefined}
              className={`mobile-nav-item ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
            >
              <Icon size={20} />
              <span>{item.mobileLabel}</span>
              {item.badge ? <span className="mobile-nav-dot">{item.badge}</span> : null}
            </button>
          );
        })}
      </nav>
    </>
  );
}
