import { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Package,
  Plane,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { api } from '../api/client';
import type { Order, User } from '../types';
import { formatForeign, formatIDR } from '../utils/format';
import { OrderTimeline } from '../components/OrderTimeline';
import { EscrowCheckoutModal } from '../components/EscrowCheckoutModal';

interface OrdersPageProps {
  user: User | null;
  orders: Order[];
  onRefresh: () => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}

export function OrdersPage({
  user,
  orders,
  onRefresh,
  onRequireAuth,
  onNotify,
}: OrdersPageProps) {
  const [checkoutTarget, setCheckoutTarget] = useState<{
    order: Order;
    kind: 'initial' | 'settle';
  } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  if (!user) {
    return (
      <div className="empty-state">
        <ShieldCheck size={34} color="var(--brand-teal)" />
        <h1 style={{ fontSize: '1.4rem' }}>Lacak Pesanan &amp; Rekber Aman</h1>
        <p>Masuk sebagai Penitip (contoh akun demo Siti Rahma) untuk melihat dan membayar pesanan Anda.</p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Masuk Akun Penitip
        </button>
      </div>
    );
  }

  const clientOrders = orders.filter((o) => o.clientId === user.id);

  const handleComplete = async (orderId: number) => {
    setBusyId(orderId);
    try {
      await api.completeOrder(orderId);
      onNotify('Pesanan selesai! Dana Rekber telah dicairkan ke Jastiper.');
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (orderId: number) => {
    setBusyId(orderId);
    try {
      await api.cancelOrder(orderId, 'Dibatalkan oleh Penitip');
      onNotify('Pesanan dibatalkan.');
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const copyTracking = (resi: string) => {
    navigator.clipboard?.writeText(resi).catch(() => {});
    onNotify(`No. Resi ${resi} disalin!`);
  };

  return (
    <div>
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Pesanan Saya</h1>
          <p className="page-subtitle">
            Pantau status Rekber, bayar Lunas atau DP 50%, cek struk belanja asli, dan konfirmasi
            penerimaan barang.
          </p>
        </div>
      </div>

      {clientOrders.length === 0 ? (
        <div className="empty-state">
          <strong>Belum ada pesanan atas nama {user.name}</strong>
          <span>
            {user.role === 'jastiper'
              ? 'Anda sedang login sebagai Jastiper. Cek tab Studio Jastiper untuk mengelola pesanan masuk, atau ganti ke akun demo Siti Rahma (Penitip).'
              : 'Jelajahi jadwal PO Handcarry atau Ready Indo untuk mulai menitip barang.'}
          </span>
        </div>
      ) : (
        <div className="orders-list">
          {clientOrders.map((order) => {
            const isReadyIndo = order.fulfillmentMode === 'ready_indo';
            const needsSettlement =
              order.escrowStatus === 'DP_HELD' &&
              order.remainingAmountIdr > 0 &&
              (order.status === 'PURCHASING' || order.status === 'IN_TRANSIT');

            return (
              <article key={order.id} className="order-card">
                <div className="order-card-head">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                      <span className="mono" style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--brand-teal)' }}>
                        {order.orderCode}
                      </span>
                      <span className="badge badge-teal">
                        {isReadyIndo ? <Package size={12} /> : <Plane size={12} />}
                        {isReadyIndo ? 'Ready Indo' : 'PO Handcarry'}
                      </span>
                      <span
                        className={`badge ${
                          order.escrowStatus === 'RELEASED' || order.escrowStatus === 'HELD'
                            ? 'badge-emerald'
                            : order.escrowStatus === 'DP_HELD'
                              ? 'badge-amber'
                              : order.escrowStatus === 'REFUNDED'
                                ? 'badge-crimson'
                                : 'badge-neutral'
                        }`}
                      >
                        <ShieldCheck size={12} />
                        {order.escrowStatus === 'HELD'
                          ? 'Dana Lunas Ditahan Rekber'
                          : order.escrowStatus === 'DP_HELD'
                            ? 'DP 50% Ditahan Rekber'
                            : order.escrowStatus === 'RELEASED'
                              ? 'Dana Cair ke Jastiper'
                              : order.escrowStatus === 'REFUNDED'
                                ? 'Dana Dikembalikan'
                                : 'Belum Dibayar'}
                      </span>
                    </div>
                    <h2 style={{ fontSize: '1.2rem' }}>{order.itemTitle}</h2>
                    <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
                      Jastiper: <strong>{order.jastiperName}</strong> · Qty {order.quantity} ·{' '}
                      {formatForeign(order.foreignPrice * order.quantity, order.currencyCode)}
                    </p>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', display: 'block' }}>
                      Total Tagihan
                    </span>
                    <span className="mono" style={{ fontSize: '1.22rem', fontWeight: 700 }}>
                      {formatIDR(order.totalIdr)}
                    </span>
                    {order.remainingAmountIdr > 0 && order.status !== 'CANCELLED' && (
                      <span className="mono" style={{ display: 'block', fontSize: '0.8rem', color: 'var(--status-amber)' }}>
                        Sisa: {formatIDR(order.remainingAmountIdr)}
                      </span>
                    )}
                  </div>
                </div>

                <OrderTimeline
                  fulfillmentMode={order.fulfillmentMode}
                  status={order.status}
                  escrowStatus={order.escrowStatus}
                  remainingAmountIdr={order.remainingAmountIdr}
                />

                {order.receiptImageUrl && (
                  <div className="receipt-preview-strip">
                    <img
                      src={order.receiptImageUrl}
                      alt={`Struk atau foto barang ${order.itemTitle}`}
                      className="receipt-thumb"
                    />
                    <div style={{ flex: 1 }}>
                      <strong style={{ fontSize: '0.9rem', display: 'block' }}>
                        {isReadyIndo ? 'Foto Barang / Packing dari Jastiper' : 'Struk Belanja Asli Diunggah'}
                      </strong>
                      <span style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                        Bukti belanja terlampir di Rekber JastipGo.
                      </span>
                    </div>
                    <a
                      href={order.receiptImageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-outline btn-sm"
                    >
                      <ExternalLink size={14} /> Lihat
                    </a>
                  </div>
                )}

                {order.trackingNumber && (
                  <div className="order-meta-strip">
                    <div>
                      <span className="metric-cell-label">Kurir Lokal</span>
                      <span className="metric-cell-value" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Truck size={15} color="var(--brand-teal)" />
                        {order.domesticCourier}
                      </span>
                    </div>
                    <div>
                      <span className="metric-cell-label">No. Resi / Info Driver</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                        <span className="mono" style={{ fontWeight: 700 }}>
                          {order.trackingNumber}
                        </span>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ minHeight: 28, padding: '2px 8px' }}
                          onClick={() => copyTracking(order.trackingNumber)}
                        >
                          <Copy size={12} /> Salin
                        </button>
                      </div>
                    </div>
                    <div>
                      <span className="metric-cell-label">Alamat Tujuan</span>
                      <span style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                        {order.shippingAddress}
                      </span>
                    </div>
                  </div>
                )}

                <div className="order-actions-row">
                  <span style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                    {order.events[order.events.length - 1]?.note || ''}
                  </span>

                  <div className="order-actions-btns">
                    {order.status === 'AWAITING_PAYMENT' && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setCheckoutTarget({ order, kind: 'initial' })}
                      >
                        <CreditCard size={17} />
                        {isReadyIndo ? 'Bayar Rekber (Lunas)' : 'Bayar Rekber (Lunas / DP 50%)'}
                      </button>
                    )}

                    {needsSettlement && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setCheckoutTarget({ order, kind: 'settle' })}
                      >
                        <CreditCard size={17} />
                        Lunasi Sisa {formatIDR(order.remainingAmountIdr)}
                      </button>
                    )}

                    {order.status === 'SHIPPED_LOCAL' && (
                      <button
                        type="button"
                        className="btn btn-teal"
                        disabled={busyId === order.id}
                        onClick={() => handleComplete(order.id)}
                      >
                        <CheckCircle2 size={17} />
                        Konfirmasi Barang Diterima
                      </button>
                    )}

                    {(order.status === 'PENDING_CONFIRMATION' ||
                      order.status === 'AWAITING_PAYMENT') && (
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        disabled={busyId === order.id}
                        onClick={() => handleCancel(order.id)}
                      >
                        Batalkan
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {checkoutTarget && (
        <EscrowCheckoutModal
          order={checkoutTarget.order}
          checkoutKind={checkoutTarget.kind}
          onClose={() => setCheckoutTarget(null)}
          onPaid={() => {
            setCheckoutTarget(null);
            onNotify(
              checkoutTarget.kind === 'settle'
                ? 'Pelunasan 50% berhasil! Jastiper kini dapat mengirim via kurir lokal.'
                : 'Pembayaran berhasil masuk ke Rekber JastipGo!',
            );
            onRefresh();
          }}
        />
      )}
    </div>
  );
}
