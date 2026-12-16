import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BadgeCheck,
  Heart,
  Package,
  Plane,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from '../api/client';
import { useLookups } from '../hooks/useLookups';
import { SearchableSelect } from '../components/SearchableSelect';
import { AddressRegionPicker } from '../components/AddressRegionPicker';
import {
  AffixInput,
  FormField,
  FormSection,
  PresetChips,
  StepperInput,
  StyledSelect,
  StyledTextarea,
} from '../components/ui/FormPrimitives';
import type { CountryLookup, CurrencyCode, CustomRequest, FulfillmentMode, User } from '../types';
import { CURRENCY_META, formatDateID, formatForeign, formatIDR } from '../utils/format';

interface RequestsPageProps {
  user: User | null;
  onRequireAuth: () => void;
  onGuestCreated?: (user: User) => void;
  onOrderCreated: () => void;
  onNotify: (msg: string) => void;
}

export function RequestsPage({
  user,
  onRequireAuth,
  onGuestCreated,
  onOrderCreated,
  onNotify,
}: RequestsPageProps) {
  const { countries, rates: liveRates } = useLookups();
  const [requests, setRequests] = useState<CustomRequest[]>([]);
  const [modeFilter, setModeFilter] = useState<'all' | FulfillmentMode>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [offerFilter, setOfferFilter] = useState('all');
  const [sort, setSort] = useState('most_ikut');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [ikutBusyId, setIkutBusyId] = useState<number | null>(null);
  const guestPromiseRef = useRef<Promise<void> | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [offerTarget, setOfferTarget] = useState<CustomRequest | null>(null);
  const [acceptTarget, setAcceptTarget] = useState<{
    requestId: number;
    offerId: number;
    title: string;
  } | null>(null);
  const [acceptAddress, setAcceptAddress] = useState('');

  const activeAdvancedCount =
    (countryFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (offerFilter !== 'all' ? 1 : 0) +
    (sort !== 'most_ikut' ? 1 : 0);

  const hasAnyFilter =
    modeFilter !== 'all' || search.trim() !== '' || activeAdvancedCount > 0;

  const resetAdvancedFilters = () => {
    setCountryFilter('all');
    setStatusFilter('all');
    setOfferFilter('all');
    setSort('most_ikut');
  };

  const resetAllFilters = () => {
    setModeFilter('all');
    setSearch('');
    setDebouncedSearch('');
    resetAdvancedFilters();
  };

  // Create request form
  const [reqMode, setReqMode] = useState<FulfillmentMode>('po_handcarry');
  const [title, setTitle] = useState('');
  const [targetCountry, setTargetCountry] = useState('Jepang');
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>('JPY');
  const [estForeignPrice, setEstForeignPrice] = useState(8000);
  const [offeredFeeIdr, setOfferedFeeIdr] = useState(65000);
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [guestName, setGuestName] = useState('');

  // Offer form
  const [quotedRateIdr, setQuotedRateIdr] = useState(110);
  const [quotedFeeIdr, setQuotedFeeIdr] = useState(65000);
  const [estReturnDate, setEstReturnDate] = useState('2026-12-19');
  const [offerMsg, setOfferMsg] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!showCreate && !offerTarget && !acceptTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowCreate(false);
        setOfferTarget(null);
        setAcceptTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCreate, offerTarget, acceptTarget]);

  const loadRequests = async () => {
    setLoading(true);
    setFetchError('');
    try {
      const res = await api.listRequests({
        mode: modeFilter,
        country: countryFilter,
        search: debouncedSearch,
        status: statusFilter,
        offerFilter,
        sort,
      });
      setRequests(res.requests);
    } catch (err) {
      setRequests([]);
      setFetchError((err as Error).message || 'Gagal memuat papan Titip Barang.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFetchError('');
    api
      .listRequests({
        mode: modeFilter,
        country: countryFilter,
        search: debouncedSearch,
        status: statusFilter,
        offerFilter,
        sort,
      })
      .then((res) => {
        if (!cancelled) setRequests(res.requests);
      })
      .catch((err) => {
        if (!cancelled) {
          setRequests([]);
          setFetchError((err as Error).message || 'Gagal memuat papan Titip Barang.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [modeFilter, countryFilter, debouncedSearch, statusFilter, offerFilter, sort, retryKey]);

  const ensureGuestForClient = async (customName?: string) => {
    if (getStoredToken()) return;
    if (!guestPromiseRef.current) {
      guestPromiseRef.current = api
        .guestLogin({
          name: customName?.trim() || undefined,
        })
        .then((res) => {
          setStoredToken(res.token);
          onGuestCreated?.(res.user);
        })
        .finally(() => {
          guestPromiseRef.current = null;
        });
    }
    await guestPromiseRef.current;
  };

  const handleIkutTitip = async (requestId: number) => {
    if (ikutBusyId === requestId) return;
    setIkutBusyId(requestId);
    try {
      if (!user) {
        await ensureGuestForClient();
      }
      const res = await api.ikutTitip(requestId);
      setRequests((prev) => prev.map((r) => (r.id === requestId ? res.request : r)));
      onNotify('Ditambahkan ke daftar minat Ikut Titip!');
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setIkutBusyId(null);
    }
  };

  const handleCreateRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (user && user.role !== 'client') {
      setFormError('Ganti ke akun Penitip (Client) untuk membuat permintaan barang.');
      return;
    }
    setFormError('');
    setSubmitting(true);
    try {
      if (!user) {
        await ensureGuestForClient(guestName);
      }
      await api.createRequest({
        fulfillmentMode: reqMode,
        title,
        targetCountry: reqMode === 'ready_indo' ? 'Indonesia' : targetCountry,
        currencyCode: reqMode === 'ready_indo' ? 'IDR' : currencyCode,
        estForeignPrice,
        offeredFeeIdr,
        quantity,
        notes,
      });
      setShowCreate(false);
      setTitle('');
      setNotes('');
      setGuestName('');
      onNotify('Permintaan Titip Barang berhasil dipublikasikan!');
      loadRequests();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenOffer = (req: CustomRequest) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setOfferTarget(req);
    setQuotedRateIdr(
      req.fulfillmentMode === 'ready_indo'
        ? 1
        : liveRates[req.currencyCode] ?? CURRENCY_META[req.currencyCode]?.defaultRate ?? 110,
    );
    setQuotedFeeIdr(req.offeredFeeIdr);
    setOfferMsg('');
    setFormError('');
  };

  const handleSubmitOffer = async (e: FormEvent) => {
    e.preventDefault();
    if (!offerTarget) return;
    setFormError('');
    setSubmitting(true);
    try {
      await api.createOffer(offerTarget.id, {
        quotedRateIdr,
        quotedFeeIdr,
        estReturnDate,
        message: offerMsg,
      });
      setOfferTarget(null);
      onNotify('Penawaran Anda telah dikirim ke Penitip!');
      loadRequests();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenAcceptOffer = (req: CustomRequest, offerId: number) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setFormError('');
    setAcceptAddress(user.city ? `${user.city}, Indonesia` : '');
    setAcceptTarget({ requestId: req.id, offerId, title: req.title });
  };

  const handleConfirmAcceptOffer = async (e: FormEvent) => {
    e.preventDefault();
    if (!acceptTarget) return;
    if (!acceptAddress.trim()) {
      setFormError('Mohon isi atau pilih alamat pengiriman tujuan Anda.');
      return;
    }
    setFormError('');
    setSubmitting(true);
    try {
      await api.acceptOffer(acceptTarget.requestId, acceptTarget.offerId, acceptAddress.trim());
      setAcceptTarget(null);
      onOrderCreated();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Papan Titip Barang</h1>
          <p className="page-subtitle">
            Belum menemukan produk incaran di Open PO? Posting permintaan custom agar Jastiper yang
            bepergian atau memiliki stok Ready Indo bisa mengajukan penawaran.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            if (user && user.role !== 'client') {
              return onNotify('Ganti ke akun Penitip (Client) untuk membuat permintaan barang.');
            }
            setShowCreate(true);
          }}
        >
          <Plus size={18} />
          Posting Titip Barang
        </button>
      </div>

      <div className="filter-toolbar">
        <div className="segmented-control">
          <button
            type="button"
            className={`segmented-btn ${modeFilter === 'all' ? 'active' : ''}`}
            onClick={() => setModeFilter('all')}
          >
            Semua Permintaan
          </button>
          <button
            type="button"
            className={`segmented-btn ${modeFilter === 'po_handcarry' ? 'active' : ''}`}
            onClick={() => setModeFilter('po_handcarry')}
          >
            <Plane size={15} />
            PO Handcarry
          </button>
          <button
            type="button"
            className={`segmented-btn ${modeFilter === 'ready_indo' ? 'active' : ''}`}
            onClick={() => setModeFilter('ready_indo')}
          >
            <Package size={15} />
            Ready Indo
          </button>
        </div>

        <span className="filter-divider" aria-hidden="true" />

        <div className="search-input-wrap">
          <Search size={16} className="search-input-icon" />
          <input
            type="search"
            className="search-input"
            aria-label="Cari barang, negara, atau penitip"
            placeholder="Cari barang, negara, atau penitip..."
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
        <div className="advanced-filter-panel" aria-label="Panel filter lanjutan Titip Barang">
          <div className="advanced-filter-grid">
            <div className="field">
              <label htmlFor="req-filter-country">Negara / Wilayah</label>
              <select
                id="req-filter-country"
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
              >
                <option value="all">Semua Wilayah</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="req-filter-status">Status Permintaan</label>
              <select
                id="req-filter-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">Semua Status</option>
                <option value="open">Open</option>
                <option value="matched">Matched</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="req-filter-offers">Status Penawaran</label>
              <select
                id="req-filter-offers"
                value={offerFilter}
                onChange={(e) => setOfferFilter(e.target.value)}
              >
                <option value="all">Semua</option>
                <option value="no_offers">Belum Ada Penawaran</option>
                <option value="has_offers">Sudah Ada Penawaran</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="req-filter-sort">Urutkan</label>
              <select
                id="req-filter-sort"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="most_ikut">Ikut Titip Terbanyak</option>
                <option value="highest_fee">Fee Tertinggi</option>
                <option value="newest">Terbaru</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={resetAdvancedFilters}>
              <RotateCcw size={14} />
              Reset Filter
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="surface-panel" style={{ textAlign: 'center', color: 'var(--ink-secondary)' }}>
          Memuat papan Titip Barang...
        </div>
      ) : fetchError ? (
        <div className="empty-state">
          <strong>Gagal memuat papan Titip Barang</strong>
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
      ) : requests.length === 0 ? (
        <div className="empty-state">
          <strong>Belum ada permintaan Titip Barang yang cocok</strong>
          <span>Coba ubah kata kunci atau filter lanjutan Anda.</span>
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
        <div className="requests-grid">
          {requests.map((req) => {
            const isReady = req.fulfillmentMode === 'ready_indo';
            const isOwner = user?.id === req.clientId;
            return (
              <article key={req.id} className="surface-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                      <span className="badge badge-teal">
                        {isReady ? <Package size={12} /> : <Plane size={12} />}
                        {isReady ? 'Ready Indo' : `PO Handcarry · ${req.targetCountry}`}
                      </span>
                      <span className={`badge ${req.status === 'open' ? 'badge-emerald' : 'badge-neutral'}`}>
                        {req.status === 'open' ? 'Terbuka' : 'Sudah Cocok'}
                      </span>
                    </div>
                    <h2 style={{ fontSize: '1.16rem' }}>{req.title}</h2>
                    <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginTop: 3 }}>
                      Oleh {req.clientName} ({req.clientCity}) · Qty {req.quantity}
                    </p>
                  </div>

                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                    disabled={ikutBusyId === req.id}
                    onClick={() => handleIkutTitip(req.id)}
                    title="Tandai bahwa Anda juga menginginkan barang ini"
                  >
                    <Heart size={14} color="var(--accent-stamp)" />
                    Ikut Titip ({req.ikutTitipCount})
                  </button>
                </div>

                {req.notes && (
                  <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>{req.notes}</p>
                )}

                <div className="ticket-metrics-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                  <div>
                    <span className="metric-cell-label">Perkiraan Harga</span>
                    <span className="metric-cell-value mono">
                      {formatForeign(req.estForeignPrice, req.currencyCode)}
                    </span>
                  </div>
                  <div>
                    <span className="metric-cell-label">Budget Fee Jastiper</span>
                    <span className="metric-cell-value mono">{formatIDR(req.offeredFeeIdr)}</span>
                  </div>
                </div>

                {/* Incoming Offers */}
                {req.offers.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <strong style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                      Penawaran Jastiper ({req.offers.length})
                    </strong>
                    {req.offers.map((offer) => (
                      <div
                        key={offer.id}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 10,
                          background: 'var(--bg-paper)',
                          border: '1px solid var(--border-hairline)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, fontSize: '0.9rem' }}>
                            {offer.jastiperName}
                            {offer.jastiperVerified && <BadgeCheck size={15} color="var(--brand-teal)" />}
                          </span>
                          <span className="mono" style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--brand-teal)' }}>
                            Fee {formatIDR(offer.quotedFeeIdr)}
                            {!isReady ? ` · Kurs Rp ${offer.quotedRateIdr}` : ''}
                          </span>
                        </div>
                        <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>{offer.message}</p>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                            Est. kirim / tiba: {formatDateID(offer.estReturnDate)}
                          </span>
                          {isOwner && req.status === 'open' && offer.status === 'pending' && (
                            <button
                              type="button"
                              className="btn btn-teal btn-sm"
                              onClick={() => handleOpenAcceptOffer(req, offer.id)}
                            >
                              <ShieldCheck size={14} />
                              Terima &amp; Lanjut Rekber
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {req.status === 'open' && user?.role === 'jastiper' && (
                  <button
                    type="button"
                    className="btn btn-teal"
                    onClick={() => handleOpenOffer(req)}
                  >
                    <Send size={16} />
                    Ajukan Penawaran Jastiper
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Create Custom Request Modal */}
      {showCreate && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-req-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCreate(false);
          }}
        >
          <div className="modal-sheet">
            <div className="modal-header">
              <h2 id="create-req-modal-title" style={{ fontSize: '1.3rem' }}>
                Buat Permintaan Titip Barang
              </h2>
              <button
                type="button"
                className="modal-close-btn"
                aria-label="Tutup"
                onClick={() => setShowCreate(false)}
              >
                <X size={18} />
              </button>
            </div>
            {formError && <div className="alert-error">{formError}</div>}
            <form onSubmit={handleCreateRequest} className="f-stack">
              <div className="segmented-control" style={{ width: '100%' }}>
                <button
                  type="button"
                  className={`segmented-btn ${reqMode === 'po_handcarry' ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => {
                    setReqMode('po_handcarry');
                    setTargetCountry('Jepang');
                    setCurrencyCode('JPY');
                    setEstForeignPrice(8000);
                  }}
                >
                  <Plane size={15} /> PO Handcarry
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${reqMode === 'ready_indo' ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => {
                    setReqMode('ready_indo');
                    setTargetCountry('Indonesia');
                    setCurrencyCode('IDR');
                    setEstForeignPrice(120000);
                  }}
                >
                  <Package size={15} /> Ready Indo
                </button>
              </div>

              <FormSection title="1 · Detail Barang">
                {!user && (
                  <FormField label="Nama Pemesan" htmlFor="req-guest-name" hint="Opsional · Mode Tamu">
                    <AffixInput
                      id="req-guest-name"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Kosongkan untuk tampil sebagai Tamu JastipGo"
                    />
                  </FormField>
                )}

                <FormField label="Nama Produk yang Dicari" htmlFor="req-title" required>
                  <AffixInput
                    id="req-title"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Contoh: Seiko 5 Sports / Bakpia Jogja"
                  />
                </FormField>

                {reqMode === 'po_handcarry' && (
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="req-country">Negara Tujuan</label>
                      <SearchableSelect<CountryLookup>
                        id="req-country"
                        required
                        value={targetCountry}
                        placeholder="Pilih atau ketik negara..."
                        options={countries.map((c) => ({
                          value: c.name,
                          label: c.name,
                          sublabel: `${c.code} · ${c.currencyCode}`,
                          data: c,
                        }))}
                        onChange={(val, opt) => {
                          setTargetCountry(val);
                          if (opt?.data && opt.data.currencyCode !== 'IDR') {
                            setCurrencyCode(opt.data.currencyCode);
                          }
                        }}
                      />
                    </div>
                    <FormField label="Mata Uang" htmlFor="req-curr">
                      <StyledSelect
                        id="req-curr"
                        value={currencyCode}
                        onChange={(e) => setCurrencyCode(e.target.value as CurrencyCode)}
                      >
                        <option value="JPY">JPY</option>
                        <option value="KRW">KRW</option>
                        <option value="SGD">SGD</option>
                        <option value="THB">THB</option>
                        <option value="EUR">EUR</option>
                        <option value="USD">USD</option>
                      </StyledSelect>
                    </FormField>
                  </div>
                )}

                <FormField label="Catatan Toko / Varian" htmlFor="req-notes" hint="Opsional">
                  <StyledTextarea
                    id="req-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Cantumkan ukuran, warna, atau lokasi toko yang disarankan."
                  />
                </FormField>
              </FormSection>

              <FormSection title="2 · Estimasi Harga, Fee &amp; Jumlah">
                <div className="form-grid">
                  <FormField
                    label={`Perkiraan Harga (${reqMode === 'ready_indo' ? 'IDR' : currencyCode})`}
                    htmlFor="req-price"
                    required
                  >
                    <AffixInput
                      id="req-price"
                      type="number"
                      required
                      min={1}
                      className="mono"
                      prefix={reqMode === 'ready_indo' ? 'Rp' : currencyCode}
                      value={estForeignPrice}
                      onChange={(e) => setEstForeignPrice(Number(e.target.value))}
                    />
                  </FormField>
                  <FormField label="Budget Fee Jastiper" htmlFor="req-fee">
                    <AffixInput
                      id="req-fee"
                      type="number"
                      min={0}
                      className="mono"
                      prefix="Rp"
                      value={offeredFeeIdr}
                      onChange={(e) => setOfferedFeeIdr(Number(e.target.value))}
                    />
                    <PresetChips
                      options={[
                        { label: 'Rp 50rb', value: 50000 },
                        { label: 'Rp 75rb', value: 75000 },
                        { label: 'Rp 100rb', value: 100000 },
                      ]}
                      activeValue={offeredFeeIdr}
                      onSelect={(v) => setOfferedFeeIdr(v)}
                    />
                  </FormField>
                </div>

                <FormField label="Jumlah" required>
                  <StepperInput
                    ariaLabel="Jumlah barang"
                    value={quantity}
                    min={1}
                    max={99}
                    unit="pcs"
                    onChange={setQuantity}
                  />
                </FormField>
              </FormSection>

              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Mempublikasikan...' : 'Publikasikan Permintaan'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Submit Offer Modal (Jastiper) */}
      {offerTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-offer-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOfferTarget(null);
          }}
        >
          <div className="modal-sheet" style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <div>
                <h2 id="submit-offer-modal-title" style={{ fontSize: '1.25rem' }}>
                  Ajukan Penawaran Jastiper
                </h2>
                <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginTop: 3 }}>
                  {offerTarget.title}
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                aria-label="Tutup"
                onClick={() => setOfferTarget(null)}
              >
                <X size={18} />
              </button>
            </div>
            {formError && <div className="alert-error">{formError}</div>}
            <form onSubmit={handleSubmitOffer} className="f-stack">
              <div className="form-grid">
                {offerTarget.fulfillmentMode === 'po_handcarry' && (
                  <FormField
                    label={`Kurs Anda (Rp / ${offerTarget.currencyCode})`}
                    htmlFor="off-rate"
                    required
                  >
                    <AffixInput
                      id="off-rate"
                      type="number"
                      required
                      min={1}
                      className="mono"
                      prefix="Rp"
                      value={quotedRateIdr}
                      onChange={(e) => setQuotedRateIdr(Number(e.target.value))}
                    />
                  </FormField>
                )}
                <FormField label="Fee Jastiper" htmlFor="off-fee" required>
                  <AffixInput
                    id="off-fee"
                    type="number"
                    required
                    min={0}
                    className="mono"
                    prefix="Rp"
                    value={quotedFeeIdr}
                    onChange={(e) => setQuotedFeeIdr(Number(e.target.value))}
                  />
                </FormField>
                <FormField label="Est. Tiba / Kirim Lokal" htmlFor="off-date" required>
                  <AffixInput
                    id="off-date"
                    type="date"
                    required
                    value={estReturnDate}
                    onChange={(e) => setEstReturnDate(e.target.value)}
                  />
                </FormField>
              </div>
              <FormField label="Pesan Penawaran" htmlFor="off-msg" required>
                <StyledTextarea
                  id="off-msg"
                  required
                  value={offerMsg}
                  onChange={(e) => setOfferMsg(e.target.value)}
                  placeholder="Jelaskan jadwal belanja/kirim dan bukti struk yang disediakan."
                />
              </FormField>
              <button type="submit" className="btn btn-teal" disabled={submitting}>
                <Send size={16} /> {submitting ? 'Mengirim...' : 'Kirim Penawaran'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Accept Offer Address Confirmation Modal */}
      {acceptTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="accept-offer-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAcceptTarget(null);
          }}
        >
          <div className="modal-sheet" style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <div>
                <h2 id="accept-offer-modal-title" style={{ fontSize: '1.25rem' }}>
                  Konfirmasi Alamat Pengiriman
                </h2>
                <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginTop: 3 }}>
                  {acceptTarget.title}
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                aria-label="Tutup"
                onClick={() => setAcceptTarget(null)}
              >
                <X size={18} />
              </button>
            </div>
            {formError && <div className="alert-error">{formError}</div>}
            <form onSubmit={handleConfirmAcceptOffer} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <AddressRegionPicker
                idPrefix="accept-offer-addr"
                value={acceptAddress}
                onChange={setAcceptAddress}
                required
              />
              <button type="submit" className="btn btn-teal" disabled={submitting}>
                <ShieldCheck size={16} />
                {submitting ? 'Memproses...' : 'Terima & Lanjut Rekber'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
