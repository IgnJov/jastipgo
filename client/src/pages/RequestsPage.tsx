import { useEffect, useState, type FormEvent } from 'react';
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
import { api } from '../api/client';
import { useLookups } from '../hooks/useLookups';
import { SearchableSelect } from '../components/SearchableSelect';
import type { CountryLookup, CurrencyCode, CustomRequest, FulfillmentMode, User } from '../types';
import { CURRENCY_META, formatDateID, formatForeign, formatIDR } from '../utils/format';

interface RequestsPageProps {
  user: User | null;
  onRequireAuth: () => void;
  onOrderCreated: () => void;
  onNotify: (msg: string) => void;
}

export function RequestsPage({
  user,
  onRequireAuth,
  onOrderCreated,
  onNotify,
}: RequestsPageProps) {
  const { countries } = useLookups();
  const [requests, setRequests] = useState<CustomRequest[]>([]);
  const [modeFilter, setModeFilter] = useState<'all' | FulfillmentMode>('all');
  const [search, setSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [offerFilter, setOfferFilter] = useState('all');
  const [sort, setSort] = useState('most_ikut');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [offerTarget, setOfferTarget] = useState<CustomRequest | null>(null);

  const activeAdvancedCount =
    (countryFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (offerFilter !== 'all' ? 1 : 0) +
    (sort !== 'most_ikut' ? 1 : 0);

  const resetAdvancedFilters = () => {
    setCountryFilter('all');
    setStatusFilter('all');
    setOfferFilter('all');
    setSort('most_ikut');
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

  // Offer form
  const [quotedRateIdr, setQuotedRateIdr] = useState(110);
  const [quotedFeeIdr, setQuotedFeeIdr] = useState(65000);
  const [estReturnDate, setEstReturnDate] = useState('2026-12-19');
  const [offerMsg, setOfferMsg] = useState('');
  const [formError, setFormError] = useState('');

  const loadRequests = async () => {
    setLoading(true);
    try {
      const res = await api.listRequests({
        mode: modeFilter,
        country: countryFilter,
        search,
        status: statusFilter,
        offerFilter,
        sort,
      });
      setRequests(res.requests);
    } catch {
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .listRequests({
        mode: modeFilter,
        country: countryFilter,
        search,
        status: statusFilter,
        offerFilter,
        sort,
      })
      .then((res) => {
        if (!cancelled) setRequests(res.requests);
      })
      .catch(() => {
        if (!cancelled) setRequests([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [modeFilter, countryFilter, search, statusFilter, offerFilter, sort]);

  const handleIkutTitip = async (requestId: number) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      const res = await api.ikutTitip(requestId);
      setRequests((prev) => prev.map((r) => (r.id === requestId ? res.request : r)));
      onNotify('Ditambahkan ke daftar minat Ikut Titip!');
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  const handleCreateRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setFormError('');
    try {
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
      onNotify('Permintaan Titip Barang berhasil dipublikasikan!');
      loadRequests();
    } catch (err) {
      setFormError((err as Error).message);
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
        : CURRENCY_META[req.currencyCode]?.defaultRate || 110,
    );
    setQuotedFeeIdr(req.offeredFeeIdr);
    setOfferMsg('');
    setFormError('');
  };

  const handleSubmitOffer = async (e: FormEvent) => {
    e.preventDefault();
    if (!offerTarget) return;
    setFormError('');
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
    }
  };

  const handleAcceptOffer = async (requestId: number, offerId: number) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      await api.acceptOffer(requestId, offerId, `${user.city || 'Jakarta'}, Indonesia`);
      onOrderCreated();
    } catch (err) {
      onNotify((err as Error).message);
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
            if (!user) return onRequireAuth();
            if (user.role !== 'client') {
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
      ) : requests.length === 0 ? (
        <div className="empty-state">
          <strong>Belum ada permintaan Titip Barang yang cocok</strong>
          <span>Coba ubah kata kunci atau filter lanjutan Anda.</span>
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
                              onClick={() => handleAcceptOffer(req.id, offer.id)}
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
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-sheet">
            <div className="modal-header">
              <h2 style={{ fontSize: '1.3rem' }}>Buat Permintaan Titip Barang</h2>
              <button type="button" className="modal-close-btn" onClick={() => setShowCreate(false)}>
                <X size={18} />
              </button>
            </div>
            {formError && <div className="alert-error">{formError}</div>}
            <form onSubmit={handleCreateRequest} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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

              <div className="form-grid">
                <div className="field field-full">
                  <label htmlFor="req-title">Nama Produk yang Dicari</label>
                  <input
                    id="req-title"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Contoh: Seiko 5 Sports Tokyo / Bakpia Kukus Jogja"
                  />
                </div>
                {reqMode === 'po_handcarry' && (
                  <>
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
                    <div className="field">
                      <label htmlFor="req-curr">Mata Uang</label>
                      <select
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
                      </select>
                    </div>
                  </>
                )}
                <div className="field">
                  <label htmlFor="req-price">
                    Perkiraan Harga ({reqMode === 'ready_indo' ? 'IDR' : currencyCode})
                  </label>
                  <input
                    id="req-price"
                    type="number"
                    required
                    min={1}
                    value={estForeignPrice}
                    onChange={(e) => setEstForeignPrice(Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="req-fee">Budget Fee Jastiper (Rp)</label>
                  <input
                    id="req-fee"
                    type="number"
                    min={0}
                    value={offeredFeeIdr}
                    onChange={(e) => setOfferedFeeIdr(Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="req-qty">Jumlah</label>
                  <input
                    id="req-qty"
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                  />
                </div>
                <div className="field field-full">
                  <label htmlFor="req-notes">Catatan Toko / Varian</label>
                  <textarea
                    id="req-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Cantumkan ukuran, warna, atau lokasi toko yang disarankan."
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-primary">
                Publikasikan Permintaan
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Submit Offer Modal (Jastiper) */}
      {offerTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-sheet" style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <div>
                <h2 style={{ fontSize: '1.25rem' }}>Ajukan Penawaran Jastiper</h2>
                <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginTop: 3 }}>
                  {offerTarget.title}
                </p>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setOfferTarget(null)}>
                <X size={18} />
              </button>
            </div>
            {formError && <div className="alert-error">{formError}</div>}
            <form onSubmit={handleSubmitOffer} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-grid">
                {offerTarget.fulfillmentMode === 'po_handcarry' && (
                  <div className="field">
                    <label htmlFor="off-rate">Kurs Anda (Rp / {offerTarget.currencyCode})</label>
                    <input
                      id="off-rate"
                      type="number"
                      required
                      min={1}
                      value={quotedRateIdr}
                      onChange={(e) => setQuotedRateIdr(Number(e.target.value))}
                    />
                  </div>
                )}
                <div className="field">
                  <label htmlFor="off-fee">Fee Jastiper (Rp)</label>
                  <input
                    id="off-fee"
                    type="number"
                    required
                    min={0}
                    value={quotedFeeIdr}
                    onChange={(e) => setQuotedFeeIdr(Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="off-date">Est. Tiba / Kirim Lokal</label>
                  <input
                    id="off-date"
                    type="date"
                    required
                    value={estReturnDate}
                    onChange={(e) => setEstReturnDate(e.target.value)}
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="off-msg">Pesan Penawaran</label>
                <textarea
                  id="off-msg"
                  required
                  value={offerMsg}
                  onChange={(e) => setOfferMsg(e.target.value)}
                  placeholder="Jelaskan jadwal belanja/kirim dan bukti struk yang disediakan."
                />
              </div>
              <button type="submit" className="btn btn-teal">
                <Send size={16} /> Kirim Penawaran
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
