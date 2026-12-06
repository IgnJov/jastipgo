import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Package,
  Pencil,
  Plane,
  Plus,
  Receipt,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type { AirportHub, CurrencyCode, FeeType, FulfillmentMode, Order, Trip, TripStatus, User } from '../types';
import { CURRENCY_META, formatDateID, formatFeeLabel, formatIDR, getInitials } from '../utils/format';
import { useLookups } from '../hooks/useLookups';
import { SearchableSelect } from '../components/SearchableSelect';
import { MultiChipSelect } from '../components/MultiChipSelect';
import {
  classifyOrderFilter,
  groupOrdersByJastipAndPenitip,
  isOrderReadyToShip,
  type JastipOrderGroup,
  type PenitipOrderGroup,
  type StudioOrderFilter,
} from '../utils/orderGrouping';
import { OrderTimeline } from '../components/OrderTimeline';
import { OrderActivityLog } from '../components/OrderActivityLog';
import { ReceiptUploadModal } from '../components/ReceiptUploadModal';
import { EditTripModal } from '../components/EditTripModal';
import { CatalogManagerModal } from '../components/CatalogManagerModal';
import { OrderProposalModal } from '../components/OrderProposalModal';

interface JastiperStudioPageProps {
  user: User | null;
  escrowHeldIdr: number;
  orders: Order[];
  myTrips: Trip[];
  onRefresh: () => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}

const LOCAL_COURIERS = [
  'GoSend Instant',
  'GrabExpress Instant',
  'Paxel Same-Day',
  'JNE Regular',
  'J&T Express',
  'Antar Manual / COD',
];

