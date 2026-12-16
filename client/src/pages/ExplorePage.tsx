import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Package, Plane, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { api } from '../api/client';
import type { Trip, User } from '../types';
import { TripCard } from '../components/TripCard';
import { CostCalculator } from '../components/CostCalculator';
import { TripStorefrontView } from '../components/TripStorefrontView';
import { ShareTripModal } from '../components/ShareTripModal';
import { useLookups } from '../hooks/useLookups';

interface ExplorePageProps {
  user: User | null;
  initialTripId?: number | null;
  onClearInitialTrip?: () => void;
  onNotify?: (msg: string) => void;
  onRequireAuth: () => void;
  onGuestCreated?: (user: User) => void;
  onOrderCreated: () => void;
}

export function ExplorePage({
  user,
  initialTripId,
  onClearInitialTrip,
  onNotify,
  onRequireAuth,
  onGuestCreated,
  onOrderCreated,
}: ExplorePageProps) {
  const pillScrollerRef = useRef<HTMLDivElement>(null);
  const { categories: canonicalCategories, countries: lookupCountries } = useLookups();
  const COUNTRIES = ['all', ...lookupCountries.map((c) => c.name)];
  const CATEGORIES = ['all', ...canonicalCategories];
  const [mode, setMode] = useState<'all' | 'po_handcarry' | 'ready_indo'>('all');
  const [country, setCountry] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [sort, setSort] = useState<string>('close_po');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [hasCatalog, setHasCatalog] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null);
  const [shareTrip, setShareTrip] = useState<Trip | null>(null);

  const activeAdvancedCount =
    (category !== 'all' ? 1 : 0) +
    (sort !== 'close_po' ? 1 : 0) +
    (verifiedOnly ? 1 : 0) +
    (hasCatalog ? 1 : 0);

  const hasAnyFilter =
    mode !== 'all' ||
    country !== 'all' ||
    search.trim() !== '' ||
    activeAdvancedCount > 0;

  const resetAdvancedFilters = () => {
    setCategory('all');
    setSort('close_po');
    setVerifiedOnly(false);
    setHasCatalog(false);
  };

  const resetAllFilters = () => {
    setMode('all');
    setCountry('all');
    setSearch('');
    setDebouncedSearch('');
    resetAdvancedFilters();
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFetchError('');
    api
      .listTrips({ mode, country, search: debouncedSearch, category, verifiedOnly, hasCatalog, sort })
      .then((res) => {
        if (!cancelled) setTrips(res.trips);
      })
      .catch((err) => {
        if (!cancelled) {
          setTrips([]);
          setFetchError((err as Error).message || 'Gagal memuat jadwal jastip.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, country, debouncedSearch, category, verifiedOnly, hasCatalog, sort, retryKey]);

  useEffect(() => {
    if (!initialTripId) return;
    let cancelled = false;
    api
      .getTrip(initialTripId)
      .then((res) => {
        if (!cancelled) setSelectedTrip(res.trip);
      })
      .catch(() => {
        if (!cancelled) {
          onNotify?.('Listing jastip dari tautan QR tidak ditemukan atau sudah dihapus.');
          onClearInitialTrip?.();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [initialTripId, onClearInitialTrip, onNotify]);

  if (selectedTrip) {
    return (
      <>
        <TripStorefrontView
          trip={selectedTrip}
          user={user}
          onBack={() => {
            setSelectedTrip(null);
            onClearInitialTrip?.();
          }}
          onShare={(t) => setShareTrip(t)}
          onRequireAuth={onRequireAuth}
          onGuestCreated={onGuestCreated}
          onOrderCreated={() => {
            setSelectedTrip(null);
            onOrderCreated();
          }}
        />
        {shareTrip && (
          <ShareTripModal
            trip={shareTrip}
            onClose={() => setShareTrip(null)}
            onNotify={onNotify}
          />
        )}
      </>
    );
  }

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

        <div className="pill-scroller-wrap">
          <button
            type="button"
            className="pill-scroll-btn"
            aria-label="Geser daftar wilayah ke kiri"
            onClick={() => pillScrollerRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
          >
            <ChevronLeft size={16} />
          </button>
          <div ref={pillScrollerRef} className="pill-scroller" aria-label="Filter negara atau wilayah">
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
          <button
            type="button"
            className="pill-scroll-btn"
            aria-label="Geser daftar wilayah ke kanan"
            onClick={() => pillScrollerRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="search-input-wrap">
          <Search size={16} className="search-input-icon" />
          <input
            type="search"
            className="search-input"
            aria-label="Cari judul PO, kota, produk, atau Jastiper"
            placeholder="Cari judul PO, kota, matcha..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <button
          type="button"
          className={`btn btn-outline btn-sm filter-toggle-btn ${showAdvanced || activeAdvancedCount > 0 ? 'active' : ''}`}
          aria-expanded={showAdvanced}
          onClick={() => setShowAdvanced((v) => !v)}
        >
          <SlidersHorizontal size={15} />
          Filter Lanjutan
          {activeAdvancedCount > 0 && <span className="filter-count-badge">{activeAdvancedCount}</span>}
        </button>
      </div>

      {showAdvanced && (
        <div className="advanced-filter-panel" aria-label="Panel filter lanjutan Jelajah">
          <div className="advanced-filter-grid">
            <div className="field">
              <label htmlFor="explore-category">Kategori</label>
              <select
                id="explore-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c === 'all' ? 'Semua Kategori' : c}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="explore-sort">Urutkan</label>
              <select id="explore-sort" value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="close_po">Close PO Terdekat</option>
                <option value="lowest_fee">Fee Termurah</option>
                <option value="highest_rating">Rating Tertinggi</option>
                <option value="most_baggage">Sisa Bagasi Terbanyak</option>
              </select>
            </div>

            <label className="filter-checkbox">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
              />
              <span>Jastiper Verified saja</span>
            </label>

            <label className="filter-checkbox">
              <input
                type="checkbox"
                checked={hasCatalog}
                onChange={(e) => setHasCatalog(e.target.checked)}
              />
              <span>Punya Etalase Produk saja</span>
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={resetAdvancedFilters}>
              <RotateCcw size={14} />
              Reset Filter
            </button>
          </div>
        </div>
      )}

      {/* Option A Asymmetric Two-Column Layout */}
      <div className="explore-layout">
        <div className="trips-feed">
          {loading ? (
            <div className="surface-panel" style={{ textAlign: 'center', color: 'var(--ink-secondary)' }}>
              Memuat jadwal PO Handcarry &amp; Ready Indo...
            </div>
          ) : fetchError ? (
            <div className="empty-state">
              <strong>Gagal memuat jadwal jastip</strong>
              <span>{fetchError}</span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setRetryKey((k) => k + 1)}
              >
                <RotateCcw size={14} />
                Coba Lagi
              </button>
            </div>
          ) : trips.length === 0 ? (
            <div className="empty-state">
              <strong>Belum ada jadwal jastip yang cocok</strong>
              <span>Coba ubah filter negara atau kata kunci pencarian Anda.</span>
              {hasAnyFilter && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={resetAllFilters}
                >
                  <RotateCcw size={14} />
                  Reset Semua Filter
                </button>
              )}
            </div>
          ) : (
            trips.map((trip) => (
              <TripCard key={trip.id} trip={trip} onSelect={setSelectedTrip} onShare={setShareTrip} />
            ))
          )}
        </div>

        <aside className="sticky-aside">
          <CostCalculator compact />
        </aside>
      </div>

      {shareTrip && (
        <ShareTripModal
          trip={shareTrip}
          onClose={() => setShareTrip(null)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
