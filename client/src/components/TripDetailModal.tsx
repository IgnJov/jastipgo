import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Package,
  Plane,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from '../api/client';
import type { CatalogItem, Trip, User } from '../types';
import { formatDateID, formatFeeLabel, formatForeign, formatIDR } from '../utils/format';
import { AddressRegionPicker } from './AddressRegionPicker';
import { computeLocalEstimate } from '../utils/pricing';

interface TripDetailModalProps {
  trip: Trip;
  user: User | null;
  onClose: () => void;
  onShare?: (trip: Trip) => void;
  onRequireAuth: () => void;
  onGuestCreated?: (user: User) => void;
  onOrderCreated: () => void;
}

export function TripDetailModal({
  trip,
  user,
  onClose,
  onShare,
  onRequireAuth,
  onGuestCreated,
  onOrderCreated,
}: TripDetailModalProps) {
  const isReadyIndo = trip.fulfillmentMode === 'ready_indo';
  const allowCustomItems = trip.allowCustomItems !== false;
  const firstItem = trip.catalogItems.find((c) => c.stockQty > 0) || null;
  const hasAvailableCatalog = firstItem !== null;
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  const [selectedCatalogId, setSelectedCatalogId] = useState<number | null>(
    firstItem ? firstItem.id : null,
  );
  const [itemTitle, setItemTitle] = useState(firstItem ? firstItem.title : '');
  const [foreignPrice, setForeignPrice] = useState(
    firstItem ? firstItem.foreignPrice : isReadyIndo ? 150000 : 5000,
  );
  const [estWeightKg, setEstWeightKg] = useState(firstItem ? firstItem.estWeightKg : 0.5);
  const [quantity, setQuantity] = useState(1);
  const [itemNotes, setItemNotes] = useState('');
  const [domesticShippingIdr, setDomesticShippingIdr] = useState(isReadyIndo ? 22000 : 25000);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState(
    user?.city ? `${user.city}, Indonesia` : '',
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    lastFocusedRef.current = document.activeElement as HTMLElement | null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (lastFocusedRef.current && typeof lastFocusedRef.current.focus === 'function') {
        lastFocusedRef.current.focus();
      }
    };
  }, [onClose]);

  const selectedCatalogItem =
    selectedCatalogId !== null
      ? trip.catalogItems.find((c) => c.id === selectedCatalogId) || null
      : null;

  const handleSelectCatalog = (item: CatalogItem) => {
    if (item.stockQty <= 0) return;
    setSelectedCatalogId(item.id);
    setItemTitle(item.title);
    setForeignPrice(item.foreignPrice);
    setEstWeightKg(item.estWeightKg);
    setQuantity((q) => Math.min(q, Math.max(1, item.stockQty)));
  };

  const estimate = computeLocalEstimate({
    fulfillmentMode: trip.fulfillmentMode,
    currencyCode: trip.currencyCode,
    foreignPrice,
    quantity,
    weightKg: estWeightKg,
    exchangeRateIdr: trip.exchangeRateIdr,
    feeType: trip.feeType,
    feeValue: trip.feeValue,
    domesticShippingIdr,
    hasNpwp: true,
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (user && user.role !== 'client') {
      setError('Anda sedang masuk sebagai Jastiper. Ganti ke akun Penitip (Client) untuk menitip barang.');
      return;
    }
    if (!allowCustomItems && selectedCatalogId === null) {
      setError('Silakan pilih produk dari Etalase Jastiper terlebih dahulu.');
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
    setLoading(true);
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
      await api.createOrder({
        tripId: trip.id,
        catalogItemId: selectedCatalogId,
        itemTitle,
        itemNotes: !user && guestPhone.trim()
          ? [itemNotes.trim(), `WA Pemesan: ${guestPhone.trim()}`].filter(Boolean).join(' · ')
          : itemNotes,
        quantity,
        estWeightKg,
        foreignPrice,
        domesticShippingIdr,
        shippingAddress: shippingAddress.trim(),
      });
      onOrderCreated();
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
      aria-labelledby="trip-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet">
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 id="trip-modal-title" style={{ fontSize: '1.35rem' }}>
                {trip.title ||
                  (isReadyIndo
                    ? `Ready Indo · ${trip.destinationCity}`
                    : `PO Handcarry ${trip.destinationCity} (${trip.airportCode} → CGK)`)}
              </h2>
              <span className="badge badge-teal">
                {isReadyIndo ? <Package size={13} /> : <Plane size={13} />}
                {isReadyIndo ? 'Tanpa Penerbangan' : `Close PO ${formatDateID(trip.closePoDate)}`}
              </span>
            </div>
            <p
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginTop: 5,
                fontSize: '0.9rem',
                color: 'var(--ink-secondary)',
              }}
            >
              <span>Oleh {trip.jastiperName}</span>
              {trip.jastiperVerified && <BadgeCheck size={15} color="var(--brand-teal)" />}
              <span>· {formatFeeLabel(trip.feeType, trip.feeValue)}</span>
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            {onShare && (
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => onShare(trip)}
                aria-label="Bagikan Poster QR"
                title="Bagikan Poster QR"
              >
                <Share2 size={17} />
              </button>
            )}
            <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Tutup">
              <X size={18} />
            </button>
          </div>
        </div>

        {trip.status !== 'open' && (
          <div className="customs-box warn" style={{ marginTop: 0 }}>
            <div className="customs-box-title">
              <AlertTriangle size={16} />
              PO / Etalase Berstatus {trip.status.toUpperCase()}
            </div>
            <span>
              Listing ini sudah tidak menerima titipan baru. Anda tetap dapat melihat detail
              etalase atau tutup jendela ini untuk melihat jadwal terbuka lainnya di Jelajah.
            </span>
          </div>
        )}

        <p style={{ fontSize: '0.92rem', color: 'var(--ink-secondary)' }}>{trip.notes}</p>

        {trip.recentReviews && trip.recentReviews.length > 0 && (
          <div className="summary-box" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <strong style={{ fontSize: '0.84rem', color: 'var(--ink-primary)' }}>
              Ulasan Terverifikasi ({trip.jastiperRating.toFixed(1)}★ · {trip.reviewCount ?? trip.recentReviews.length} ulasan)
            </strong>
            {trip.recentReviews.slice(0, 2).map((rev) => (
              <div key={rev.id} style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                <strong>{rev.clientName}</strong> ({rev.rating}★)
                {rev.tags ? ` · ${rev.tags}` : ''}
                {rev.comment ? ` — "${rev.comment}"` : ''}
              </div>
            ))}
          </div>
        )}

        {/* Etalase Quick Picker */}
        {trip.catalogItems.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <strong style={{ fontSize: '0.88rem', color: 'var(--ink-primary)' }}>
              {allowCustomItems
                ? 'Pilih dari Etalase Jastiper (atau isi barang custom di bawah)'
                : 'Pilih Produk dari Etalase Jastiper (Hanya Produk Etalase)'}
            </strong>
            <div className="catalog-list">
              {trip.catalogItems.map((item) => {
                const isOutOfStock = item.stockQty <= 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={isOutOfStock}
                    className={`catalog-option ${selectedCatalogId === item.id ? 'selected' : ''} ${
                      isOutOfStock ? 'out-of-stock' : ''
                    }`}
                    onClick={() => handleSelectCatalog(item)}
                  >
                    {item.imageUrl && <img src={item.imageUrl} alt={item.title} />}
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: '0.88rem',
                          color: 'var(--ink-primary)',
                          lineHeight: 1.25,
                        }}
                      >
                        {item.title}
                      </div>
                      <div className="mono" style={{ fontSize: '0.82rem', color: 'var(--brand-teal)', marginTop: 3 }}>
                        {formatForeign(item.foreignPrice, trip.currencyCode)}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: isOutOfStock ? 'var(--brand-coral)' : 'var(--ink-muted)', display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                        {isOutOfStock ? (
                          <span className="badge badge-danger">Habis</span>
                        ) : (
                          <span>Stok {item.stockQty}</span>
                        )}
                        <span>· {item.estWeightKg} kg</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {!allowCustomItems && !hasAvailableCatalog && (
          <div className="customs-box warn" style={{ marginTop: 0 }}>
            <div className="customs-box-title">
              <AlertTriangle size={16} />
              Hanya Produk Etalase
            </div>
            <span>
              Jastiper ini belum menambahkan produk ke Etalase atau semua stok sedang habis.
            </span>
          </div>
        )}

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            {allowCustomItems && (
              <>
                <div className="field field-full">
                  <label htmlFor="order-title">Nama Barang yang Dititip</label>
                  <input
                    id="order-title"
                    required
                    value={itemTitle}
                    onChange={(e) => {
                      setSelectedCatalogId(null);
                      setItemTitle(e.target.value);
                    }}
                    placeholder="Contoh: Onitsuka Tiger Mexico 66 / Pisang Bolen Keju"
                  />
                </div>

                <div className="field">
                  <label htmlFor="order-price">
                    {isReadyIndo ? 'Harga Barang (IDR)' : `Harga di Toko (${trip.currencyCode})`}
                  </label>
                  <input
                    id="order-price"
                    type="number"
                    required
                    min={1}
                    value={foreignPrice}
                    onChange={(e) => setForeignPrice(Number(e.target.value))}
                  />
                </div>
              </>
            )}

            <div className="field">
              <label htmlFor="order-qty">Jumlah (Qty)</label>
              <input
                id="order-qty"
                type="number"
                required
                min={1}
                max={selectedCatalogItem ? selectedCatalogItem.stockQty : undefined}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
              />
            </div>

            {allowCustomItems && (
              <div className="field">
                <label htmlFor="order-weight">Perkiraan Berat per Item (kg)</label>
                <input
                  id="order-weight"
                  type="number"
                  step="0.1"
                  min={0.1}
                  value={estWeightKg}
                  onChange={(e) => setEstWeightKg(Number(e.target.value))}
                />
              </div>
            )}

            <div className="field">
              <label htmlFor="order-courier">Pilihan Estimasi Kurir Lokal</label>
              <select
                id="order-courier"
                value={domesticShippingIdr}
                onChange={(e) => setDomesticShippingIdr(Number(e.target.value))}
              >
                <option value={18000}>JNE / J&amp;T Reguler — Rp 18.000</option>
                <option value={22000}>Paxel Same-Day — Rp 22.000</option>
                <option value={25000}>GoSend / GrabExpress — Rp 25.000</option>
                <option value={0}>Antar Manual / COD — Rp 0</option>
              </select>
            </div>

            <div className="field field-full">
              <label htmlFor="order-notes">Catatan Varian, Ukuran, atau Toko</label>
              <input
                id="order-notes"
                value={itemNotes}
                onChange={(e) => setItemNotes(e.target.value)}
                placeholder="Contoh: Size 39 warna Cream, sertakan struk asli"
              />
            </div>

            {!user && (
              <>
                <div
                  className="field field-full"
                  style={{
                    background: 'var(--bg-paper)',
                    border: '1px solid var(--border-soft)',
                    borderRadius: 12,
                    padding: '10px 12px',
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--brand-teal-deep)' }}>
                    Mode Tamu aktif — bisa langsung titip tanpa wajib login.
                  </span>
                  <button
                    type="button"
                    className="btn-link"
                    style={{
                      background: 'none',
                      border: 0,
                      color: 'var(--brand-teal)',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      padding: 0,
                      textDecoration: 'underline',
                    }}
                    onClick={onRequireAuth}
                  >
                    Sudah punya akun? Masuk
                  </button>
                </div>
                <div className="field">
                  <label htmlFor="guest-client-name">Nama Pemesan</label>
                  <input
                    id="guest-client-name"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Contoh: Rani Putri"
                  />
                </div>
                <div className="field">
                  <label htmlFor="guest-client-phone">No. WhatsApp / HP</label>
                  <input
                    id="guest-client-phone"
                    type="tel"
                    required
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="Contoh: 08123456789"
                  />
                </div>
              </>
            )}

            <div className="field field-full">
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
                Alamat Pengiriman di Indonesia
              </span>
              <AddressRegionPicker
                idPrefix="order-addr"
                value={shippingAddress}
                onChange={setShippingAddress}
                required
              />
            </div>
          </div>

          {/* Live Transparent Cost Summary */}
          <div className="summary-rows">
            <div className="summary-row">
              <span>
                Subtotal Barang{' '}
                {!isReadyIndo
                  ? `(${formatForeign(foreignPrice * quantity, trip.currencyCode)} × Rp ${trip.exchangeRateIdr.toLocaleString('id-ID')})`
                  : ''}
              </span>
              <span className="mono">{formatIDR(estimate.itemSubtotalIdr)}</span>
            </div>
            <div className="summary-row">
              <span>Fee Jastiper</span>
              <span className="mono">{formatIDR(estimate.jastipFeeIdr)}</span>
            </div>
            <div className="summary-row">
              <span>Proteksi Rekber JastipGo</span>
              <span className="mono">{formatIDR(estimate.escrowFeeIdr)}</span>
            </div>
            <div className="summary-row">
              <span>Estimasi Kurir Lokal</span>
              <span className="mono">{formatIDR(estimate.domesticShippingIdr)}</span>
            </div>
            <div className="summary-row total">
              <span>Total Tagihan Rekber</span>
              <span className="mono">{formatIDR(estimate.totalIdr)}</span>
            </div>
            {!isReadyIndo && (
              <div className="summary-row dp-highlight">
                <span>Bisa DP 50% dulu saat checkout</span>
                <span className="mono">{formatIDR(estimate.dp50AmountIdr)}</span>
              </div>
            )}
          </div>

          {estimate.exceedsCustomsThreshold && (
            <div className="customs-box warn" style={{ marginTop: 0 }}>
              <div className="customs-box-title">
                <AlertTriangle size={16} />
                Perhatian Bea Cukai (~USD {estimate.estimatedValueUsd.toFixed(0)} &gt; USD 500)
              </div>
              <span>
                Barang ini melebihi batas bebas bea masuk penumpang USD 500. Estimasi pajak kelebihan
                sekitar <strong className="mono">{formatIDR(estimate.estimatedCustomsIdr)}</strong>.
              </span>
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading || trip.status !== 'open' || (!allowCustomItems && !hasAvailableCatalog)}
          >
            <ShieldCheck size={17} />
            {trip.status !== 'open'
              ? 'PO / Etalase Sudah Tutup'
              : !allowCustomItems && !hasAvailableCatalog
                ? 'Etalase Belum Tersedia'
                : loading
                  ? 'Mengirim Pesanan...'
                  : 'Ajukan Titipan (Dilindungi Rekber)'}
          </button>
        </form>
      </div>
    </div>
  );
}
