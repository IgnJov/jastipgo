import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Briefcase,
  Camera,
  Check,
  CheckCircle2,
  Lock,
  Package,
  Pencil,
  Plane,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  StickyNote,
  Store,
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
import { AffixInput, FormField, FormSection, PresetChips, StyledSelect } from '../components/ui/FormPrimitives';
import {
  buildClientBundles,
  buildShoppingItems,
  filterAndSortStudioOrders,
  getOrderStage,
  getOrderStageCounts,
  hasPendingStoreProposal,
  isOrderReadyToShip,
  type GranularOrderStage,
  type StudioOrderSort,
} from '../utils/orderGrouping';
import { ReceiptUploadModal } from '../components/ReceiptUploadModal';
import { BulkReceiptModal } from '../components/BulkReceiptModal';
import { EditTripModal } from '../components/EditTripModal';
import { CatalogManagerModal } from '../components/CatalogManagerModal';
import { OrderProposalModal } from '../components/OrderProposalModal';
import { StudioOrderDrawer, type DrawerContextState } from '../components/StudioOrderDrawer';
import { ShareTripModal } from '../components/ShareTripModal';

interface JastiperStudioPageProps {
  user: User | null;
  escrowHeldIdr: number;
  orders: Order[];
  myTrips: Trip[];
  loading?: boolean;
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

function getStudioStatusBadge(order: Order): { text: string; className: string } {
  if (order.status === 'DISPUTED') return { text: 'Komplain Aktif', className: 'badge-crimson' };
  if (order.status === 'PENDING_CONFIRMATION') {
    return { text: 'Perlu Konfirmasi', className: 'badge-amber' };
  }
  if (order.status === 'PURCHASING' && hasPendingStoreProposal(order)) {
    return { text: 'Terkunci Update Toko', className: 'badge-amber' };
  }
  if (isOrderReadyToShip(order)) return { text: 'Siap Kirim Lokal', className: 'badge-emerald' };
  if (order.status === 'PURCHASING') return { text: 'Sedang Dibeli', className: 'badge-teal' };
  if (order.status === 'IN_TRANSIT') return { text: 'Tunggu Pelunasan DP', className: 'badge-ink' };
  if (order.status === 'AWAITING_PAYMENT') return { text: 'Tunggu Bayar DP', className: 'badge-ink' };
  if (order.status === 'SHIPPED_LOCAL') return { text: 'Dikirim Kurir Lokal', className: 'badge-teal' };
  if (order.status === 'COMPLETED') return { text: 'Selesai', className: 'badge-emerald' };
  return { text: 'Dibatalkan', className: 'badge-ink' };
}

export function JastiperStudioPage({
  user,
  escrowHeldIdr,
  orders,
  myTrips,
  loading = false,
  onRefresh,
  onRequireAuth,
  onNotify,
}: JastiperStudioPageProps) {
  const [activeTab, setActiveTab] = useState<'orders' | 'listings'>('orders');
  const [showCreateTrip, setShowCreateTrip] = useState(false);
  const [editTripTarget, setEditTripTarget] = useState<Trip | null>(null);
  const [catalogTripTarget, setCatalogTripTarget] = useState<Trip | null>(null);
  const [shareTripTarget, setShareTripTarget] = useState<Trip | null>(null);
  const [proposalTarget, setProposalTarget] = useState<Order | null>(null);
  const [confirmDeleteTripId, setConfirmDeleteTripId] = useState<number | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<Order | null>(null);
  const [bulkReceiptTarget, setBulkReceiptTarget] = useState<{
    orders: Order[];
    itemLabel?: string;
  } | null>(null);
  const [shipTargets, setShipTargets] = useState<Order[]>([]);
  const [courier, setCourier] = useState(LOCAL_COURIERS[0]);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [error, setError] = useState('');
  const [disputeReplies, setDisputeReplies] = useState<Record<number, string>>({});

  // High-volume Pesanan Masuk state
  const [orderViewMode, setOrderViewMode] = useState<'orders' | 'clients' | 'shopping'>('orders');
  const [tripFilter, setTripFilter] = useState<string>('all');
  const [orderSearchInput, setOrderSearchInput] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStage, setOrderStage] = useState<GranularOrderStage>('all');
  const [orderSort, setOrderSort] = useState<StudioOrderSort>('action_first');
  const [orderPage, setOrderPage] = useState(1);
  const [orderPageSize, setOrderPageSize] = useState(25);
  const [selectedOrderIds, setSelectedOrderIds] = useState<number[]>([]);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [drawerState, setDrawerState] = useState<DrawerContextState | null>(null);
  const [bulkBanner, setBulkBanner] = useState<{
    type: 'ok' | 'warn';
    title: string;
    detail?: string;
  } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setOrderSearch(orderSearchInput);
      setOrderPage(1);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [orderSearchInput]);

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
  const [allowCustomItems, setAllowCustomItems] = useState(true);
  const [firstItemPrice, setFirstItemPrice] = useState(185000);

  useEffect(() => {
    if (mode === 'po_handcarry' && ratesSource === 'live' && liveRates[currencyCode]) {
      setExchangeRateIdr((prev) => (prev === 110 ? liveRates[currencyCode] : prev));
    }
  }, [mode, ratesSource, liveRates, currencyCode]);

  useEffect(() => {
    if (!showCreateTrip && shipTargets.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowCreateTrip(false);
        setShipTargets([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCreateTrip, shipTargets.length]);

  const jastiperOrders = useMemo(
    () => (user ? orders.filter((o) => o.jastiperId === user.id) : []),
    [orders, user],
  );

  const scopedOrders = useMemo(
    () =>
      filterAndSortStudioOrders(jastiperOrders, {
        tripFilter,
        stage: 'all',
        search: orderSearch,
        sort: orderSort,
      }),
    [jastiperOrders, tripFilter, orderSearch, orderSort],
  );

  const stageCounts = useMemo(() => getOrderStageCounts(scopedOrders), [scopedOrders]);

  const filteredOrders = useMemo(
    () =>
      filterAndSortStudioOrders(jastiperOrders, {
        tripFilter,
        stage: orderStage,
        search: orderSearch,
        sort: orderSort,
      }),
    [jastiperOrders, tripFilter, orderStage, orderSearch, orderSort],
  );

  const clientBundles = useMemo(
    () => buildClientBundles(filteredOrders, myTrips),
    [filteredOrders, myTrips],
  );

  const shoppingItems = useMemo(
    () => buildShoppingItems(filteredOrders, myTrips),
    [filteredOrders, myTrips],
  );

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

  const handleBulkConfirm = async (explicitIds?: number[]) => {
    const ids = explicitIds ?? selectedOrderIds;
    if (ids.length === 0) return;
    setBulkBusy(true);
    setError('');
    try {
      const res = await api.bulkConfirmOrders(ids);
      if (!explicitIds) setSelectedOrderIds([]);
      setBulkBanner({
        type: res.skipped.length > 0 ? 'warn' : 'ok',
        title: `${res.succeeded.length} pesanan dikonfirmasi & dikunci slotnya${
          res.skipped.length > 0 ? `, ${res.skipped.length} dilewati` : ''
        }.`,
        detail:
          res.skipped.length > 0
            ? `Dilewati: ${res.skipped.map((s) => `${s.orderCode} (${s.reason})`).join(', ')}`
            : 'Penitip langsung menerima notifikasi untuk pembayaran ke Rekber.',
      });
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBulkBusy(false);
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
        allowCustomItems,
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
      setAllowCustomItems(true);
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

  const handleRespondDispute = async (
    orderId: number,
    resolution: 'RESEND_OR_KEEP' | 'REFUND',
  ) => {
    if (resolution === 'REFUND') {
      await handleDisputeRefund(orderId);
      return;
    }
    setBusyId(orderId);
    try {
      const msg =
        (disputeReplies[orderId] ?? '').trim() ||
        'Jastiper siap membantu solusi komplain via Rekber.';
      await api.respondDispute(orderId, { action: 'respond', message: msg });
      onNotify('Tanggapan komplain terkirim ke Penitip.');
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
          <div className="wallet-stat-val">
            {loading && myTrips.length === 0 ? '— Listing' : `${myTrips.length} Listing`}
          </div>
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
                          className="btn btn-outline btn-sm"
                          onClick={() => setShareTripTarget(trip)}
                        >
                          <QrCode size={15} />
                          Bagikan QR
                        </button>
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
          {/* High-Volume Fulfillment Queue */}
          <div className="studio-orders-toolbar">
            <div>
              <h2 style={{ fontSize: '1.3rem', margin: 0 }}>
                Antrean Pesanan Masuk ({jastiperOrders.length})
              </h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
                Klik baris untuk buka Detail Drawer tanpa kehilangan posisi scroll.
              </p>
            </div>

            <div className="studio-view-tabs" role="tablist" aria-label="Mode tampilan pesanan">
              {(
                [
                  { key: 'orders', label: 'Per Pesanan' },
                  { key: 'clients', label: 'Per Penitip' },
                  { key: 'shopping', label: 'Rekap Belanja' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={orderViewMode === tab.key}
                  className={`studio-view-tab ${orderViewMode === tab.key ? 'active' : ''}`}
                  onClick={() => {
                    setOrderViewMode(tab.key);
                    setOrderPage(1);
                    setSelectedOrderIds([]);
                    setDrawerState(null);
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {jastiperOrders.length === 0 ? (
            <div className="empty-state">
              <strong>Belum ada pesanan masuk</strong>
              <span>Buka PO Handcarry atau listing Ready Indo untuk mulai menerima titipan.</span>
            </div>
          ) : (() => {
            const scopeRevenueIdr = scopedOrders.reduce(
              (sum, o) => (o.status === 'CANCELLED' ? sum : sum + o.totalIdr),
              0,
            );
            const hasActiveFilters =
              tripFilter !== 'all' || orderSearchInput.trim() !== '' || orderStage !== 'all';

            const activeList =
              orderViewMode === 'orders'
                ? filteredOrders
                : orderViewMode === 'clients'
                  ? clientBundles
                  : shoppingItems;
            const totalItems = activeList.length;
            const totalPages = Math.max(1, Math.ceil(totalItems / orderPageSize));
            const safePage = Math.min(orderPage, totalPages);
            const pageStart = (safePage - 1) * orderPageSize;
            const pageEnd = Math.min(totalItems, pageStart + orderPageSize);

            const pagedOrders = filteredOrders.slice(pageStart, pageStart + orderPageSize);
            const pagedBundles = clientBundles.slice(pageStart, pageStart + orderPageSize);
            const pagedShopping = shoppingItems.slice(pageStart, pageStart + orderPageSize);

            const selectedSet = new Set(selectedOrderIds);
            const allPageSelected =
              orderViewMode === 'orders' &&
              pagedOrders.length > 0 &&
              pagedOrders.every((o) => selectedSet.has(o.id));
            const allMatchingSelected =
              orderViewMode === 'orders' &&
              filteredOrders.length > 0 &&
              filteredOrders.every((o) => selectedSet.has(o.id));

            const toggleOrderSelection = (id: number) => {
              setSelectedOrderIds((prev) =>
                prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
              );
            };

            const togglePageSelection = (checked: boolean) => {
              const pageIds = pagedOrders.map((o) => o.id);
              setSelectedOrderIds((prev) => {
                if (checked) {
                  return Array.from(new Set([...prev, ...pageIds]));
                }
                const pageIdSet = new Set(pageIds);
                return prev.filter((id) => !pageIdSet.has(id));
              });
            };

            const resetAllOrderFilters = () => {
              setTripFilter('all');
              setOrderSearchInput('');
              setOrderSearch('');
              setOrderStage('all');
              setOrderSort('action_first');
              setOrderPage(1);
            };

            const selectedOrders = jastiperOrders.filter((o) => selectedSet.has(o.id));
            const confirmableSelectedCount = selectedOrders.filter(
              (o) => o.status === 'PENDING_CONFIRMATION',
            ).length;
            const receiptSelectedCount = selectedOrders.filter(
              (o) =>
                o.status === 'PURCHASING' &&
                !isOrderReadyToShip(o) &&
                !hasPendingStoreProposal(o),
            ).length;

            const tripMap = new Map<number, Trip>(myTrips.map((t) => [t.id, t]));
            const hasCustomOrders = jastiperOrders.some((o) => o.tripId == null);

            return (
              <div className="studio-highvol-stack">
                {/* Interactive Summary KPI Shortcuts */}
                <div className="studio-kpi-strip" role="group" aria-label="Ringkasan antrean">
                  {(
                    [
                      {
                        stage: 'confirm' as const,
                        label: 'Perlu Konfirmasi',
                        val: String(stageCounts.confirm),
                        unit: 'order',
                        mono: false,
                      },
                      {
                        stage: 'purchasing' as const,
                        label: 'Antrean Belanja',
                        val: String(stageCounts.purchasing),
                        unit: 'siap dibeli',
                        mono: false,
                      },
                      {
                        stage: 'ready_ship' as const,
                        label: 'Siap Kirim Lokal',
                        val: String(stageCounts.ready_ship),
                        unit: 'lunas & ready',
                        mono: false,
                      },
                      {
                        stage: 'all' as const,
                        label: 'Total Omzet Scope',
                        val: formatIDR(scopeRevenueIdr),
                        unit: `${stageCounts.all} order`,
                        mono: true,
                      },
                    ] as const
                  ).map((kpi) => {
                    const active = orderStage === kpi.stage;
                    return (
                      <button
                        key={kpi.stage}
                        type="button"
                        aria-pressed={active}
                        className={`studio-kpi-card ${active ? 'active' : ''}`}
                        onClick={() => {
                          setOrderStage(kpi.stage);
                          setOrderPage(1);
                        }}
                      >
                        <div className="studio-kpi-top">
                          <span>{kpi.label}</span>
                          {active && <span className="studio-kpi-active-tag">Aktif</span>}
                        </div>
                        <div className={`studio-kpi-val ${kpi.mono ? 'mono' : ''}`}>
                          <strong>{kpi.val}</strong>
                          {!kpi.mono && <span>{kpi.unit}</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Sticky Filter & Scope Bar */}
                <div className="studio-sticky-filter-bar">
                  <div className="studio-mobile-search-row">
                    <div className="studio-search-wrap">
                      <Search size={15} className="studio-search-icon" aria-hidden="true" />
                      <input
                        type="search"
                        aria-label="Cari pesanan"
                        placeholder="Cari kode JG-, penitip, barang, kota..."
                        value={orderSearchInput}
                        onChange={(e) => setOrderSearchInput(e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm studio-mobile-filter-btn"
                      aria-expanded={mobileFiltersOpen}
                      onClick={() => setMobileFiltersOpen((v) => !v)}
                    >
                      <SlidersHorizontal size={14} />
                      Filter
                    </button>
                  </div>

                  <div
                    className={`studio-filter-controls ${
                      mobileFiltersOpen ? 'is-mobile-open' : ''
                    }`}
                  >
                    <select
                      aria-label="Filter Jastip"
                      value={tripFilter}
                      onChange={(e) => {
                        setTripFilter(e.target.value);
                        setOrderPage(1);
                      }}
                    >
                      <option value="all">Semua Jastip ({myTrips.length} Trip)</option>
                      {myTrips.map((t) => (
                        <option key={t.id} value={String(t.id)}>
                          {t.title || `${t.destinationCity} (${t.airportCode})`}
                        </option>
                      ))}
                      {hasCustomOrders && (
                        <option value="custom">Pesanan Custom (Papan Titip Barang)</option>
                      )}
                    </select>

                    <div className="studio-search-wrap studio-desktop-search">
                      <Search size={15} className="studio-search-icon" aria-hidden="true" />
                      <input
                        type="search"
                        aria-label="Cari pesanan"
                        placeholder="Cari kode JG-, nama penitip, barang, atau kota..."
                        value={orderSearchInput}
                        onChange={(e) => setOrderSearchInput(e.target.value)}
                      />
                    </div>

                    <select
                      aria-label="Urutkan pesanan"
                      value={orderSort}
                      onChange={(e) => {
                        setOrderSort(e.target.value as StudioOrderSort);
                        setOrderPage(1);
                      }}
                    >
                      <option value="action_first">Urutkan: Perlu Aksi Dulu</option>
                      <option value="newest">Urutkan: Terbaru</option>
                      <option value="client_asc">Urutkan: Nama Penitip (A–Z)</option>
                      <option value="value_desc">Urutkan: Nilai Tertinggi</option>
                    </select>
                  </div>

                  <div className="studio-stage-row">
                    <div className="studio-stage-pills" role="group" aria-label="Filter tahap pesanan">
                      {(
                        [
                          { key: 'all', label: 'Semua' },
                          { key: 'confirm', label: 'Perlu Konfirmasi' },
                          { key: 'purchasing', label: 'Belanja' },
                          { key: 'ready_ship', label: 'Siap Kirim' },
                          { key: 'waiting', label: 'Menunggu' },
                          { key: 'disputed', label: 'Komplain' },
                          { key: 'done', label: 'Selesai' },
                        ] as const
                      ).map((pill) => (
                        <button
                          key={pill.key}
                          type="button"
                          aria-pressed={orderStage === pill.key}
                          className={`filter-pill ${orderStage === pill.key ? 'active' : ''}`}
                          onClick={() => {
                            setOrderStage(pill.key);
                            setOrderPage(1);
                          }}
                        >
                          {pill.label} ({stageCounts[pill.key]})
                        </button>
                      ))}
                    </div>

                    {hasActiveFilters && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={resetAllOrderFilters}
                      >
                        <RotateCcw size={13} />
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {error && shipTargets.length === 0 && !showCreateTrip && (
                  <div className="alert-error">{error}</div>
                )}

                {bulkBanner && (
                  <div
                    role="status"
                    className={`studio-bulk-banner ${
                      bulkBanner.type === 'warn' ? 'is-warn' : 'is-ok'
                    }`}
                  >
                    <div>
                      <strong>{bulkBanner.title}</strong>
                      {bulkBanner.detail && <p>{bulkBanner.detail}</p>}
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Tutup notifikasi"
                      onClick={() => setBulkBanner(null)}
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}

                {orderViewMode === 'orders' &&
                  allPageSelected &&
                  filteredOrders.length > pagedOrders.length && (
                    <div className="studio-select-all-banner">
                      {allMatchingSelected ? (
                        <>
                          <span>
                            Semua <strong>{filteredOrders.length}</strong> pesanan yang cocok sedang
                            dipilih.
                          </span>
                          <button
                            type="button"
                            className="studio-link-btn"
                            onClick={() => setSelectedOrderIds([])}
                          >
                            Batalkan pilihan
                          </button>
                        </>
                      ) : (
                        <>
                          <span>
                            Semua <strong>{pagedOrders.length}</strong> pesanan di halaman ini
                            dipilih.
                          </span>
                          <button
                            type="button"
                            className="studio-link-btn"
                            onClick={() =>
                              setSelectedOrderIds(filteredOrders.map((o) => o.id))
                            }
                          >
                            Pilih semua {filteredOrders.length} pesanan yang cocok
                          </button>
                        </>
                      )}
                    </div>
                  )}

                {/* Main Data Surface */}
                <div className="studio-table-surface">
                  <div className="studio-table-meta">
                    <span>
                      Mode{' '}
                      <strong>
                        {orderViewMode === 'orders'
                          ? 'Per Pesanan'
                          : orderViewMode === 'clients'
                            ? 'Per Penitip'
                            : 'Rekap Belanja'}
                      </strong>{' '}
                      · Klik baris untuk buka Detail Drawer
                    </span>
                    <span className="mono">{totalItems} item cocok</span>
                  </div>

                  {totalItems === 0 ? (
                    <div className="empty-state" style={{ border: 'none', boxShadow: 'none' }}>
                      <strong>Tidak ada pesanan di filter ini</strong>
                      <span>Ubah filter atau cari kata kunci lain untuk melihat pesanan.</span>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={resetAllOrderFilters}
                        >
                          Reset Semua Filter
                        </button>
                      )}
                    </div>
                  ) : orderViewMode === 'orders' ? (
                    <>
                      {/* Desktop Table: Per Pesanan */}
                      <div className="studio-desktop-table-wrap">
                        <table className="studio-data-table">
                          <thead>
                            <tr>
                              <th style={{ width: 42 }}>
                                <input
                                  type="checkbox"
                                  checked={allPageSelected}
                                  onChange={(e) => togglePageSelection(e.target.checked)}
                                  aria-label="Pilih semua di halaman ini"
                                />
                              </th>
                              <th>Kode / Rute</th>
                              <th>Penitip</th>
                              <th>Barang &amp; Berat</th>
                              <th>Status</th>
                              <th style={{ textAlign: 'right' }}>Total / Rekber</th>
                              <th style={{ textAlign: 'right' }}>Aksi Cepat</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pagedOrders.map((order) => {
                              const badge = getStudioStatusBadge(order);
                              const trip = order.tripId != null ? tripMap.get(order.tripId) : null;
                              const routeLabel = trip
                                ? trip.fulfillmentMode === 'ready_indo'
                                  ? trip.originCity
                                  : `${trip.airportCode || trip.destinationCity} → CGK`
                                : 'Custom';
                              const checked = selectedSet.has(order.id);
                              const isDrawerActive =
                                drawerState?.type === 'order' && drawerState.id === order.id;
                              const pendingProposal =
                                order.status === 'PURCHASING' && hasPendingStoreProposal(order);
                              const canShipNow = isOrderReadyToShip(order);
                              const isReadyIndo = order.fulfillmentMode === 'ready_indo';

                              const openDrawer = () =>
                                setDrawerState({
                                  type: 'order',
                                  id: order.id,
                                  listKeys: filteredOrders.map((o) => o.id),
                                });

                              return (
                                <tr
                                  key={order.id}
                                  className={
                                    isDrawerActive ? 'is-active' : checked ? 'is-selected' : ''
                                  }
                                  onClick={openDrawer}
                                >
                                  <td onClick={(e) => e.stopPropagation()}>
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleOrderSelection(order.id)}
                                      aria-label={`Pilih ${order.orderCode}`}
                                    />
                                  </td>
                                  <td>
                                    <button
                                      type="button"
                                      className="studio-row-code mono"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openDrawer();
                                      }}
                                    >
                                      {order.orderCode}
                                    </button>
                                    <div className="studio-row-sub">{routeLabel}</div>
                                  </td>
                                  <td>
                                    <div className="studio-row-title">{order.clientName}</div>
                                    <div className="studio-row-sub">{order.clientCity}</div>
                                  </td>
                                  <td className="studio-cell-item">
                                    <div className="studio-row-title truncate" title={order.itemTitle}>
                                      {order.itemTitle}
                                    </div>
                                    <div className="studio-row-sub">
                                      Qty {order.quantity} · {order.estWeightKg} kg
                                      {order.itemNotes && (
                                        <span className="studio-note-tag">
                                          <StickyNote size={11} /> Catatan
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td>
                                    <span className={`badge ${badge.className}`}>{badge.text}</span>
                                  </td>
                                  <td style={{ textAlign: 'right' }}>
                                    <div className="mono studio-row-title">
                                      {formatIDR(order.totalIdr)}
                                    </div>
                                    <div className="studio-row-sub">
                                      {order.remainingAmountIdr > 0
                                        ? `Sisa ${formatIDR(order.remainingAmountIdr)}`
                                        : 'Lunas Rekber'}
                                    </div>
                                  </td>
                                  <td
                                    style={{ textAlign: 'right' }}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {order.status === 'PENDING_CONFIRMATION' ? (
                                      <button
                                        type="button"
                                        className="btn btn-teal btn-sm"
                                        disabled={busyId === order.id}
                                        onClick={() => handleConfirmOrder(order.id)}
                                      >
                                        <Check size={14} />
                                        Terima
                                      </button>
                                    ) : canShipNow ? (
                                      <button
                                        type="button"
                                        className="btn btn-primary btn-sm"
                                        onClick={() => {
                                          setShipTargets([order]);
                                          setCourier(isReadyIndo ? 'GoSend Instant' : 'JNE Regular');
                                          setTrackingNumber('');
                                          setError('');
                                        }}
                                      >
                                        <Truck size={14} />
                                        Kirim Resi
                                      </button>
                                    ) : order.status === 'PURCHASING' && !pendingProposal ? (
                                      <button
                                        type="button"
                                        className="btn btn-teal btn-sm"
                                        onClick={() => setReceiptTarget(order)}
                                      >
                                        <Camera size={14} />
                                        Upload Struk
                                      </button>
                                    ) : pendingProposal ? (
                                      <span
                                        className="badge badge-amber"
                                        title="Terkunci menunggu respons Penitip"
                                      >
                                        <Lock size={11} />
                                        Terkunci
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        className="btn btn-outline btn-sm"
                                        onClick={openDrawer}
                                      >
                                        Detail
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile Stacked Rows: Per Pesanan */}
                      <div className="studio-mobile-rows">
                        {pagedOrders.length > 0 && (
                          <div className="studio-mobile-select-bar">
                            <label className="studio-mobile-select-all">
                              <input
                                type="checkbox"
                                checked={allPageSelected}
                                onChange={(e) => togglePageSelection(e.target.checked)}
                                aria-label="Pilih semua di halaman ini"
                              />
                              <span>Pilih semua di halaman ini ({pagedOrders.length})</span>
                            </label>
                          </div>
                        )}
                        {pagedOrders.map((order) => {
                          const badge = getStudioStatusBadge(order);
                          const checked = selectedSet.has(order.id);
                          const pendingProposal =
                            order.status === 'PURCHASING' && hasPendingStoreProposal(order);
                          const canShipNow = isOrderReadyToShip(order);
                          const isReadyIndo = order.fulfillmentMode === 'ready_indo';

                          const openDrawer = () =>
                            setDrawerState({
                              type: 'order',
                              id: order.id,
                              listKeys: filteredOrders.map((o) => o.id),
                            });

                          return (
                            <div
                              key={order.id}
                              className={`studio-mobile-row ${checked ? 'is-selected' : ''}`}
                            >
                              <label className="studio-mobile-check">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleOrderSelection(order.id)}
                                  aria-label={`Pilih ${order.orderCode}`}
                                />
                              </label>
                              <div className="studio-mobile-row-body">
                                <div className="studio-mobile-row-top">
                                  <button
                                    type="button"
                                    className="studio-row-code mono"
                                    onClick={openDrawer}
                                  >
                                    {order.orderCode} · <span>{order.clientName}</span>
                                  </button>
                                  <span className={`badge ${badge.className}`}>{badge.text}</span>
                                </div>
                                <button
                                  type="button"
                                  className="studio-mobile-row-item"
                                  onClick={openDrawer}
                                >
                                  <strong>{order.itemTitle}</strong>
                                  <span>
                                    Qty {order.quantity} · {order.estWeightKg} kg
                                  </span>
                                </button>
                                <div className="studio-mobile-row-foot">
                                  <span className="mono" style={{ fontWeight: 700 }}>
                                    {formatIDR(order.totalIdr)}
                                  </span>
                                  {order.status === 'PENDING_CONFIRMATION' ? (
                                    <button
                                      type="button"
                                      className="btn btn-teal btn-sm"
                                      disabled={busyId === order.id}
                                      onClick={() => handleConfirmOrder(order.id)}
                                    >
                                      Terima
                                    </button>
                                  ) : canShipNow ? (
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-sm"
                                      onClick={() => {
                                        setShipTargets([order]);
                                        setCourier(isReadyIndo ? 'GoSend Instant' : 'JNE Regular');
                                        setTrackingNumber('');
                                        setError('');
                                      }}
                                    >
                                      Kirim Resi
                                    </button>
                                  ) : order.status === 'PURCHASING' && !pendingProposal ? (
                                    <button
                                      type="button"
                                      className="btn btn-teal btn-sm"
                                      onClick={() => setReceiptTarget(order)}
                                    >
                                      Upload Struk
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      className="btn btn-outline btn-sm"
                                      onClick={openDrawer}
                                    >
                                      Detail
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : orderViewMode === 'clients' ? (
                    <>
                      {/* Desktop Table: Per Penitip */}
                      <div className="studio-desktop-table-wrap">
                        <table className="studio-data-table">
                          <thead>
                            <tr>
                              <th>Penitip &amp; Kota</th>
                              <th>Jastip / Rute</th>
                              <th>Ringkasan Paket</th>
                              <th style={{ textAlign: 'right' }}>Total Nilai</th>
                              <th style={{ textAlign: 'right' }}>Aksi Paket</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pagedBundles.map((bundle) => {
                              const openDrawer = () =>
                                setDrawerState({
                                  type: 'client',
                                  id: bundle.key,
                                  listKeys: clientBundles.map((b) => b.key),
                                });
                              return (
                                <tr key={bundle.key} onClick={openDrawer}>
                                  <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                      <span className="avatar-circle avatar-sm" aria-hidden="true">
                                        {getInitials(bundle.clientName)}
                                      </span>
                                      <div>
                                        <button
                                          type="button"
                                          className="studio-row-title-btn"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openDrawer();
                                          }}
                                        >
                                          {bundle.clientName}
                                        </button>
                                        <div className="studio-row-sub">{bundle.clientCity}</div>
                                      </div>
                                    </div>
                                  </td>
                                  <td>
                                    <div className="studio-row-title">{bundle.tripLabel}</div>
                                    <div className="studio-row-sub">{bundle.routeLabel}</div>
                                  </td>
                                  <td>
                                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                      <span className="badge badge-ink">
                                        {bundle.orders.length} item ·{' '}
                                        {bundle.totalWeightKg.toFixed(1)} kg
                                      </span>
                                      {bundle.readyToShipOrders.length > 0 && (
                                        <span className="badge badge-emerald">
                                          {bundle.readyToShipOrders.length} siap kirim
                                        </span>
                                      )}
                                      {bundle.needsConfirmOrders.length > 0 && (
                                        <span className="badge badge-amber">
                                          {bundle.needsConfirmOrders.length} perlu terima
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td style={{ textAlign: 'right' }}>
                                    <span className="mono studio-row-title">
                                      {formatIDR(bundle.totalIdr)}
                                    </span>
                                  </td>
                                  <td
                                    style={{ textAlign: 'right' }}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {bundle.readyToShipOrders.length >= 2 ? (
                                      <button
                                        type="button"
                                        className="btn btn-primary btn-sm"
                                        onClick={() => {
                                          setShipTargets(bundle.readyToShipOrders);
                                          setCourier(
                                            bundle.fulfillmentMode === 'ready_indo'
                                              ? 'GoSend Instant'
                                              : 'JNE Regular',
                                          );
                                          setTrackingNumber('');
                                          setError('');
                                        }}
                                      >
                                        <Truck size={14} />
                                        Kirim Semua · 1 Resi ({bundle.readyToShipOrders.length})
                                      </button>
                                    ) : bundle.readyToShipOrders.length === 1 ? (
                                      <button
                                        type="button"
                                        className="btn btn-primary btn-sm"
                                        onClick={() => {
                                          setShipTargets(bundle.readyToShipOrders);
                                          setCourier(
                                            bundle.fulfillmentMode === 'ready_indo'
                                              ? 'GoSend Instant'
                                              : 'JNE Regular',
                                          );
                                          setTrackingNumber('');
                                          setError('');
                                        }}
                                      >
                                        <Truck size={14} />
                                        Kirim Resi (1)
                                      </button>
                                    ) : bundle.needsConfirmOrders.length > 0 ? (
                                      <button
                                        type="button"
                                        className="btn btn-teal btn-sm"
                                        disabled={bulkBusy}
                                        onClick={() =>
                                          handleBulkConfirm(
                                            bundle.needsConfirmOrders.map((o) => o.id),
                                          )
                                        }
                                      >
                                        Terima Semua ({bundle.needsConfirmOrders.length})
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        className="btn btn-outline btn-sm"
                                        onClick={openDrawer}
                                      >
                                        Buka Paket
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile Stacked Rows: Per Penitip */}
                      <div className="studio-mobile-rows">
                        {pagedBundles.map((bundle) => {
                          const openDrawer = () =>
                            setDrawerState({
                              type: 'client',
                              id: bundle.key,
                              listKeys: clientBundles.map((b) => b.key),
                            });
                          return (
                            <div key={bundle.key} className="studio-mobile-row">
                              <div className="studio-mobile-row-body">
                                <div className="studio-mobile-row-top">
                                  <button
                                    type="button"
                                    className="studio-row-title-btn"
                                    onClick={openDrawer}
                                  >
                                    {bundle.clientName} · {bundle.clientCity}
                                  </button>
                                  <span className="mono" style={{ fontWeight: 700 }}>
                                    {formatIDR(bundle.totalIdr)}
                                  </span>
                                </div>
                                <div className="studio-row-sub">
                                  {bundle.routeLabel} · {bundle.orders.length} item (
                                  {bundle.totalWeightKg.toFixed(1)} kg)
                                </div>
                                <div className="studio-mobile-row-foot">
                                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                    {bundle.readyToShipOrders.length > 0 && (
                                      <span className="badge badge-emerald">
                                        {bundle.readyToShipOrders.length} siap kirim
                                      </span>
                                    )}
                                  </div>
                                  {bundle.readyToShipOrders.length > 0 ? (
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-sm"
                                      onClick={() => {
                                        setShipTargets(bundle.readyToShipOrders);
                                        setCourier(
                                          bundle.fulfillmentMode === 'ready_indo'
                                            ? 'GoSend Instant'
                                            : 'JNE Regular',
                                        );
                                        setTrackingNumber('');
                                        setError('');
                                      }}
                                    >
                                      Kirim 1 Resi ({bundle.readyToShipOrders.length})
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      className="btn btn-outline btn-sm"
                                      onClick={openDrawer}
                                    >
                                      Buka Paket
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <>
                      {/* Desktop Table: Rekap Belanja */}
                      <div className="studio-desktop-table-wrap">
                        <table className="studio-data-table">
                          <thead>
                            <tr>
                              <th>Nama Barang &amp; Rute</th>
                              <th>Total Qty</th>
                              <th>Status Belanja</th>
                              <th style={{ textAlign: 'right' }}>Est. Modal Toko</th>
                              <th style={{ textAlign: 'right' }}>Aksi Belanja Massal</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pagedShopping.map((item) => {
                              const allPurchasingOrders = [
                                ...item.unboughtOrders,
                                ...item.lockedOrders,
                              ];
                              const openDrawer = () =>
                                setDrawerState({
                                  type: 'item',
                                  id: item.key,
                                  listKeys: shoppingItems.map((i) => i.key),
                                });
                              return (
                                <tr key={item.key} onClick={openDrawer}>
                                  <td>
                                    <button
                                      type="button"
                                      className="studio-row-title-btn"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openDrawer();
                                      }}
                                    >
                                      {item.itemTitle}
                                    </button>
                                    <div className="studio-row-sub">
                                      <Store size={11} style={{ verticalAlign: 'middle' }} />{' '}
                                      {item.tripLabel} · {item.routeLabel}
                                    </div>
                                  </td>
                                  <td>
                                    <div className="mono studio-row-title">{item.totalQty} pcs</div>
                                    <div className="studio-row-sub">
                                      {item.orders.length} order · {item.totalWeightKg.toFixed(1)}{' '}
                                      kg
                                    </div>
                                  </td>
                                  <td>
                                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                      {item.unboughtQty > 0 ? (
                                        <span className="badge badge-teal">
                                          Perlu beli: {item.unboughtQty} pcs (
                                          {item.unboughtOrders.length} order)
                                        </span>
                                      ) : (
                                        <span className="badge badge-emerald">
                                          Semua sudah diproses
                                        </span>
                                      )}
                                      {item.lockedOrders.length > 0 && (
                                        <span className="badge badge-amber">
                                          <Lock size={11} />
                                          {item.lockedOrders.length} terkunci
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td style={{ textAlign: 'right' }}>
                                    <div className="mono studio-row-title">
                                      {item.totalForeignSpend.toLocaleString('id-ID')}{' '}
                                      {item.currencyCode}
                                    </div>
                                    <div className="studio-row-sub">
                                      @ {item.unitForeignPrice.toLocaleString('id-ID')}{' '}
                                      {item.currencyCode}
                                    </div>
                                  </td>
                                  <td
                                    style={{ textAlign: 'right' }}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {item.unboughtOrders.length > 0 ? (
                                      <button
                                        type="button"
                                        className="btn btn-primary btn-sm"
                                        onClick={() =>
                                          setBulkReceiptTarget({
                                            orders: allPurchasingOrders,
                                            itemLabel: item.itemTitle,
                                          })
                                        }
                                      >
                                        <Camera size={14} />
                                        Upload 1 Struk ({item.unboughtOrders.length}
                                        {item.lockedOrders.length > 0
                                          ? `+${item.lockedOrders.length} terkunci`
                                          : ''}
                                        )
                                      </button>
                                    ) : item.lockedOrders.length > 0 ? (
                                      <button
                                        type="button"
                                        className="btn btn-outline btn-sm"
                                        onClick={openDrawer}
                                      >
                                        <Lock size={14} />
                                        Terkunci ({item.lockedOrders.length})
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        className="btn btn-outline btn-sm"
                                        onClick={openDrawer}
                                      >
                                        Lihat Penitip
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile Stacked Rows: Rekap Belanja */}
                      <div className="studio-mobile-rows">
                        {pagedShopping.map((item) => {
                          const allPurchasingOrders = [
                            ...item.unboughtOrders,
                            ...item.lockedOrders,
                          ];
                          const openDrawer = () =>
                            setDrawerState({
                              type: 'item',
                              id: item.key,
                              listKeys: shoppingItems.map((i) => i.key),
                            });
                          return (
                            <div key={item.key} className="studio-mobile-row">
                              <div className="studio-mobile-row-body">
                                <button
                                  type="button"
                                  className="studio-mobile-row-item"
                                  onClick={openDrawer}
                                >
                                  <strong>{item.itemTitle}</strong>
                                  <span>
                                    Total {item.totalQty} pcs ({item.orders.length} order) ·{' '}
                                    {item.routeLabel}
                                  </span>
                                </button>
                                <div className="studio-mobile-row-foot">
                                  <span className="mono" style={{ fontWeight: 700 }}>
                                    {item.totalForeignSpend.toLocaleString('id-ID')}{' '}
                                    {item.currencyCode}
                                  </span>
                                  {allPurchasingOrders.length > 0 ? (
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-sm"
                                      onClick={() =>
                                        setBulkReceiptTarget({
                                          orders: allPurchasingOrders,
                                          itemLabel: item.itemTitle,
                                        })
                                      }
                                    >
                                      Upload 1 Struk ({item.unboughtOrders.length})
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      className="btn btn-outline btn-sm"
                                      onClick={openDrawer}
                                    >
                                      Lihat Penitip
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}

                  {/* Pagination Footer */}
                  <div className="studio-pagination-bar">
                    <span className="studio-pagination-info">
                      Menampilkan <strong>{totalItems === 0 ? 0 : pageStart + 1}–{pageEnd}</strong>{' '}
                      dari <strong>{totalItems}</strong>
                    </span>

                    <div className="studio-pagination-controls">
                      <label className="studio-page-size">
                        Baris:
                        <select
                          aria-label="Jumlah baris per halaman"
                          value={orderPageSize}
                          onChange={(e) => {
                            setOrderPageSize(Number(e.target.value));
                            setOrderPage(1);
                          }}
                        >
                          <option value={25}>25</option>
                          <option value={50}>50</option>
                          <option value={100}>100</option>
                        </select>
                      </label>

                      <div className="studio-page-btns">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={safePage <= 1}
                          onClick={() => setOrderPage(Math.max(1, safePage - 1))}
                        >
                          ← Prev
                        </button>
                        <span className="mono">
                          {safePage} / {totalPages}
                        </span>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={safePage >= totalPages}
                          onClick={() => setOrderPage(Math.min(totalPages, safePage + 1))}
                        >
                          Next →
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Floating Bulk Action Bar */}
                {orderViewMode === 'orders' && selectedOrderIds.length > 0 && (
                  <div className="studio-bulk-bar" role="region" aria-label="Aksi massal">
                    <div className="studio-bulk-bar-info">
                      <span className="badge badge-teal">{selectedOrderIds.length} dipilih</span>
                      <span>
                        {confirmableSelectedCount} perlu konfirmasi · {receiptSelectedCount} tahap
                        belanja
                      </span>
                    </div>
                    <div className="studio-bulk-bar-actions">
                      <button
                        type="button"
                        className="btn btn-teal btn-sm"
                        disabled={bulkBusy || confirmableSelectedCount === 0}
                        onClick={() => handleBulkConfirm()}
                      >
                        Terima &amp; Kunci Slot ({confirmableSelectedCount})
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={bulkBusy || receiptSelectedCount === 0}
                        onClick={() => setBulkReceiptTarget({ orders: selectedOrders })}
                      >
                        Upload 1 Struk Belanja ({receiptSelectedCount})
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setSelectedOrderIds([])}
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </>
      )}

      {/* Modal: Buka Jastip Baru (PO Handcarry vs Ready Indo) */}
      {showCreateTrip && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-trip-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCreateTrip(false);
          }}
        >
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
              <button
                type="button"
                className="modal-close-btn"
                aria-label="Tutup"
                onClick={() => setShowCreateTrip(false)}
              >
                <X size={18} />
              </button>
            </div>

            {error && <div className="alert-error">{error}</div>}

            <form onSubmit={handleCreateListing} className="f-stack">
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

              <FormSection title={mode === 'ready_indo' ? '1 · Etalase & Jadwal' : '1 · Rute & Jadwal'}>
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
                        {closePoDate && returnDate && closePoDate > returnDate && (
                          <span className="f-error-msg">
                            Close PO sebaiknya tidak melewati Tanggal Pulang.
                          </span>
                        )}
                      </div>
                    </>
                  )}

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
                </div>
              </FormSection>

              <FormSection title={mode === 'ready_indo' ? '2 · Fee & Kapasitas Stok' : '2 · Kurs, Fee & Kuota'}>
                <div className="form-grid">
                  {mode === 'po_handcarry' && (
                    <FormField
                      label={`Kurs Jastiper (Rp / 1 ${currencyCode})`}
                      htmlFor="trip-rate"
                      required
                      hint={ratesSource === 'live' ? 'Kurs Live aktif' : undefined}
                    >
                      <AffixInput
                        id="trip-rate"
                        type="number"
                        required
                        min={1}
                        className="mono"
                        prefix="Rp"
                        value={exchangeRateIdr}
                        onChange={(e) => setExchangeRateIdr(Number(e.target.value))}
                      />
                    </FormField>
                  )}

                  <FormField label="Skema Fee Jastiper" htmlFor="trip-feetype">
                    <StyledSelect
                      id="trip-feetype"
                      value={feeType}
                      onChange={(e) => setFeeType(e.target.value as FeeType)}
                    >
                      <option value="flat">Flat per Item (Rp)</option>
                      <option value="percent">Persentase (%)</option>
                      {mode === 'po_handcarry' && <option value="per_kg">Per Kg Bagasi (Rp/kg)</option>}
                    </StyledSelect>
                  </FormField>

                  <FormField
                    label="Nilai Fee"
                    htmlFor="trip-feeval"
                    hint={mode === 'ready_indo' ? '0 untuk All-In' : undefined}
                  >
                    <AffixInput
                      id="trip-feeval"
                      type="number"
                      min={0}
                      className="mono"
                      prefix={feeType !== 'percent' ? 'Rp' : undefined}
                      suffix={feeType === 'percent' ? '%' : feeType === 'per_kg' ? '/kg' : undefined}
                      value={feeValue}
                      onChange={(e) => setFeeValue(Number(e.target.value))}
                    />
                    <PresetChips
                      options={
                        feeType === 'percent'
                          ? [
                              { label: '8%', value: 8 },
                              { label: '10%', value: 10 },
                              { label: '12%', value: 12 },
                              { label: '15%', value: 15 },
                            ]
                          : [
                              { label: 'Rp 35rb', value: 35000 },
                              { label: 'Rp 50rb', value: 50000 },
                              { label: 'Rp 65rb', value: 65000 },
                              { label: 'Rp 100rb', value: 100000 },
                            ]
                      }
                      activeValue={feeValue}
                      onSelect={(v) => setFeeValue(v)}
                    />
                  </FormField>

                  <FormField
                    label={mode === 'ready_indo' ? 'Kapasitas Stok' : 'Kuota Bagasi'}
                    htmlFor="trip-kg"
                    required
                  >
                    <AffixInput
                      id="trip-kg"
                      type="number"
                      min={1}
                      className="mono"
                      suffix="kg"
                      value={baggageTotalKg}
                      onChange={(e) => setBaggageTotalKg(Number(e.target.value))}
                    />
                    <PresetChips
                      options={[
                        { label: '10 kg', value: 10 },
                        { label: '20 kg', value: 20 },
                        { label: '30 kg', value: 30 },
                        { label: '50 kg', value: 50 },
                      ]}
                      activeValue={baggageTotalKg}
                      onSelect={(v) => setBaggageTotalKg(v)}
                    />
                  </FormField>
                </div>
              </FormSection>

              <FormSection title="3 · Kategori, Kurir &amp; Etalase">
                <div className="form-grid">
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
                    <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
                      Mode Pilihan Barang untuk Penitip
                    </span>
                    <div className="segmented-control" role="group" aria-label="Mode pilihan barang" style={{ width: '100%' }}>
                      <button
                        type="button"
                        aria-pressed={allowCustomItems}
                        className={`segmented-btn ${allowCustomItems ? 'active' : ''}`}
                        style={{ flex: 1, justifyContent: 'center' }}
                        onClick={() => setAllowCustomItems(true)}
                      >
                        Terima Custom + Etalase
                      </button>
                      <button
                        type="button"
                        aria-pressed={!allowCustomItems}
                        className={`segmented-btn ${!allowCustomItems ? 'active' : ''}`}
                        style={{ flex: 1, justifyContent: 'center' }}
                        onClick={() => setAllowCustomItems(false)}
                      >
                        Hanya Produk Etalase
                      </button>
                    </div>
                    <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                      {allowCustomItems
                        ? 'Penitip dapat memilih dari Etalase Anda atau mengetik barang custom sendiri.'
                        : 'Penitip hanya dapat memesan produk yang Anda tambahkan di Etalase.'}
                    </span>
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
              </FormSection>

              <div className="modal-sticky-footer" style={{ flexWrap: 'wrap' }}>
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
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ship-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShipTargets([]);
          }}
        >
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

            <form onSubmit={handleShipSubmit} className="f-stack">
              <FormSection title="Detail Pengiriman Lokal">
                <FormField label="Pilih Kurir Lokal" htmlFor="ship-courier" required>
                  <StyledSelect
                    id="ship-courier"
                    value={courier}
                    onChange={(e) => setCourier(e.target.value)}
                  >
                    {canonicalCouriers.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </StyledSelect>
                </FormField>

                <FormField label="No. Resi / Kode Booking / Info Driver" htmlFor="ship-resi" required>
                  <AffixInput
                    id="ship-resi"
                    required
                    className="mono"
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="Contoh: JP1234567890 atau GoSend #GK-4421"
                  />
                </FormField>
              </FormSection>

              <button type="submit" className="btn btn-primary" disabled={busyId !== null}>
                <Truck size={17} />
                Simpan Resi &amp; Kirim
              </button>
            </form>
          </div>
        </div>
      )}

      <StudioOrderDrawer
        drawer={drawerState}
        orders={filteredOrders}
        clientBundles={clientBundles}
        shoppingItems={shoppingItems}
        busyId={busyId}
        disputeReplies={disputeReplies}
        onDisputeReplyChange={(orderId, value) =>
          setDisputeReplies((prev) => ({ ...prev, [orderId]: value }))
        }
        onClose={() => setDrawerState(null)}
        onNavigate={(delta) => {
          if (!drawerState) return;
          if (drawerState.type === 'order') {
            const idx = drawerState.listKeys.indexOf(drawerState.id);
            const next = drawerState.listKeys[idx + delta];
            if (next !== undefined) setDrawerState({ ...drawerState, id: next });
          } else {
            const idx = drawerState.listKeys.indexOf(drawerState.id);
            const next = drawerState.listKeys[idx + delta];
            if (next !== undefined) setDrawerState({ ...drawerState, id: next });
          }
        }}
        onSelectOrder={(orderId) =>
          setDrawerState({
            type: 'order',
            id: orderId,
            listKeys: filteredOrders.map((o) => o.id),
          })
        }
        onConfirmOrder={handleConfirmOrder}
        onOpenProposal={(order) => setProposalTarget(order)}
        onOpenReceipt={(order) => setReceiptTarget(order)}
        onOpenBulkReceipt={(orderIds, itemLabel) => {
          const targets = jastiperOrders.filter((o) => orderIds.includes(o.id));
          setBulkReceiptTarget({ orders: targets, itemLabel });
        }}
        onOpenShip={(targets) => {
          setShipTargets(targets);
          setCourier(
            targets[0]?.fulfillmentMode === 'ready_indo' ? 'GoSend Instant' : 'JNE Regular',
          );
          setTrackingNumber('');
          setError('');
        }}
        onWithdrawProposal={handleWithdrawProposal}
        onRespondDispute={handleRespondDispute}
      />

      {bulkReceiptTarget && (
        <BulkReceiptModal
          orders={bulkReceiptTarget.orders}
          itemLabel={bulkReceiptTarget.itemLabel}
          onClose={() => setBulkReceiptTarget(null)}
          onCompleted={(res) => {
            setBulkReceiptTarget(null);
            setSelectedOrderIds([]);
            setBulkBanner({
              type: res.skipped.length > 0 ? 'warn' : 'ok',
              title: `${res.succeeded.length} pesanan berhasil ditandai sudah dibeli${
                res.skipped.length > 0 ? `, ${res.skipped.length} dilewati` : ''
              }.`,
              detail:
                res.skipped.length > 0
                  ? `Dilewati: ${res.skipped.map((s) => `${s.orderCode} (${s.reason})`).join(', ')}`
                  : 'Foto struk berhasil disimpan ke semua pesanan yang memenuhi syarat.',
            });
            onRefresh();
          }}
        />
      )}

      {shareTripTarget && (
        <ShareTripModal
          trip={shareTripTarget}
          onClose={() => setShareTripTarget(null)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