export function JastiperStudioPage({
  user,
  escrowHeldIdr,
  orders,
  myTrips,
  onRefresh,
  onRequireAuth,
  onNotify,
}: JastiperStudioPageProps) {
  const [activeTab, setActiveTab] = useState<'orders' | 'listings'>('orders');
  const [showCreateTrip, setShowCreateTrip] = useState(false);
  const [editTripTarget, setEditTripTarget] = useState<Trip | null>(null);
  const [catalogTripTarget, setCatalogTripTarget] = useState<Trip | null>(null);
  const [proposalTarget, setProposalTarget] = useState<Order | null>(null);
  const [confirmDeleteTripId, setConfirmDeleteTripId] = useState<number | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<Order | null>(null);
  const [shipTargets, setShipTargets] = useState<Order[]>([]);
  const [courier, setCourier] = useState(LOCAL_COURIERS[0]);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<StudioOrderFilter>('all');
  const [expandedJastipOverrides, setExpandedJastipOverrides] = useState<Record<string, boolean>>({});
  const [expandedPenitipOverrides, setExpandedPenitipOverrides] = useState<Record<string, boolean>>({});

  // Create Trip / Ready Indo Listing form state
  const {
    categories: canonicalCategories,
    couriers: canonicalCouriers,
    airports,
    countries,
    cities,
    rates: liveRates,
    ratesSource,
  } = useLookups();
  const [tripTitle, setTripTitle] = useState('');
  const [mode, setMode] = useState<FulfillmentMode>('po_handcarry');
  const [originCity, setOriginCity] = useState('Jakarta Selatan');
  const [airportHubQuery, setAirportHubQuery] = useState('NRT');
  const [destinationCountry, setDestinationCountry] = useState('Jepang');
  const [destinationCity, setDestinationCity] = useState('Tokyo');
  const [airportCode, setAirportCode] = useState('NRT');
  const [closePoDate, setClosePoDate] = useState('2026-12-20');
  const [returnDate, setReturnDate] = useState('2026-12-24');
  const [estShipDate, setEstShipDate] = useState('2026-12-26');
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>('JPY');
  const [exchangeRateIdr, setExchangeRateIdr] = useState(110);
  const [feeType, setFeeType] = useState<FeeType>('flat');
  const [feeValue, setFeeValue] = useState(65000);
  const [baggageTotalKg, setBaggageTotalKg] = useState(20);
  const [supportedCouriers, setSupportedCouriers] = useState(
    'GoSend Instant, GrabExpress Instant, Paxel Same-Day, JNE Regular, Antar Manual / COD',
  );
  const [acceptedCategories, setAcceptedCategories] = useState(
    'Skincare & Beauty, Snack & Makanan',
  );
  const [notes, setNotes] = useState('');
  const [firstItemTitle, setFirstItemTitle] = useState('');
  const [firstItemPrice, setFirstItemPrice] = useState(185000);

  if (!user || user.role !== 'jastiper') {
    return (
      <div className="empty-state">
        <Briefcase size={34} color="var(--brand-teal)" />
        <h1 style={{ fontSize: '1.4rem' }}>Studio Jastiper JastipGo</h1>
        <p style={{ maxWidth: 480 }}>
          Kelola jadwal PO Handcarry, buka etalase Ready Indo (tanpa penerbangan), unggah struk
          belanja, dan pantau dana Rekber Anda. Coba cepat dengan akun demo{' '}
          <strong>Budi Santoso (Jastiper Verified)</strong>.
        </p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Masuk / Ganti ke Akun Jastiper
        </button>
      </div>
    );
  }

  const jastiperOrders = orders.filter((o) => o.jastiperId === user.id);

  const handleConfirmOrder = async (orderId: number) => {
    setBusyId(orderId);
    try {
      await api.confirmOrder(orderId);
      onNotify('Pesanan dikonfirmasi! Menunggu Penitip membayar ke Rekber.');
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleShipSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedTracking = trackingNumber.trim();
    if (shipTargets.length === 0 || !trimmedTracking) return;
    setError('');
    setBusyId(shipTargets[0].id);
    const shippedIds = new Set<number>();
    try {
      for (const target of shipTargets) {
        await api.shipOrder(target.id, {
          domesticCourier: courier,
          trackingNumber: trimmedTracking,
        });
        shippedIds.add(target.id);
      }
      const shippedCount = shipTargets.length;
      setShipTargets([]);
      setTrackingNumber('');
      onNotify(
        shippedCount > 1
          ? `${shippedCount} pesanan dikirim dalam 1 resi! Info resi tampil di halaman Penitip.`
          : 'Pengiriman kurir lokal tercatat! Resi tampil di halaman Penitip.',
      );
      onRefresh();
    } catch (err) {
      if (shippedIds.size > 0) {
        setShipTargets((prev) => prev.filter((t) => !shippedIds.has(t.id)));
        onRefresh();
        setError(
          `${shippedIds.size} pesanan berhasil dikirim, namun gagal pada pesanan berikutnya: ${(err as Error).message}`,
        );
      } else {
        setError((err as Error).message);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleWithdrawProposal = async (orderId: number, proposalId: number) => {
    setError('');
    setBusyId(orderId);
    try {
      await api.withdrawProposal(orderId, proposalId);
      onNotify('Update kondisi toko dibatalkan. Anda dapat mengirim update baru atau mengunggah struk.');
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const createListing = async (openCatalogAfter: boolean) => {
    setError('');
    if (!tripTitle.trim()) {
      setError('Judul PO / Etalase wajib diisi.');
      return;
    }
    try {
      const { trip: createdTrip } = await api.createTrip({
        title: tripTitle.trim(),
        fulfillmentMode: mode,
        originCity,
        destinationCountry: mode === 'ready_indo' ? 'Indonesia' : destinationCountry,
        destinationCity: mode === 'ready_indo' ? originCity : destinationCity,
        airportCode: mode === 'ready_indo' ? 'READY-ID' : airportCode,
        closePoDate,
        returnDate: mode === 'ready_indo' ? '' : returnDate,
        estShipDate,
        currencyCode: mode === 'ready_indo' ? 'IDR' : currencyCode,
        exchangeRateIdr: mode === 'ready_indo' ? 1 : exchangeRateIdr,
        feeType,
        feeValue,
        baggageTotalKg,
        supportedCouriers,
        acceptedCategories: acceptedCategories || 'Skincare & Beauty, Snack & Makanan',
        notes,
        coverImage: mode === 'ready_indo' ? '/images/bandung-bolen.jpg' : '/images/tokyo-matcha.jpg',
        catalogItems: firstItemTitle.trim()
          ? [
              {
                title: firstItemTitle.trim(),
                category:
                  acceptedCategories
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)[0] ||
                  canonicalCategories[0] ||
                  'Skincare & Beauty',
                foreignPrice: firstItemPrice,
                estWeightKg: 0.6,
                stockQty: 6,
                imageUrl: mode === 'ready_indo' ? '/images/bandung-bolen.jpg' : '/images/tokyo-matcha.jpg',
                description: notes || 'Produk pilihan langsung dari Jastiper.',
              },
            ]
          : [],
      });
      setShowCreateTrip(false);
      setTripTitle('');
      setFirstItemTitle('');
      setNotes('');
      onNotify(
        mode === 'ready_indo'
          ? 'Etalase Ready Indo berhasil dipublikasikan!'
          : 'Jadwal PO Handcarry berhasil dibuka!',
      );
      if (openCatalogAfter) {
        setActiveTab('listings');
        setCatalogTripTarget(createdTrip);
      }
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCreateListing = async (e: FormEvent) => {
    e.preventDefault();
    await createListing(false);
  };

  const handleQuickStatusChange = async (tripId: number, status: TripStatus) => {
    setBusyId(tripId);
    try {
      await api.updateTrip(tripId, { status });
      onNotify(`Status listing diubah menjadi ${status.toUpperCase()}.`);
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTrip = async (tripId: number) => {
    setBusyId(tripId);
    try {
      await api.deleteTrip(tripId);
      setConfirmDeleteTripId(null);
      onNotify('Listing jastip berhasil dihapus.');
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDisputeRefund = async (orderId: number) => {
    setBusyId(orderId);
    try {
      await api.respondDispute(orderId, {
        action: 'refund',
        message: 'Jastiper menyetujui refund penuh via Rekber.',
      });
      onNotify('Refund penuh disetujui. Dana Rekber dikembalikan ke Penitip.');
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Studio Jastiper</h1>
          <p className="page-subtitle">
            Halo, {user.name}. Buka PO Handcarry baru, pasarkan barang Ready Indo, dan proses
            pesanan dengan perlindungan Rekber.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowCreateTrip(true)}>
          <Plus size={18} />
          Buka Jastip Baru
        </button>
      </div>

      {/* Wallet & Escrow Summary Bar */}
      <div className="studio-wallet-bar">
        <div className="wallet-stat teal">
          <div className="wallet-stat-label">Saldo Dana Cair (Tersedia)</div>
          <div className="wallet-stat-val">{formatIDR(user.walletBalanceIdr)}</div>
        </div>
        <div className="wallet-stat">
          <div className="wallet-stat-label" style={{ color: 'var(--ink-secondary)' }}>
            Dana Ditahan di Rekber (Aktif)
          </div>
          <div className="wallet-stat-val" style={{ color: 'var(--brand-teal)' }}>
            {formatIDR(escrowHeldIdr)}
          </div>
        </div>
        <div className="wallet-stat">
          <div className="wallet-stat-label" style={{ color: 'var(--ink-secondary)' }}>
            Listing Aktif Anda
          </div>
          <div className="wallet-stat-val">{myTrips.length} Listing</div>
        </div>
      </div>

      {/* Studio Tabs */}
      <div className="segmented-control" style={{ marginBottom: 20 }}>
        <button
          type="button"
          className={`segmented-btn ${activeTab === 'orders' ? 'active' : ''}`}
          onClick={() => setActiveTab('orders')}
        >
          Pesanan Masuk ({jastiperOrders.length})
        </button>
        <button
          type="button"
          className={`segmented-btn ${activeTab === 'listings' ? 'active' : ''}`}
          onClick={() => setActiveTab('listings')}
        >
          Jastip &amp; Etalase Saya ({myTrips.length})
        </button>
      </div>

      {activeTab === 'listings' ? (
        <section aria-label="Jastip & Etalase Saya">
          <h2 style={{ fontSize: '1.3rem', marginBottom: 14 }}>
            Jastip &amp; Etalase Saya ({myTrips.length})
          </h2>

          {myTrips.length === 0 ? (
            <div className="empty-state">
              <strong>Belum ada listing Jastip</strong>
              <span>Klik &ldquo;Buka Jastip Baru&rdquo; untuk membuat PO Handcarry atau Etalase Ready Indo.</span>
            </div>
          ) : (
            <div className="studio-trip-grid">
              {myTrips.map((trip) => {
                const isReadyIndo = trip.fulfillmentMode === 'ready_indo';
                const activeOrderCount = jastiperOrders.filter(
                  (o) =>
                    o.tripId === trip.id &&
                    o.status !== 'COMPLETED' &&
                    o.status !== 'CANCELLED',
                ).length;

                return (
                  <article key={trip.id} className="studio-trip-card">
                    <div className="studio-trip-head">
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                          <span className="badge badge-teal">
                            {isReadyIndo ? <Package size={12} /> : <Plane size={12} />}
                            {isReadyIndo ? 'Ready Indo' : 'PO Handcarry'}
                          </span>
                          {!isReadyIndo && trip.airportCode && (
                            <span className="mono" style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                              {trip.airportCode} → CGK
                            </span>
                          )}
                          <span className={`badge ${trip.status === 'open' ? 'badge-teal' : 'badge-ink'}`}>
                            {trip.status.toUpperCase()}
                          </span>
                        </div>
                        <h3 style={{ fontSize: '1.1rem' }}>
                          {trip.title ||
                            (isReadyIndo
                              ? `Ready Indo · ${trip.destinationCity}`
                              : `${trip.destinationCity}, ${trip.destinationCountry}`)}
                        </h3>
                        <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
                          {isReadyIndo ? `Kota: ${trip.originCity}` : `${trip.destinationCity}, ${trip.destinationCountry} · Asal ${trip.originCity}`} ·{' '}
                          {formatFeeLabel(trip.feeType, trip.feeValue)}
                        </p>
                      </div>

                      <div className="field" style={{ minWidth: 155 }}>
                        <label htmlFor={`trip-status-${trip.id}`} style={{ fontSize: '0.75rem' }}>
                          Ubah Status Cepat
                        </label>
                        <select
                          id={`trip-status-${trip.id}`}
                          value={trip.status}
                          disabled={busyId === trip.id}
                          onChange={(e) =>
                            handleQuickStatusChange(trip.id, e.target.value as TripStatus)
                          }
                        >
                          <option value="open">Open</option>
                          <option value="closed">Closed</option>
                          <option value="in_transit">In Transit</option>
                          <option value="completed">Completed</option>
                        </select>
                      </div>
                    </div>

                    <div className="order-metrics">
                      <div>
                        <span className="metric-cell-label">Close PO / Promo</span>
                        <span className="metric-cell-value">{formatDateID(trip.closePoDate)}</span>
                      </div>
                      <div>
                        <span className="metric-cell-label">Est. Kirim Lokal</span>
                        <span className="metric-cell-value">{formatDateID(trip.estShipDate)}</span>
                      </div>
                      <div>
                        <span className="metric-cell-label">Bagasi / Kapasitas</span>
                        <span className="metric-cell-value mono">
                          {trip.baggageUsedKg} / {trip.baggageTotalKg} kg
                        </span>
                      </div>
                      <div>
                        <span className="metric-cell-label">Etalase &amp; Pesanan</span>
                        <span className="metric-cell-value">
                          {trip.catalogItems.length} item · {activeOrderCount} aktif
                        </span>
                      </div>
                    </div>

                    <div className="order-actions-row">
                      <span style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                        {trip.notes || 'Tidak ada catatan rute.'}
                      </span>

                      <div className="order-actions-btns">
                        <button
                          type="button"
                          className="btn btn-teal btn-sm"
                          onClick={() => setCatalogTripTarget(trip)}
                        >
                          <ShoppingBag size={15} />
                          Kelola Etalase ({trip.catalogItems.length})
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => setEditTripTarget(trip)}
                        >
                          <Pencil size={15} />
                          Edit Jastip
                        </button>
                        {confirmDeleteTripId === trip.id ? (
                          <>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={busyId === trip.id}
                              onClick={() => handleDeleteTrip(trip.id)}
                            >
                              Konfirmasi Hapus
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => setConfirmDeleteTripId(null)}
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={activeOrderCount > 0 || busyId === trip.id}
                            title={
                              activeOrderCount > 0
                                ? 'Tidak bisa dihapus karena masih ada pesanan aktif'
                                : 'Hapus listing Jastip'
                            }
                            onClick={() => setConfirmDeleteTripId(trip.id)}
                          >
                            <Trash2 size={15} />
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Fulfillment Queue */}
          <div className="studio-orders-toolbar">
            <h2 style={{ fontSize: '1.3rem', margin: 0 }}>
              Antrean Pesanan Masuk ({jastiperOrders.length})
            </h2>

            {jastiperOrders.length > 0 && (() => {
              const filterCounts: Record<StudioOrderFilter, number> = {
                all: jastiperOrders.length,
                action: 0,
                waiting: 0,
                done: 0,
              };
              for (const o of jastiperOrders) {
                filterCounts[classifyOrderFilter(o)] += 1;
              }
              return (
                <div className="filter-pills" role="group" aria-label="Filter status pesanan">
                  {(
                    [
                      { key: 'all', label: 'Semua' },
                      { key: 'action', label: 'Perlu Aksi' },
                      { key: 'waiting', label: 'Menunggu Penitip' },
                      { key: 'done', label: 'Selesai / Batal' },
                    ] as const
                  ).map((pill) => (
                    <button
                      key={pill.key}
                      type="button"
                      aria-pressed={orderStatusFilter === pill.key}
                      className={`filter-pill ${orderStatusFilter === pill.key ? 'active' : ''}`}
                      onClick={() => setOrderStatusFilter(pill.key)}
                    >
                      {pill.label} ({filterCounts[pill.key]})
                    </button>
                  ))}
                </div>
              );
            })()}
          </div>

          {error && shipTargets.length === 0 && !showCreateTrip && (
            <div className="alert-error" style={{ marginBottom: 14 }}>
              {error}
            </div>
          )}

          {jastiperOrders.length === 0 ? (
            <div className="empty-state">
              <strong>Belum ada pesanan masuk</strong>
              <span>Buka PO Handcarry atau listing Ready Indo untuk mulai menerima titipan.</span>
            </div>
          ) : (
            (() => {
              const groupedJastips = groupOrdersByJastipAndPenitip(
                jastiperOrders,
                myTrips,
                orderStatusFilter,
              );

              if (groupedJastips.length === 0) {
                return (
                  <div className="empty-state">
                    <strong>Tidak ada pesanan di filter ini</strong>
                    <span>Pilih filter lain untuk melihat daftar pesanan masuk Anda.</span>
                  </div>
                );
              }

              const isJastipExpanded = (group: JastipOrderGroup) =>
                expandedJastipOverrides[group.key] ?? group.defaultExpanded;

              const isPenitipExpanded = (jastipKey: string, penitip: PenitipOrderGroup) =>
                expandedPenitipOverrides[`${jastipKey}:${penitip.clientId}`] ??
                penitip.defaultExpanded;

              return (
                <div className="jastip-groups-list">
                  {groupedJastips.map((group) => {
                    const jastipOpen = isJastipExpanded(group);
                    const toggleJastip = () =>
                      setExpandedJastipOverrides((prev) => ({
                        ...prev,
                        [group.key]: !jastipOpen,
                      }));

                    return (
                      <section
                        key={group.key}
                        className={`jastip-group ${group.hasActiveOrders ? '' : 'is-done'}`}
                      >
                        <button
                          type="button"
                          className="jastip-group-header"
                          onClick={toggleJastip}
                          aria-expanded={jastipOpen}
                        >
                          <div className="jastip-group-main">
                            <span className="group-chevron" aria-hidden="true">
                              {jastipOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                            </span>
                            <div>
                              <div className="jastip-group-badges">
                                <span className="badge badge-teal">
                                  {group.fulfillmentMode === 'ready_indo' ? (
                                    <Package size={12} />
                                  ) : (
                                    <Plane size={12} />
                                  )}
                                  {group.fulfillmentMode === 'ready_indo'
                                    ? 'Ready Indo'
                                    : group.fulfillmentMode === 'custom'
                                      ? 'Custom Request'
                                      : 'PO Handcarry'}
                                </span>
                                {group.needsActionCount > 0 && (
                                  <span className="badge badge-amber">
                                    {group.needsActionCount} Perlu Aksi
                                  </span>
                                )}
                              </div>
                              <h3 className="jastip-group-title">{group.title}</h3>
                              <p className="jastip-group-meta">
                                {group.subtitle}
                                {group.trip
                                  ? ` · Tutup PO ${formatDateID(group.trip.closePoDate)} · Bagasi ${group.trip.baggageUsedKg}/${group.trip.baggageTotalKg} kg`
                                  : ''}
                              </p>
                            </div>
                          </div>

                          <div className="jastip-group-summary">
                            <span className="jastip-group-counts">
                              {group.penitipGroups.length} Penitip · {group.orderCount} Pesanan
                            </span>
                            <span className="mono jastip-group-total">
                              {formatIDR(group.totalIdr)}
                            </span>
                          </div>
                        </button>

                        {jastipOpen && (
                          <div className="jastip-group-body">
                            {group.penitipGroups.map((penitip) => {
                              const penitipKey = `${group.key}:${penitip.clientId}`;
                              const penitipOpen = isPenitipExpanded(group.key, penitip);
                              const togglePenitip = () =>
                                setExpandedPenitipOverrides((prev) => ({
                                  ...prev,
                                  [penitipKey]: !penitipOpen,
                                }));

                              return (
                                <div key={penitip.clientId} className="penitip-group">
                                  <div className="penitip-header">
                                    <button
                                      type="button"
                                      className="penitip-toggle-btn"
                                      onClick={togglePenitip}
                                      aria-expanded={penitipOpen}
                                    >
                                      <span className="group-chevron" aria-hidden="true">
                                        {penitipOpen ? (
                                          <ChevronDown size={16} />
                                        ) : (
                                          <ChevronRight size={16} />
                                        )}
                                      </span>
                                      <span className="avatar-circle avatar-sm" aria-hidden="true">
                                        {getInitials(penitip.clientName)}
                                      </span>
                                      <div className="penitip-identity">
                                        <strong>{penitip.clientName}</strong>
                                        <span>
                                          {penitip.clientCity} · {penitip.orders.length} item ·{' '}
                                          {penitip.totalWeightKg.toFixed(1)} kg ·{' '}
                                          <span className="mono">{formatIDR(penitip.totalIdr)}</span>
                                        </span>
                                      </div>
                                    </button>

                                    {penitip.readyToShipOrders.length >= 2 && (
                                      <button
                                        type="button"
                                        className="btn btn-primary btn-sm"
                                        onClick={() => {
                                          setShipTargets(penitip.readyToShipOrders);
                                          setCourier(
                                            group.fulfillmentMode === 'ready_indo'
                                              ? 'GoSend Instant'
                                              : 'JNE Regular',
                                          );
                                          setTrackingNumber('');
                                          setError('');
                                        }}
                                      >
                                        <Truck size={15} />
                                        Kirim Semua via 1 Resi ({penitip.readyToShipOrders.length})
                                      </button>
                                    )}
                                  </div>

                                  {penitipOpen && (
                                    <div className="penitip-orders-list">
                                      {penitip.orders.map((order) => {
                                        const isReadyIndo = order.fulfillmentMode === 'ready_indo';
                                        const waitingForDpSettlement =
                                          order.remainingAmountIdr > 0 ||
                                          order.escrowStatus === 'DP_HELD';
                                        const canShipNow = isOrderReadyToShip(order);
                                        const pendingProposal =
                                          order.status === 'PURCHASING'
                                            ? (order.proposals?.find(
                                                (p) => p.status === 'pending',
                                              ) ?? null)
                                            : null;

                                        return (
                                          <article key={order.id} className="order-card">
                                            <div className="order-card-head">
                                              <div>
                                                <div
                                                  style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 8,
                                                    flexWrap: 'wrap',
                                                    marginBottom: 4,
                                                  }}
                                                >
                                                  <span
                                                    className="mono"
                                                    style={{
                                                      fontWeight: 700,
                                                      fontSize: '0.86rem',
                                                      color: 'var(--brand-teal)',
                                                    }}
                                                  >
                                                    {order.orderCode}
                                                  </span>
                                                  <span className="badge badge-teal">
                                                    {isReadyIndo ? (
                                                      <Package size={12} />
                                                    ) : (
                                                      <Plane size={12} />
                                                    )}
                                                    {isReadyIndo
                                                      ? 'Ready Indo (Kurir Lokal)'
                                                      : 'PO Handcarry'}
                                                  </span>
                                                  {waitingForDpSettlement &&
                                                    order.status !== 'AWAITING_PAYMENT' &&
                                                    order.status !== 'PENDING_CONFIRMATION' &&
                                                    order.status !== 'CANCELLED' && (
                                                      <span className="badge badge-amber">
                                                        <AlertCircle size={12} />
                                                        Menunggu Pelunasan 50% (
                                                        {formatIDR(order.remainingAmountIdr)})
                                                      </span>
                                                    )}
                                                </div>
                                                <h3 style={{ fontSize: '1.12rem' }}>
                                                  {order.itemTitle}
                                                </h3>
                                                <p
                                                  style={{
                                                    fontSize: '0.86rem',
                                                    color: 'var(--ink-secondary)',
                                                    marginTop: 2,
                                                  }}
                                                >
                                                  Qty {order.quantity} · {order.estWeightKg} kg
                                                  {order.shippingAddress
                                                    ? ` · ${order.shippingAddress}`
                                                    : ''}
                                                </p>
                                              </div>
                                              <div style={{ textAlign: 'right' }}>
                                                <span
                                                  className="mono"
                                                  style={{ fontSize: '1.12rem', fontWeight: 700 }}
                                                >
                                                  {formatIDR(order.totalIdr)}
                                                </span>
                                                <span
                                                  style={{
                                                    display: 'block',
                                                    fontSize: '0.8rem',
                                                    color: 'var(--ink-muted)',
                                                  }}
                                                >
                                                  Masuk Rekber: {formatIDR(order.paidAmountIdr)}
                                                </span>
                                              </div>
                                            </div>

                                            <OrderTimeline
                                              fulfillmentMode={order.fulfillmentMode}
                                              status={order.status}
                                              escrowStatus={order.escrowStatus}
                                              remainingAmountIdr={order.remainingAmountIdr}
                                            />

                                            {order.trackingNumber && (
                                              <div className="order-meta-strip">
                                                <div>
                                                  <span className="metric-cell-label">
                                                    Kurir Lokal Terkirim
                                                  </span>
                                                  <span
                                                    className="metric-cell-value"
                                                    style={{
                                                      display: 'inline-flex',
                                                      alignItems: 'center',
                                                      gap: 6,
                                                    }}
                                                  >
                                                    <Truck size={15} color="var(--brand-teal)" />
                                                    {order.domesticCourier}
                                                  </span>
                                                </div>
                                                <div>
                                                  <span className="metric-cell-label">
                                                    No. Resi / Info Driver
                                                  </span>
                                                  <span className="metric-cell-value mono">
                                                    {order.trackingNumber}
                                                  </span>
                                                </div>
                                              </div>
                                            )}

                                            {pendingProposal && (
                                              <div className="pending-proposal-banner" role="status">
                                                <div className="pending-proposal-info">
                                                  <span className="pending-proposal-title">
                                                    <AlertCircle size={15} />
                                                    Update Kondisi Toko Terkirim — Menunggu Respons Penitip
                                                  </span>
                                                  <p className="pending-proposal-detail">
                                                    {pendingProposal.proposalType === 'OUT_OF_STOCK'
                                                      ? 'Usulan: Barang habis di toko (refund penuh).'
                                                      : pendingProposal.proposalType === 'SUBSTITUTE_ITEM'
                                                        ? `Usulan pengganti: ${pendingProposal.proposedTitle}${pendingProposal.proposedForeignPrice ? ` (${pendingProposal.proposedForeignPrice} ${order.currencyCode})` : ''}.`
                                                        : `Usulan harga baru: ${pendingProposal.proposedForeignPrice} ${order.currencyCode}.`}
                                                    {pendingProposal.reason
                                                      ? ` Alasan: ${pendingProposal.reason}`
                                                      : ''}
                                                  </p>
                                                </div>
                                                <button
                                                  type="button"
                                                  className="btn btn-danger-outline btn-sm"
                                                  disabled={busyId === order.id}
                                                  onClick={() =>
                                                    handleWithdrawProposal(
                                                      order.id,
                                                      pendingProposal.id,
                                                    )
                                                  }
                                                >
                                                  Batalkan Update
                                                </button>
                                              </div>
                                            )}

                                            <div className="order-actions-row">
                                              <span
                                                style={{
                                                  fontSize: '0.84rem',
                                                  color: 'var(--ink-secondary)',
                                                }}
                                              >
                                                {order.itemNotes || 'Tidak ada catatan tambahan.'}
                                              </span>

                                              <div className="order-actions-btns">
                                                {order.status === 'PENDING_CONFIRMATION' && (
                                                  <button
                                                    type="button"
                                                    className="btn btn-teal"
                                                    disabled={busyId === order.id}
                                                    onClick={() => handleConfirmOrder(order.id)}
                                                  >
                                                    <CheckCircle2 size={16} />
                                                    Terima &amp; Kunci Slot
                                                  </button>
                                                )}

                                                {order.status === 'PURCHASING' && (
                                                  <>
                                                    <button
                                                      type="button"
                                                      className="btn btn-outline btn-sm"
                                                      disabled={Boolean(pendingProposal)}
                                                      title={
                                                        pendingProposal
                                                          ? 'Sudah ada update kondisi toko yang menunggu respons Penitip'
                                                          : undefined
                                                      }
                                                      onClick={() => setProposalTarget(order)}
                                                    >
                                                      <AlertCircle size={15} />
                                                      {pendingProposal
                                                        ? 'Update Terkirim (Menunggu)'
                                                        : 'Info Toko / Harga'}
                                                    </button>
                                                    <button
                                                      type="button"
                                                      className={
                                                        isReadyIndo ? 'btn btn-outline' : 'btn btn-teal'
                                                      }
                                                      disabled={Boolean(pendingProposal)}
                                                      title={
                                                        pendingProposal
                                                          ? 'Terkunci sementara sampai Penitip merespons update kondisi toko'
                                                          : undefined
                                                      }
                                                      onClick={() => setReceiptTarget(order)}
                                                    >
                                                      <Receipt size={16} />
                                                      {isReadyIndo
                                                        ? 'Upload Foto Packing (Opsional)'
                                                        : 'Upload Struk & Handcarry'}
                                                    </button>
                                                  </>
                                                )}

                                                {order.status === 'DISPUTED' && (
                                                  <button
                                                    type="button"
                                                    className="btn btn-danger-outline btn-sm"
                                                    disabled={busyId === order.id}
                                                    onClick={() => handleDisputeRefund(order.id)}
                                                  >
                                                    Setujui Refund Penuh
                                                  </button>
                                                )}

                                                {canShipNow && (
                                                  <button
                                                    type="button"
                                                    className="btn btn-primary"
                                                    onClick={() => {
                                                      setShipTargets([order]);
                                                      setCourier(
                                                        isReadyIndo ? 'GoSend Instant' : 'JNE Regular',
                                                      );
                                                      setTrackingNumber('');
                                                      setError('');
                                                    }}
                                                  >
                                                    <Truck size={16} />
                                                    Kirim via Kurir Lokal (Input Resi)
                                                  </button>
                                                )}

                                                {!isReadyIndo &&
                                                  order.status === 'IN_TRANSIT' &&
                                                  waitingForDpSettlement && (
                                                    <button
                                                      type="button"
                                                      className="btn btn-outline"
                                                      disabled
                                                    >
                                                      Kirim Terkunci — Tunggu Pelunasan 50%
                                                    </button>
                                                  )}
                                              </div>
                                            </div>

                                            <OrderActivityLog order={order} />
                                          </article>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              );
            })()
          )}
        </>
      )}

      {/* Modal: Buka Jastip Baru (PO Handcarry vs Ready Indo) */}
      {showCreateTrip && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="create-trip-title">
          <div className="modal-sheet">
            <div className="modal-header">
              <div>
                <h2 id="create-trip-title" style={{ fontSize: '1.3rem' }}>
                  Buka Jastip Baru
                </h2>
                <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginTop: 3 }}>
                  Pilih mode PO Handcarry luar negeri atau Ready Indo (barang sendiri, kirim kurir lokal).
                </p>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setShowCreateTrip(false)}>
                <X size={18} />
              </button>
            </div>

            {error && <div className="alert-error">{error}</div>}

            <form onSubmit={handleCreateListing} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="segmented-control" style={{ width: '100%' }}>
                <button
                  type="button"
                  className={`segmented-btn ${mode === 'po_handcarry' ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => {
                    setMode('po_handcarry');
                    setFeeValue(65000);
                    setCurrencyCode('JPY');
                    setExchangeRateIdr(liveRates.JPY ?? CURRENCY_META.JPY.defaultRate);
                  }}
                >
                  <Plane size={15} /> PO Handcarry
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${mode === 'ready_indo' ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => {
                    setMode('ready_indo');
                    setFeeValue(0);
                    setCurrencyCode('IDR');
                    setExchangeRateIdr(1);
                  }}
                >
                  <Package size={15} /> Ready Indo
                </button>
              </div>

              <div className="form-grid">
                <div className="field field-full">
                  <label htmlFor="trip-title-input">Judul PO / Etalase</label>
                  <input
                    id="trip-title-input"
                    required
                    value={tripTitle}
                    onChange={(e) => setTripTitle(e.target.value)}
                    placeholder={
                      mode === 'ready_indo'
                        ? 'Contoh: Ready Indo Bolen & Cokelat Bandung'
                        : 'Contoh: PO Tokyo Ginza, Sneakers & Matcha Uji'
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="trip-origin">
                    {mode === 'ready_indo' ? 'Kota Pengiriman Lokal' : 'Kota Kepulangan (Indonesia)'}
                  </label>
                  <SearchableSelect
                    id="trip-origin"
                    required
                    value={originCity}
                    placeholder="Pilih atau ketik kota..."
                    options={cities.map((c) => ({ value: c.name, label: c.name }))}
                    onChange={(val) => setOriginCity(val)}
                  />
                </div>

                {mode === 'po_handcarry' && (
                  <>
                    <div className="field">
                      <label htmlFor="trip-hub">Bandara / Kode IATA (Auto-Fill)</label>
                      <SearchableSelect<AirportHub>
                        id="trip-hub"
                        required
                        value={airportHubQuery}
                        placeholder="Ketik Tokyo, Seoul, NRT, ICN..."
                        options={airports
                          .filter((a) => a.country !== 'Indonesia')
                          .map((a) => ({
                            value: a.iata,
                            label: `${a.city} (${a.iata}) — ${a.airportName}`,
                            sublabel: `${a.country} · ${a.currencyCode}`,
                            data: a,
                          }))}
                        onChange={(val, opt) => {
                          const upper = val.toUpperCase();
                          setAirportHubQuery(upper);
                          setAirportCode(upper);
                          if (opt?.data) {
                            const hub = opt.data;
                            setDestinationCountry(hub.country);
                            setDestinationCity(hub.city);
                            setAirportCode(hub.iata);
                            setCurrencyCode(hub.currencyCode);
                            setExchangeRateIdr(
                              liveRates[hub.currencyCode] ??
                                CURRENCY_META[hub.currencyCode].defaultRate,
                            );
                          }
                        }}
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="trip-country">Negara Tujuan</label>
                      <SearchableSelect
                        id="trip-country"
                        required
                        value={destinationCountry}
                        placeholder="Pilih atau ketik negara..."
                        options={countries.map((c) => ({
                          value: c.name,
                          label: c.name,
                          sublabel: `${c.code} · ${c.currencyCode}`,
                          data: c,
                        }))}
                        onChange={(val, opt) => {
                          setDestinationCountry(val);
                          const matched = opt?.data as { currencyCode?: CurrencyCode } | undefined;
                          if (matched?.currencyCode) {
                            const curr = matched.currencyCode;
                            setCurrencyCode(curr);
                            setExchangeRateIdr(liveRates[curr] ?? CURRENCY_META[curr].defaultRate);
                          }
                        }}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="trip-city">Kota Negara Tujuan</label>
                      <SearchableSelect
                        id="trip-city"
                        required
                        value={destinationCity}
                        placeholder="Pilih atau ketik kota..."
                        options={Array.from(
                          new Map(
                            airports
                              .filter(
                                (a) =>
                                  !destinationCountry ||
                                  a.country.toLowerCase() === destinationCountry.toLowerCase(),
                              )
                              .map((a) => [a.city, a]),
                          ).values(),
                        ).map((a) => ({
                          value: a.city,
                          label: a.city,
                          sublabel: `${a.iata} · ${a.country}`,
                          data: a,
                        }))}
                        onChange={(val, opt) => {
                          setDestinationCity(val);
                          const hub = opt?.data as AirportHub | undefined;
                          if (hub) {
                            setAirportCode(hub.iata);
                            setAirportHubQuery(hub.iata);
                          }
                        }}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="trip-rate">
                        Kurs Jastiper (Rp / 1 {currencyCode}){' '}
                        {ratesSource === 'live' && (
                          <span className="badge badge-teal" style={{ marginLeft: 4 }}>
                            Kurs Live
                          </span>
                        )}
                      </label>
                      <input
                        id="trip-rate"
                        type="number"
                        required
                        min={1}
                        value={exchangeRateIdr}
                        onChange={(e) => setExchangeRateIdr(Number(e.target.value))}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="trip-close">Tanggal Close PO</label>
                      <input
                        id="trip-close"
                        type="date"
                        required
                        value={closePoDate}
                        onChange={(e) => setClosePoDate(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="trip-return">Tanggal Pulang ke Indonesia</label>
                      <input
                        id="trip-return"
                        type="date"
                        required
                        min={closePoDate}
                        value={returnDate}
                        onChange={(e) => setReturnDate(e.target.value)}
                      />
                    </div>
                  </>
                )}

                <div className="field">
                  <label htmlFor="trip-feetype">Skema Fee Jastiper</label>
                  <select
                    id="trip-feetype"
                    value={feeType}
                    onChange={(e) => setFeeType(e.target.value as FeeType)}
                  >
                    <option value="flat">Flat per Item (Rp)</option>
                    <option value="percent">Persentase (%)</option>
                    {mode === 'po_handcarry' && <option value="per_kg">Per Kg Bagasi (Rp/kg)</option>}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="trip-feeval">
                    Nilai Fee {mode === 'ready_indo' ? '(0 untuk All-In)' : ''}
                  </label>
                  <input
                    id="trip-feeval"
                    type="number"
                    min={0}
                    value={feeValue}
                    onChange={(e) => setFeeValue(Number(e.target.value))}
                  />
                </div>

                <div className="field">
                  <label htmlFor="trip-kg">
                    {mode === 'ready_indo' ? 'Kapasitas Stok (kg)' : 'Kuota Bagasi (kg)'}
                  </label>
                  <input
                    id="trip-kg"
                    type="number"
                    min={1}
                    value={baggageTotalKg}
                    onChange={(e) => setBaggageTotalKg(Number(e.target.value))}
                  />
                </div>

                <div className="field">
                  <label htmlFor="trip-shipdate">Estimasi Mulai Kirim Lokal</label>
                  <input
                    id="trip-shipdate"
                    type="date"
                    required
                    value={estShipDate}
                    onChange={(e) => setEstShipDate(e.target.value)}
                  />
                </div>

                <div className="field field-full">
                  <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
                    Kategori Barang Diterima
                  </span>
                  <MultiChipSelect
                    options={canonicalCategories}
                    value={acceptedCategories}
                    onChange={setAcceptedCategories}
                    ariaLabel="Kategori Barang Diterima"
                  />
                </div>

                <div className="field field-full">
                  <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
                    Kurir Lokal yang Didukung
                  </span>
                  <MultiChipSelect
                    options={canonicalCouriers}
                    value={supportedCouriers}
                    onChange={setSupportedCouriers}
                    ariaLabel="Kurir Lokal Didukung"
                  />
                </div>

                <div className="field field-full">
                  <label htmlFor="trip-item1">Produk Etalase Unggulan (Opsional)</label>
                  <input
                    id="trip-item1"
                    value={firstItemTitle}
                    onChange={(e) => setFirstItemTitle(e.target.value)}
                    placeholder={
                      mode === 'ready_indo'
                        ? 'Contoh: Royce Nama Chocolate Ready Jakarta'
                        : 'Contoh: Tokyo Banana Original 8pcs'
                    }
                  />
                </div>

                {firstItemTitle.trim() && (
                  <div className="field">
                    <label htmlFor="trip-item1-price">
                      Harga Produk ({mode === 'ready_indo' ? 'IDR' : currencyCode})
                    </label>
                    <input
                      id="trip-item1-price"
                      type="number"
                      min={1}
                      value={firstItemPrice}
                      onChange={(e) => setFirstItemPrice(Number(e.target.value))}
                    />
                  </div>
                )}

                <div className="field field-full">
                  <label htmlFor="trip-notes">Catatan &amp; Rute Belanja / Pengiriman</label>
                  <textarea
                    id="trip-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={
                      mode === 'ready_indo'
                        ? 'Jelaskan kondisi barang ready stock & jam kirim kurir lokal.'
                        : 'Cantumkan area belanja (Ginza, Myeongdong, Orchard) dan kebijakan struk.'
                    }
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-teal"
                  onClick={() => createListing(true)}
                >
                  <ShoppingBag size={16} />
                  Buat &amp; Lanjut Isi Etalase
                </button>
                <button type="submit" className="btn btn-primary">
                  {mode === 'ready_indo' ? 'Publikasikan Etalase Ready Indo' : 'Buka PO Handcarry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Jastip */}
      {editTripTarget && (
        <EditTripModal
          trip={editTripTarget}
          onClose={() => setEditTripTarget(null)}
          onSaved={() => {
            setEditTripTarget(null);
            onNotify('Detail listing Jastip berhasil diperbarui!');
            onRefresh();
          }}
        />
      )}

      {/* Modal: Kelola Etalase Katalog */}
      {catalogTripTarget && (
        <CatalogManagerModal
          trip={catalogTripTarget}
          onClose={() => setCatalogTripTarget(null)}
          onUpdated={(updatedTrip) => {
            setCatalogTripTarget(updatedTrip);
            onRefresh();
          }}
          onNotify={onNotify}
        />
      )}

      {/* Modal: Update Kondisi Toko (Harga / Pengganti / Habis) */}
      {proposalTarget && (
        <OrderProposalModal
          order={proposalTarget}
          onClose={() => setProposalTarget(null)}
          onSubmitted={() => {
            setProposalTarget(null);
            onNotify('Update kondisi toko terkirim! Menunggu persetujuan Penitip.');
            onRefresh();
          }}
        />
      )}

      {/* Receipt / Packing Photo Modal */}
      {receiptTarget && (
        <ReceiptUploadModal
          order={receiptTarget}
          onClose={() => setReceiptTarget(null)}
          onUploaded={() => {
            setReceiptTarget(null);
            onNotify(
              receiptTarget.fulfillmentMode === 'ready_indo'
                ? 'Foto barang / packing tersimpan! Kini Anda dapat mengirim via kurir lokal.'
                : 'Struk belanja diunggah! Status berubah ke Dibawa Pulang (Handcarry).',
            );
            onRefresh();
          }}
        />
      )}

      {/* Local Courier Dispatch Modal */}
      {shipTargets.length > 0 && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ship-modal-title">
          <div className="modal-sheet" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <div>
                <h2 id="ship-modal-title" style={{ fontSize: '1.25rem' }}>
                  {shipTargets.length > 1
                    ? `Input Resi Kurir Lokal (${shipTargets.length} Pesanan)`
                    : 'Input Resi Kurir Lokal'}
                </h2>
                <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginTop: 3 }}>
                  {shipTargets.length > 1
                    ? `Penitip: ${shipTargets[0].clientName} · ${shipTargets.map((o) => o.orderCode).join(', ')}`
                    : `${shipTargets[0].orderCode} · ${shipTargets[0].itemTitle}`}
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                aria-label="Tutup"
                onClick={() => setShipTargets([])}
              >
                <X size={18} />
              </button>
            </div>

            {shipTargets.length > 1 && (
              <div className="batch-ship-list">
                {shipTargets.map((o) => (
                  <div key={o.id} className="batch-ship-item">
                    <span className="mono">{o.orderCode}</span>
                    <span>{o.itemTitle}</span>
                  </div>
                ))}
              </div>
            )}

            {error && <div className="alert-error">{error}</div>}

            <form onSubmit={handleShipSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label htmlFor="ship-courier">Pilih Kurir Lokal</label>
                <select
                  id="ship-courier"
                  value={courier}
                  onChange={(e) => setCourier(e.target.value)}
                >
                  {canonicalCouriers.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="ship-resi">No. Resi / Kode Booking / Info Driver</label>
                <input
                  id="ship-resi"
                  required
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="Contoh: JP1234567890 atau GoSend #GK-4421"
                />
              </div>

              <button type="submit" className="btn btn-primary" disabled={busyId !== null}>
                <Truck size={17} />
                Simpan Resi &amp; Kirim
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
