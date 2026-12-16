import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  ChevronUp,
  Package,
  Plane,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  ShoppingCart,
  X,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from '../api/client';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import { useRememberedContact } from '../hooks/useRememberedContact';
import { useTripCart } from '../hooks/useTripCart';
import type { Trip, User } from '../types';
import { formatDateID, formatFeeLabel, formatForeign, formatIDR, getInitials } from '../utils/format';
import { computeLocalEstimate } from '../utils/pricing';
import { AddressRegionPicker } from './AddressRegionPicker';
import { InvoiceReceiptModal, type InvoiceReceiptData } from './InvoiceReceiptModal';
import { AffixInput, FormField, FormSection, PresetChips, StyledSelect } from './ui/FormPrimitives';

interface TripStorefrontViewProps {
  trip: Trip;
  user: User | null;
  onBack: () => void;
  onShare?: (trip: Trip) => void;
  onRequireAuth: () => void;
  onGuestCreated?: (user: User) => void;
  onOrderCreated: () => void;
}

export function TripStorefrontView({
  trip,
  user,
  onBack,
  onShare,
  onRequireAuth,
  onGuestCreated,
  onOrderCreated,
}: TripStorefrontViewProps) {
  const isReadyIndo = trip.fulfillmentMode === 'ready_indo';
  const allowCustomItems = trip.allowCustomItems !== false;
  const isClosed = trip.status !== 'open';

  const {
    items: cartItems,
    totalQty,
    totalWeightKg,
    addCatalogItem,
    addCustomItem,
    updateQty,
    clearCart,
  } = useTripCart(trip.id);

  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sheetOpen, setSheetOpen] = useState<boolean>(false);
  const [bumpBar, setBumpBar] = useState<boolean>(false);

  // Custom Item Modal
  const [showCustomModal, setShowCustomModal] = useState<boolean>(false);
  const [customTitle, setCustomTitle] = useState<string>('');
  const [customPrice, setCustomPrice] = useState<number>(isReadyIndo ? 150000 : 5000);
  const [customWeight, setCustomWeight] = useState<number>(0.5);
  const [customNotes, setCustomNotes] = useState<string>('');

  // Checkout Modal
  const { savedContact, saveContact } = useRememberedContact();
  const [showCheckout, setShowCheckout] = useState<boolean>(false);
  const [domesticShippingIdr, setDomesticShippingIdr] = useState<number>(isReadyIndo ? 22000 : 25000);
  const [guestName, setGuestName] = useState<string>('');
  const [guestPhone, setGuestPhone] = useState<string>('');
  const [shippingAddress, setShippingAddress] = useState<string>(
    user?.city ? `${user.city}, Indonesia` : '',
  );
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [printedInvoice, setPrintedInvoice] = useState<InvoiceReceiptData | null>(null);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(trip.catalogItems.map((i) => i.category).filter(Boolean)));
    return ['all', ...unique];
  }, [trip.catalogItems]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trip.catalogItems.filter(
      (item) =>
        (activeCategory === 'all' || item.category === activeCategory) &&
        (!q || item.title.toLowerCase().includes(q) || item.description.toLowerCase().includes(q)),
    );
  }, [trip.catalogItems, activeCategory, searchQuery]);

  const invoice = useMemo(() => {
    let itemSubtotalIdr = 0;
    let jastipFeeIdr = 0;
    let escrowFeeIdr = 0;
    let totalUsd = 0;

    cartItems.forEach((item, idx) => {
      const est = computeLocalEstimate({
        fulfillmentMode: trip.fulfillmentMode,
        currencyCode: trip.currencyCode,
        foreignPrice: item.foreignPrice,
        quantity: item.quantity,
        weightKg: item.estWeightKg,
        exchangeRateIdr: trip.exchangeRateIdr,
        feeType: trip.feeType,
        feeValue: trip.feeValue,
        domesticShippingIdr: idx === 0 ? domesticShippingIdr : 0,
        hasNpwp: true,
      });
      itemSubtotalIdr += est.itemSubtotalIdr;
      jastipFeeIdr += est.jastipFeeIdr;
      escrowFeeIdr += est.escrowFeeIdr;
      totalUsd += est.estimatedValueUsd;
    });

    const shipping = cartItems.length > 0 ? domesticShippingIdr : 0;
    const totalIdr = itemSubtotalIdr + jastipFeeIdr + escrowFeeIdr + shipping;
    const dp50AmountIdr = Math.ceil(totalIdr * 0.5);
    return {
      itemSubtotalIdr,
      jastipFeeIdr,
      escrowFeeIdr,
      shipping,
      totalIdr,
      dp50AmountIdr,
      exceedsCustoms: !isReadyIndo && totalUsd > 500,
      totalUsd,
    };
  }, [cartItems, trip, domesticShippingIdr, isReadyIndo]);

  const exceedsBaggage = totalWeightKg > trip.baggageRemainingKg + 0.001;

  const triggerBarBump = () => {
    setBumpBar(true);
    window.setTimeout(() => setBumpBar(false), 180);
  };

  const handleAddCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim()) return;
    addCustomItem({
      title: customTitle.trim(),
      foreignPrice: customPrice,
      estWeightKg: customWeight,
      notes: customNotes,
    });
    setCustomTitle('');
    setCustomNotes('');
    setShowCustomModal(false);
    setSheetOpen(true);
    triggerBarBump();
  };

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) return;
    if (user && user.role !== 'client') {
      setError('Anda sedang masuk sebagai Jastiper. Ganti ke akun Penitip (Client) untuk menitip barang.');
      return;
    }
    if (exceedsBaggage) {
      setError(
        `Total berat keranjang (${totalWeightKg.toFixed(1)} kg) melebihi sisa bagasi (${trip.baggageRemainingKg} kg).`,
      );
      return;
    }
    const needsGuestProvision = !user && !getStoredToken();
    if (needsGuestProvision && !guestName.trim()) {
      setError('Mohon isi nama pemesan untuk checkout sebagai Tamu.');
      return;
    }
    if (needsGuestProvision && !guestPhone.trim()) {
      setError('Mohon isi No. WhatsApp / HP agar Jastiper & kurir dapat menghubungi Anda.');
      return;
    }
    if (!shippingAddress.trim()) {
      setError('Mohon pilih atau isi alamat pengiriman tujuan Anda.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      if (needsGuestProvision) {
        const parts = shippingAddress.split(',').map((s) => s.trim()).filter(Boolean);
        const guestCity = parts.length >= 3 ? parts[parts.length - 2] : parts[0] || 'Jakarta';
        const guestRes = await api.guestLogin({
          name: guestName.trim(),
          city: guestCity,
          phone: guestPhone.trim(),
        });
        setStoredToken(guestRes.token);
        onGuestCreated?.(guestRes.user);
      }

      await api.createOrderBatch({
        tripId: trip.id,
        domesticShippingIdr,
        shippingAddress: shippingAddress.trim(),
        items: cartItems.map((c) => ({
          catalogItemId: c.catalogItemId,
          itemTitle: c.title,
          itemNotes:
            !user && guestPhone.trim()
              ? [c.notes || '', `WA Pemesan: ${guestPhone.trim()}`].filter(Boolean).join(' · ')
              : c.notes || '',
          quantity: c.quantity,
          estWeightKg: c.estWeightKg,
          foreignPrice: c.foreignPrice,
        })),
      });

      const receiptSnapshot: InvoiceReceiptData = {
        invoiceNumber: `INV-${trip.id}-${Date.now().toString().slice(-4)}`,
        routeLabel: isReadyIndo ? `${trip.originCity} · READY INDO` : `${trip.airportCode || trip.destinationCity} ✈ CGK`,
        issuedAt: new Date().toLocaleString('id-ID'),
        items: cartItems.map((c) => ({
          title: c.title,
          quantity: c.quantity,
          subtotalIdr: Math.round((isReadyIndo ? c.foreignPrice : c.foreignPrice * trip.exchangeRateIdr) * c.quantity),
        })),
        feeIdr: invoice.jastipFeeIdr + invoice.escrowFeeIdr,
        shippingIdr: domesticShippingIdr,
        totalIdr: invoice.totalIdr,
        dpAmountIdr: invoice.dp50AmountIdr,
        stampLabel: isReadyIndo ? 'REKBER AMAN · LUNAS' : 'REKBER AMAN · DP OK',
      };

      saveContact({
        name: guestName.trim() || user?.name || '',
        phone: guestPhone.trim(),
        shippingAddress: shippingAddress.trim(),
      });
      clearCart();
      setShowCheckout(false);
      setSheetOpen(false);
      setPrintedInvoice(receiptSnapshot);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const baggagePct = Math.min(100, (totalWeightKg / Math.max(0.1, trip.baggageRemainingKg)) * 100);

  return (
    <div className="storefront-page">
      {/* Top Back & Action Bar */}
      <div className="storefront-topbar">
        <button type="button" className="btn btn-outline btn-sm" onClick={onBack}>
          <ArrowLeft size={16} />
          Kembali ke Jelajah
        </button>
        {onShare && (
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onShare(trip)}>
            <Share2 size={15} />
            Bagikan QR Toko PO
          </button>
        )}
      </div>

      {/* Storefront Hero Banner */}
      <section className="storefront-hero">
        <div
          className="storefront-cover"
          style={trip.coverImage ? { backgroundImage: `linear-gradient(180deg, rgba(11,56,68,0.22) 0%, rgba(11,56,68,0.84) 100%), url('${trip.coverImage}')` } : undefined}
        >
          <span className="storefront-route-pill">
            {isReadyIndo ? `${trip.originCity} · READY INDO` : `${trip.airportCode || trip.destinationCity} ✈ CGK`}
          </span>
          <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.92)' }}>
            <div style={{ fontWeight: 700 }}>
              {isReadyIndo
                ? `Est. Kirim ${formatDateID(trip.estShipDate)}`
                : `Close PO ${formatDateID(trip.closePoDate)} · Pulang ${formatDateID(trip.returnDate)}`}
            </div>
            <div style={{ opacity: 0.85, marginTop: 2 }}>
              {trip.supportedCouriers.split(',').slice(0, 3).join(' · ')}
            </div>
          </div>
        </div>

        <div className="storefront-hero-body">
          <div className="storefront-hero-top">
            <div>
              <h1 className="storefront-title">
                {trip.title ||
                  (isReadyIndo
                    ? `Ready Indo · ${trip.destinationCity}`
                    : `PO Handcarry ${trip.destinationCity}`)}
              </h1>
              <div className="storefront-jastiper">
                <span className="user-avatar-circle" style={{ width: 26, height: 26, fontSize: '0.7rem' }}>
                  {getInitials(trip.jastiperName)}
                </span>
                <strong>{trip.jastiperName}</strong>
                {trip.jastiperVerified && <BadgeCheck size={15} color="var(--brand-teal)" />}
                <span>
                  · ★ {trip.jastiperRating.toFixed(1)} ({trip.jastiperCompletedTrips} trip) · {trip.jastiperCity}
                </span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span className="badge badge-emerald">Rekber Aman · Bisa DP 50%</span>
              <span className="badge badge-teal">
                {isReadyIndo ? <Package size={12} /> : <Plane size={12} />}
                {allowCustomItems ? 'Custom Item OK' : 'Hanya Produk Etalase'}
              </span>
            </div>
          </div>

          {trip.notes && (
            <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>{trip.notes}</p>
          )}

          <div className="storefront-metrics">
            <div>
              <div className="metric-cell-label">Kurs Live</div>
              <div className="metric-cell-value mono">
                {isReadyIndo ? 'IDR (Lokal)' : `Rp ${trip.exchangeRateIdr.toLocaleString('id-ID')} / ${trip.currencyCode}`}
              </div>
            </div>
            <div>
              <div className="metric-cell-label">Fee Jastiper</div>
              <div className="metric-cell-value mono">{formatFeeLabel(trip.feeType, trip.feeValue)}</div>
            </div>
            <div>
              <div className="metric-cell-label">Sisa Bagasi</div>
              <div className="metric-cell-value mono">
                {trip.baggageRemainingKg} / {trip.baggageTotalKg} kg
              </div>
            </div>
            <div>
              <div className="metric-cell-label">Ongkir Lokal</div>
              <div className="metric-cell-value mono">1× Gabungan</div>
            </div>
          </div>
        </div>
      </section>

      {isClosed && (
        <div className="customs-box warn" style={{ marginBottom: 16 }}>
          <div className="customs-box-title">
            <AlertTriangle size={16} />
            PO / Etalase Berstatus {trip.status.toUpperCase()}
          </div>
          <span>Listing ini sudah tidak menerima titipan baru.</span>
        </div>
      )}

      {/* Catalog Toolbar */}
      <div className="storefront-toolbar">
        <div className="country-pills" role="group" aria-label="Filter kategori etalase">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={activeCategory === cat}
              className={`country-pill ${activeCategory === cat ? 'active' : ''}`}
              onClick={() => setActiveCategory(cat)}
            >
              {cat === 'all' ? `Semua (${trip.catalogItems.length})` : cat}
            </button>
          ))}
        </div>
        <div className="search-input-wrap">
          <Search size={16} className="search-input-icon" />
          <input
            type="text"
            className={`search-input${searchQuery ? ' has-clear' : ''}`}
            aria-label="Cari produk di etalase"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari produk di etalase ini..."
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear-btn"
              aria-label="Hapus pencarian"
              onClick={() => setSearchQuery('')}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Full-Width Product Grid */}
      <section className="storefront-grid" aria-label="Etalase Produk PO">
        {filteredCatalog.map((item) => {
          const inCart = cartItems.find((c) => c.key === `cat-${item.id}`);
          const outOfStock = item.stockQty <= 0;
          const idrPrice = isReadyIndo ? item.foreignPrice : item.foreignPrice * trip.exchangeRateIdr;

          return (
            <article key={item.id} className="store-prod-card">
              <div
                className="store-prod-img"
                style={item.imageUrl ? { backgroundImage: `url('${item.imageUrl}')` } : undefined}
              >
                <span className="store-prod-cat">{item.category}</span>
              </div>
              <div className="store-prod-body">
                <h2 className="store-prod-title">{item.title}</h2>
                <div className="store-prod-prices">
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--brand-teal)' }}>
                    {formatForeign(item.foreignPrice, trip.currencyCode)}
                  </span>
                  {!isReadyIndo && (
                    <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                      ≈ {formatIDR(idrPrice)}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.76rem', color: outOfStock ? 'var(--accent-stamp)' : 'var(--ink-muted)' }}>
                  {outOfStock ? 'Stok Habis' : `Stok ${item.stockQty}`} · {item.estWeightKg} kg
                </div>
                <div className="store-prod-action">
                  {inCart ? (
                    <div className="store-stepper" aria-label={`Jumlah ${item.title}`}>
                      <button
                        type="button"
                        aria-label={`Kurangi ${item.title}`}
                        onClick={() => {
                          updateQty(inCart.key, -1);
                          triggerBarBump();
                        }}
                      >
                        −
                      </button>
                      <span className="mono">{inCart.quantity}</span>
                      <button
                        type="button"
                        aria-label={`Tambah ${item.title}`}
                        disabled={inCart.quantity >= item.stockQty || isClosed}
                        onClick={() => {
                          updateQty(inCart.key, 1);
                          triggerBarBump();
                        }}
                      >
                        +
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ width: '100%', justifyContent: 'center' }}
                      disabled={outOfStock || isClosed}
                      onClick={() => {
                        addCatalogItem(item);
                        triggerBarBump();
                      }}
                    >
                      <Plus size={14} />
                      {outOfStock ? 'Habis' : 'Tambah ke Keranjang'}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}

        {allowCustomItems && !isClosed && (
          <div className="store-custom-card">
            <span className="badge badge-teal">Barang di Luar Etalase</span>
            <h3>+ Request Barang Custom</h3>
            <p>
              Ingin titip produk lain di {trip.destinationCity}? Masukkan nama &amp; perkiraan harga
              untuk digabung ke keranjang PO ini.
            </p>
            <button
              type="button"
              className="btn btn-teal btn-sm"
              onClick={() => setShowCustomModal(true)}
            >
              <Plus size={15} />
              Tambah Barang Custom
            </button>
          </div>
        )}
      </section>

      {/* Pop-Up Animated Invoice / Cart Sheet */}
      {sheetOpen && (
        <>
          <div
            className="cart-sheet-backdrop open"
            onClick={() => setSheetOpen(false)}
          />
          <div className="cart-sheet-wrap">
            <section
              className="cart-invoice-sheet open"
              role="dialog"
              aria-label="Rincian Keranjang dan Invoice PO"
            >
          <div className="cart-sheet-head">
            <div>
              <h2>Rincian Keranjang &amp; Invoice PO</h2>
              <span style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                {trip.title} · 1× Ongkir Lokal Gabungan
              </span>
            </div>
            <button
              type="button"
              className="modal-close-btn"
              aria-label="Tutup rincian keranjang"
              onClick={() => setSheetOpen(false)}
            >
              <X size={16} />
            </button>
          </div>

          <div className="cart-sheet-body">
            <div className="cart-baggage-meter">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '0.8rem' }}>
                <span>Estimasi Berat Keranjang</span>
                <span className="mono" style={{ color: exceedsBaggage ? 'var(--accent-stamp)' : undefined }}>
                  {totalWeightKg.toFixed(1)} / {trip.baggageRemainingKg} kg
                </span>
              </div>
              <div className="cart-meter-bar">
                <div
                  className="cart-meter-fill"
                  style={{
                    width: `${baggagePct}%`,
                    background: exceedsBaggage ? 'var(--accent-stamp)' : 'var(--brand-teal)',
                  }}
                />
              </div>
            </div>

            {cartItems.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '18px 8px', color: 'var(--ink-muted)', fontSize: '0.86rem' }}>
                Keranjang masih kosong. Pilih produk di etalase untuk mulai menitip.
              </div>
            ) : (
              <div className="cart-sheet-items">
                {cartItems.map((item) => (
                  <div key={item.key} className="cart-sheet-item">
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                        {item.title}{' '}
                        {item.isCustom && (
                          <span style={{ color: 'var(--accent-stamp)', fontSize: '0.72rem' }}>(Custom)</span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        {formatForeign(item.foreignPrice, trip.currencyCode)} × {item.quantity} ·{' '}
                        {(item.estWeightKg * item.quantity).toFixed(1)} kg
                      </div>
                    </div>
                    <div className="store-mini-qty">
                      <button type="button" onClick={() => updateQty(item.key, -1)} aria-label={`Kurangi ${item.title}`}>
                        −
                      </button>
                      <span className="mono">{item.quantity}</span>
                      <button
                        type="button"
                        disabled={Boolean(item.maxStock && item.quantity >= item.maxStock)}
                        onClick={() => updateQty(item.key, 1)}
                        aria-label={`Tambah ${item.title}`}
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="summary-rows">
              <div className="summary-row">
                <span>Subtotal ({totalQty} item)</span>
                <span className="mono">{formatIDR(invoice.itemSubtotalIdr)}</span>
              </div>
              <div className="summary-row">
                <span>Fee Jastiper</span>
                <span className="mono">{formatIDR(invoice.jastipFeeIdr)}</span>
              </div>
              <div className="summary-row">
                <span>Proteksi Rekber (2.5%)</span>
                <span className="mono">{formatIDR(invoice.escrowFeeIdr)}</span>
              </div>
              <div className="summary-row">
                <span>Ongkir Lokal (1× Gabungan)</span>
                <span className="mono">{formatIDR(invoice.shipping)}</span>
              </div>
              <div className="summary-row total">
                <span>Total Invoice Rekber</span>
                <span className="mono">{formatIDR(invoice.totalIdr)}</span>
              </div>
              {!isReadyIndo && totalQty > 0 && (
                <div className="summary-row dp-highlight">
                  <span>Bisa DP 50% Awal</span>
                  <span className="mono">{formatIDR(invoice.dp50AmountIdr)}</span>
                </div>
              )}
            </div>

            {invoice.exceedsCustoms && (
              <div className="customs-box warn" style={{ marginTop: 0 }}>
                <div className="customs-box-title">
                  <AlertTriangle size={15} />
                  Perhatian Bea Cukai (~USD {invoice.totalUsd.toFixed(0)} &gt; USD 500)
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
        </>
      )}

      {/* Bottom Floating Cart / Invoice Bar */}
      <div className="floating-cart-bar-wrap">
        <div
          className={`floating-cart-bar ${bumpBar ? 'bump' : ''}`}
          role="button"
          tabIndex={0}
          aria-expanded={sheetOpen}
          aria-label="Buka rincian keranjang dan invoice PO"
          onClick={() => setSheetOpen((prev) => !prev)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setSheetOpen((prev) => !prev);
            }
          }}
        >
          <div className="floating-bar-left">
            <div className="floating-bar-icon">
              <ShoppingCart size={20} />
              <span className="floating-bar-badge mono">{totalQty}</span>
            </div>
            <div>
              <div className="floating-bar-title">
                <span>Keranjang &amp; Invoice PO</span>
                <ChevronUp size={16} className={`floating-bar-chevron ${sheetOpen ? 'open' : ''}`} />
              </div>
              <div className="floating-bar-sub">
                {totalQty} item · {totalWeightKg.toFixed(1)} kg · Klik untuk rincian
              </div>
            </div>
          </div>

          <div className="floating-bar-right">
            <div className="floating-bar-price">
              <div className="floating-bar-price-lbl">Estimasi Rekber</div>
              <AnimatedIDR value={invoice.totalIdr} className="floating-bar-price-val mono" />
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={totalQty === 0 || isClosed || exceedsBaggage}
              onClick={(e) => {
                e.stopPropagation();
                setSheetOpen(false);
                setShowCheckout(true);
              }}
            >
              Checkout →
            </button>
          </div>
        </div>
      </div>

      {/* Custom Item Modal */}
      {showCustomModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="custom-item-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCustomModal(false);
          }}
        >
          <div className="modal-sheet" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <h2 id="custom-item-modal-title">+ Request Barang Custom</h2>
              <button type="button" className="modal-close-btn" aria-label="Tutup" onClick={() => setShowCustomModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddCustomSubmit} className="f-stack">
              <FormSection title="Detail Barang Custom">
                <FormField label="Nama Barang Custom" htmlFor="custom-item-title" required>
                  <AffixInput
                    id="custom-item-title"
                    required
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="Contoh: Porter Yoshida Tanker Pouch"
                  />
                </FormField>

                <FormField
                  label={`Perkiraan Harga (${isReadyIndo ? 'IDR' : trip.currencyCode})`}
                  htmlFor="custom-item-price"
                  required
                >
                  <AffixInput
                    id="custom-item-price"
                    type="number"
                    min={1}
                    required
                    className="mono"
                    prefix={isReadyIndo ? 'Rp' : trip.currencyCode}
                    suffix={!isReadyIndo && customPrice > 0 ? `≈ ${formatIDR(customPrice * trip.exchangeRateIdr)}` : undefined}
                    value={customPrice}
                    onChange={(e) => setCustomPrice(Number(e.target.value))}
                  />
                </FormField>

                <FormField label="Perkiraan Berat" htmlFor="custom-item-weight" required>
                  <AffixInput
                    id="custom-item-weight"
                    type="number"
                    step="0.1"
                    min={0.1}
                    required
                    className="mono"
                    suffix="kg"
                    value={customWeight}
                    onChange={(e) => setCustomWeight(Number(e.target.value))}
                  />
                  <PresetChips
                    options={[
                      { label: '0.25 kg', value: 0.25 },
                      { label: '0.5 kg', value: 0.5 },
                      { label: '1 kg', value: 1 },
                      { label: '2 kg', value: 2 },
                    ]}
                    activeValue={customWeight}
                    onSelect={(v) => setCustomWeight(v)}
                  />
                </FormField>

                <FormField label="Catatan Varian / Toko" htmlFor="custom-item-notes" hint="Opsional">
                  <AffixInput
                    id="custom-item-notes"
                    value={customNotes}
                    onChange={(e) => setCustomNotes(e.target.value)}
                    placeholder="Contoh: Warna hitam, toko di Shibuya"
                  />
                </FormField>
              </FormSection>

              <button type="submit" className="btn btn-teal">
                Tambahkan ke Keranjang PO
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Checkout Modal */}
      {showCheckout && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-batch-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCheckout(false);
          }}
        >
          <div className="modal-sheet" style={{ maxWidth: 560 }}>
            <div className="modal-header">
              <div>
                <h2 id="checkout-batch-title">Checkout Gabungan ({totalQty} Item)</h2>
                <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 3 }}>
                  1× ongkir lokal gabungan &amp; dilindungi Rekber JastipGo.
                </p>
              </div>
              <button type="button" className="modal-close-btn" aria-label="Tutup" onClick={() => setShowCheckout(false)}>
                <X size={18} />
              </button>
            </div>

            {error && <div className="alert-error">{error}</div>}

            <form onSubmit={handleCheckoutSubmit} className="f-stack">
              {savedContact && (savedContact.shippingAddress || (!user && savedContact.name)) && (
                <div className="smart-banner">
                  <span>Data pengiriman terakhir tersimpan</span>
                  <button
                    type="button"
                    className="smart-banner-btn"
                    onClick={() => {
                      if (!user && savedContact.name) setGuestName(savedContact.name);
                      if (!user && savedContact.phone) setGuestPhone(savedContact.phone);
                      if (savedContact.shippingAddress) setShippingAddress(savedContact.shippingAddress);
                    }}
                  >
                    Isi Otomatis
                  </button>
                </div>
              )}

              <FormSection title="1 · Kurir Pengiriman Lokal" badge="1× Ongkir Gabungan">
                <FormField label="Pilihan Kurir Lokal" htmlFor="batch-courier" required>
                  <StyledSelect
                    id="batch-courier"
                    value={domesticShippingIdr}
                    onChange={(e) => setDomesticShippingIdr(Number(e.target.value))}
                  >
                    <option value={18000}>JNE / J&amp;T Reguler — Rp 18.000</option>
                    <option value={22000}>Paxel Same-Day — Rp 22.000</option>
                    <option value={25000}>GoSend / GrabExpress — Rp 25.000</option>
                    <option value={0}>Antar Manual / COD — Rp 0</option>
                  </StyledSelect>
                </FormField>
              </FormSection>

              {!user && (
                <FormSection
                  title="2 · Data Pemesan (Mode Tamu)"
                  badge={
                    <button
                      type="button"
                      style={{
                        background: 'none',
                        border: 0,
                        color: 'var(--brand-teal)',
                        fontWeight: 700,
                        fontSize: '0.76rem',
                        textDecoration: 'underline',
                        cursor: 'pointer',
                        textTransform: 'none',
                        letterSpacing: 0,
                      }}
                      onClick={onRequireAuth}
                    >
                      Sudah punya akun? Masuk
                    </button>
                  }
                >
                  <div className="form-grid">
                    <FormField label="Nama Pemesan" htmlFor="batch-guest-name" required>
                      <AffixInput
                        id="batch-guest-name"
                        required
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Contoh: Rani Putri"
                      />
                    </FormField>
                    <FormField label="No. WhatsApp / HP" htmlFor="batch-guest-phone" required hint="Info resi via WA">
                      <AffixInput
                        id="batch-guest-phone"
                        type="tel"
                        required
                        className="mono"
                        prefix="+62"
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        placeholder="812 3456 7890"
                      />
                    </FormField>
                  </div>
                </FormSection>
              )}

              <FormSection title={user ? '2 · Alamat Pengiriman di Indonesia' : '3 · Alamat Pengiriman di Indonesia'}>
                <AddressRegionPicker
                  idPrefix="batch-addr"
                  value={shippingAddress}
                  onChange={setShippingAddress}
                  required
                />
              </FormSection>

              <div className="summary-rows">
                <div className="summary-row total">
                  <span>Total Invoice Rekber ({totalQty} item)</span>
                  <span className="mono">{formatIDR(invoice.totalIdr)}</span>
                </div>
                {!isReadyIndo && (
                  <div className="summary-row dp-highlight">
                    <span>Bisa DP 50% Awal</span>
                    <span className="mono">{formatIDR(invoice.dp50AmountIdr)}</span>
                  </div>
                )}
              </div>

              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <ShieldCheck size={17} />
                {submitting ? 'Mengirim Pesanan...' : `Ajukan ${totalQty} Titipan (Dilindungi Rekber)`}
              </button>
            </form>
          </div>
        </div>
      )}
      {printedInvoice && (
        <InvoiceReceiptModal
          invoice={printedInvoice}
          onClose={() => {
            setPrintedInvoice(null);
            onOrderCreated();
          }}
        />
      )}
    </div>
  );
}

function AnimatedIDR({ value, className }: { value: number; className?: string }) {
  const animated = useAnimatedNumber(value);
  return <div className={className}>{formatIDR(animated)}</div>;
}
