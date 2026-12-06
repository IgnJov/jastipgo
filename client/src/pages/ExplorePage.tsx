import { useEffect, useState } from 'react';
import { Package, Plane, Search } from 'lucide-react';
import { api } from '../api/client';
import type { Trip, User } from '../types';
import { TripCard } from '../components/TripCard';
import { CostCalculator } from '../components/CostCalculator';
import { TripDetailModal } from '../components/TripDetailModal';

interface ExplorePageProps {
  user: User | null;
  onRequireAuth: () => void;
  onOrderCreated: () => void;
}

const COUNTRIES = ['all', 'Jepang', 'Korea Selatan', 'Singapura', 'Thailand', 'Indonesia'];

export function ExplorePage({ user, onRequireAuth, onOrderCreated }: ExplorePageProps) {
  const [mode, setMode] = useState<'all' | 'po_handcarry' | 'ready_indo'>('all');
  const [country, setCountry] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .listTrips({ mode, country, search })
      .then((res) => {
        if (!cancelled) setTrips(res.trips);
      })
      .catch(() => {
        if (!cancelled) setTrips([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, country, search]);

  return (
    <div>
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Jelajah Jastip Terpercaya</h1>
          <p className="page-subtitle">
            Pilih PO Handcarry luar negeri dengan kurs transparan &amp; DP 50%, atau Ready Indo siap
            kirim kurir lokal tanpa penerbangan.
          </p>
        </div>
      </div>

      {/* Mode Switcher, Country Filter Pills & Search */}
      <div className="filter-toolbar">
        <div className="segmented-control" role="tablist" aria-label="Filter mode jastip">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'all'}
            className={`segmented-btn ${mode === 'all' ? 'active' : ''}`}
            onClick={() => setMode('all')}
          >
            Semua Mode
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'po_handcarry'}
            className={`segmented-btn ${mode === 'po_handcarry' ? 'active' : ''}`}
            onClick={() => setMode('po_handcarry')}
          >
            <Plane size={15} />
            PO Handcarry
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'ready_indo'}
            className={`segmented-btn ${mode === 'ready_indo' ? 'active' : ''}`}
            onClick={() => setMode('ready_indo')}
          >
            <Package size={15} />
            Ready Indo
          </button>
        </div>

        <span className="filter-divider" aria-hidden="true" />

        <div className="pill-scroller" aria-label="Filter negara atau wilayah">
          {COUNTRIES.map((c) => (
            <button
              key={c}
              type="button"
              className={`country-pill ${country === c ? 'active' : ''}`}
              onClick={() => setCountry(c)}
            >
              {c === 'all' ? 'Semua Wilayah' : c === 'Indonesia' ? 'Indonesia (Lokal)' : c}
            </button>
          ))}
        </div>

        <div className="search-input-wrap">
          <Search size={16} className="search-input-icon" />
          <input
            type="search"
            className="search-input"
            aria-label="Cari kota, produk, atau Jastiper"
            placeholder="Cari Tokyo, matcha, bolen..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Option A Asymmetric Two-Column Layout */}
      <div className="explore-layout">
        <div className="trips-feed">
          {loading ? (
            <div className="surface-panel" style={{ textAlign: 'center', color: 'var(--ink-secondary)' }}>
              Memuat jadwal PO Handcarry &amp; Ready Indo...
            </div>
          ) : trips.length === 0 ? (
            <div className="empty-state">
              <strong>Belum ada jadwal jastip yang cocok</strong>
              <span>Coba ubah filter negara atau kata kunci pencarian Anda.</span>
            </div>
          ) : (
            trips.map((trip) => (
              <TripCard key={trip.id} trip={trip} onSelect={setSelectedTrip} />
            ))
          )}
        </div>

        <aside className="sticky-aside">
          <CostCalculator compact />
        </aside>
      </div>

      {selectedTrip && (
        <TripDetailModal
          trip={selectedTrip}
          user={user}
          onClose={() => setSelectedTrip(null)}
          onRequireAuth={() => {
            setSelectedTrip(null);
            onRequireAuth();
          }}
          onOrderCreated={() => {
            setSelectedTrip(null);
            onOrderCreated();
          }}
        />
      )}
    </div>
  );
}
