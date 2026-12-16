import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Package,
  Plane,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react';
import { api, setStoredToken } from '../api/client';
import type { Order, User } from '../types';
import { formatForeign, formatIDR } from '../utils/format';
import { OrderTimeline } from '../components/OrderTimeline';
import { OrderActivityLog } from '../components/OrderActivityLog';
import { EscrowCheckoutModal } from '../components/EscrowCheckoutModal';
import { DisputeModal } from '../components/DisputeModal';
import { ReviewModal } from '../components/ReviewModal';
import { InvoiceReceiptModal, type InvoiceReceiptData } from '../components/InvoiceReceiptModal';
import { HoldActionButton } from '../components/ui/HoldActionButton';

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
  const [disputeTarget, setDisputeTarget] = useState<Order | null>(null);
  const [reviewTarget, setReviewTarget] = useState<Order | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [guestStarting, setGuestStarting] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pay' | 'active' | 'done'>('all');
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);
  const [expandedReceiptId, setExpandedReceiptId] = useState<number | null>(null);
  const [invoiceTarget, setInvoiceTarget] = useState<InvoiceReceiptData | null>(null);

  const handleStartGuest = async () => {
    setGuestStarting(true);
    try {
      const res = await api.guestLogin();
      setStoredToken(res.token);
      onNotify('Mode Tamu aktif! Anda dapat menitip & memantau pesanan tanpa login.');
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setGuestStarting(false);
    }
  };

  if (!user) {
    return (
      <div className="empty-state">
        <ShieldCheck size={34} color="var(--brand-teal)" />
        <h1 style={{ fontSize: '1.4rem' }}>Lacak Pesanan &amp; Rekber Aman</h1>
        <p>
          Lanjutkan sebagai Tamu tanpa mendaftar untuk menitip &amp; memantau pesanan Anda, atau masuk
          ke akun yang sudah terdaftar.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            type="button"
            className="btn btn-teal"
            disabled={guestStarting}
            onClick={handleStartGuest}
          >
            {guestStarting ? 'Menyiapkan Sesi Tamu...' : 'Lanjutkan sebagai Tamu'}
          </button>
          <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
            Masuk Akun Penitip
          </button>
        </div>
      </div>
    );
  }

  const clientOrders = orders.filter((o) => o.clientId === user.id);

  const classifyClientOrder = (o: Order): 'pay' | 'active' | 'done' => {
    if (o.status === 'COMPLETED' || o.status === 'CANCELLED') return 'done';
    const needsSettle =
      o.escrowStatus === 'DP_HELD' &&
      o.remainingAmountIdr > 0 &&
      (o.status === 'PURCHASING' || o.status === 'IN_TRANSIT');
    if (o.status === 'AWAITING_PAYMENT' || needsSettle) return 'pay';
    return 'active';
  };

  const filterCounts = {
    all: clientOrders.length,
    pay: clientOrders.filter((o) => classifyClientOrder(o) === 'pay').length,
    active: clientOrders.filter((o) => classifyClientOrder(o) === 'active').length,
    done: clientOrders.filter((o) => classifyClientOrder(o) === 'done').length,
  };

  const visibleOrders =
    statusFilter === 'all'
      ? clientOrders
      : clientOrders.filter((o) => classifyClientOrder(o) === statusFilter);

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
      setConfirmCancelId(null);
      onNotify('Pesanan dibatalkan.');
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRespondProposal = async (
    orderId: number,
    proposalId: number,
    decision: 'accept' | 'decline',
  ) => {
    setBusyId(orderId);
    try {
      await api.respondProposal(orderId, proposalId, decision);
      onNotify(
        decision === 'accept'
          ? 'Usulan toko disetujui! Ringkasan pesanan diperbarui.'
          : 'Usulan toko ditolak.',
      );
      onRefresh();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveDispute = async (orderId: number) => {
    setBusyId(orderId);
    try {
      await api.resolveDispute(orderId);
      onNotify('Sengketa diselesaikan! Dana Rekber dicairkan ke Jastiper.');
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
      {user.isGuest && (
        <div
          className="summary-box"
          style={{
            marginBottom: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            borderColor: 'var(--brand-teal)',
          }}
        >
          <span style={{ fontSize: '0.88rem', color: 'var(--ink-primary)' }}>
            <strong>Mode Tamu aktif ({user.name})</strong> — Simpan akun permanen agar riwayat
            pesanan tetap aman di perangkat lain.
          </span>
          <button type="button" className="btn btn-outline btn-sm" onClick={onRequireAuth}>
            Simpan Akun Permanen
          </button>
        </div>
      )}

      <div className="page-header-row">
        <div>
          <h1 className="page-title">Pesanan Saya</h1>
          <p className="page-subtitle">
            Pantau status Rekber, bayar Lunas atau DP 50%, cek struk belanja asli, dan konfirmasi
            penerimaan barang.
          </p>
        </div>

        {clientOrders.length > 0 && (
          <div className="filter-pills" role="group" aria-label="Filter status pesanan saya">
            {(
              [
                { key: 'all', label: 'Semua' },
                { key: 'pay', label: 'Perlu Bayar' },
                { key: 'active', label: 'Berjalan' },
                { key: 'done', label: 'Selesai / Batal' },
              ] as const
            ).map((pill) => (
              <button
                key={pill.key}
                type="button"
                aria-pressed={statusFilter === pill.key}
                className={`filter-pill ${statusFilter === pill.key ? 'active' : ''}`}
                onClick={() => setStatusFilter(pill.key)}
              >
                {pill.label} ({filterCounts[pill.key]})
              </button>
            ))}
          </div>
        )}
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
      ) : visibleOrders.length === 0 ? (
        <div className="empty-state">
          <strong>Tidak ada pesanan di kategori ini</strong>
          <span>Pilih filter lain untuk melihat pesanan Anda.</span>
        </div>
      ) : (
        <div className="orders-list">
          {visibleOrders.map((order) => {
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

                  <div className="order-card-total">
                    <span className="order-card-total-label">
                      Total Tagihan
                    </span>
                    <span className="mono" style={{ fontSize: '1.22rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {formatIDR(order.totalIdr)}
                    </span>
                    {order.remainingAmountIdr > 0 && order.status !== 'CANCELLED' && (
                      <span className="mono" style={{ display: 'block', fontSize: '0.8rem', color: 'var(--status-amber)', whiteSpace: 'nowrap' }}>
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
                  <div className="receipt-preview-strip" style={{ flexWrap: 'wrap' }}>
                    <img
                      src={order.receiptImageUrl}
                      alt={`Struk atau foto barang ${order.itemTitle}`}
                      className="receipt-thumb"
                    />
                    <div style={{ flex: 1, minWidth: 160 }}>
                      <strong style={{ fontSize: '0.9rem', display: 'block' }}>
                        {isReadyIndo ? 'Foto Barang / Packing dari Jastiper' : 'Struk Belanja Asli Diunggah'}
                      </strong>
                      <span style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                        Bukti belanja terlampir di Rekber JastipGo.
                      </span>
                    </div>
                    {order.receiptImageUrl.startsWith('data:image/') ? (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        aria-expanded={expandedReceiptId === order.id}
                        onClick={() =>
                          setExpandedReceiptId((prev) => (prev === order.id ? null : order.id))
                        }
                      >
                        <ExternalLink size={14} />{' '}
                        {expandedReceiptId === order.id ? 'Tutup Foto' : 'Lihat'}
                      </button>
                    ) : (
                      <a
                        href={order.receiptImageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-outline btn-sm"
                      >
                        <ExternalLink size={14} /> Lihat
                      </a>
                    )}
                    {expandedReceiptId === order.id && (
                      <div style={{ width: '100%', marginTop: 8 }}>
                        <img
                          src={order.receiptImageUrl}
                          alt={`Perbesaran struk ${order.itemTitle}`}
                          style={{
                            maxWidth: '100%',
                            maxHeight: 360,
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-hairline)',
                          }}
                        />
                      </div>
                    )}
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2, flexWrap: 'wrap', minWidth: 0 }}>
                        <span className="mono" style={{ fontWeight: 700, minWidth: 0, overflowWrap: 'anywhere' }}>
                          {order.trackingNumber}
                        </span>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ padding: '4px 10px' }}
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

                {(() => {
                  const pendingProposal = order.proposals?.find((p) => p.status === 'pending');
                  if (!pendingProposal) return null;
                  return (
                    <div className="customs-box warn" style={{ marginTop: 0 }}>
                      <div className="customs-box-title">
                        <AlertTriangle size={16} />
                        {pendingProposal.proposalType === 'OUT_OF_STOCK'
                          ? 'Update Toko: Barang Habis (Usul Refund Penuh)'
                          : pendingProposal.proposalType === 'SUBSTITUTE_ITEM'
                            ? `Update Toko: Usul Barang Pengganti (${pendingProposal.proposedTitle})`
                            : `Update Toko: Harga Berubah (${formatForeign(
                                pendingProposal.proposedForeignPrice ?? order.foreignPrice,
                                order.currencyCode,
                              )})`}
                      </div>
                      {pendingProposal.reason && (
                        <p style={{ fontSize: '0.84rem', margin: '4px 0 8px' }}>{pendingProposal.reason}</p>
                      )}
                      {pendingProposal.photoUrl && (
                        <img
                          src={pendingProposal.photoUrl}
                          alt="Bukti kondisi toko"
                          style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8, marginBottom: 8 }}
                        />
                      )}
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-teal btn-sm"
                          disabled={busyId === order.id}
                          onClick={() => handleRespondProposal(order.id, pendingProposal.id, 'accept')}
                        >
                          Setujui Perubahan
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={busyId === order.id}
                          onClick={() => handleRespondProposal(order.id, pendingProposal.id, 'decline')}
                        >
                          Tolak
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {order.dispute && order.status === 'DISPUTED' && (
                  <div className="summary-box" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <strong style={{ fontSize: '0.88rem', color: 'var(--status-crimson)' }}>
                      Detail Komplain ({order.dispute.category})
                    </strong>
                    <span style={{ fontSize: '0.84rem' }}>{order.dispute.description}</span>
                    {order.dispute.jastiperResponse && (
                      <span style={{ fontSize: '0.84rem', color: 'var(--brand-teal-deep)' }}>
                        <strong>Tanggapan Jastiper:</strong> {order.dispute.jastiperResponse}
                      </span>
                    )}
                  </div>
                )}

                {order.review && (
                  <div className="summary-box" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="badge badge-teal">
                      <Star size={13} fill="currentColor" /> {order.review.rating}/5
                    </span>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{order.review.tags}</span>
                    {order.review.comment && (
                      <span style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                        &ldquo;{order.review.comment}&rdquo;
                      </span>
                    )}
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
                      <>
                        <HoldActionButton
                          disabled={busyId === order.id}
                          onConfirm={() => handleComplete(order.id)}
                          idleLabel={
                            <>
                              <CheckCircle2 size={16} />
                              Tahan 1 dtk · Barang Diterima
                            </>
                          }
                          holdingLabel="Mencairkan Dana Rekber..."
                        />
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          disabled={busyId === order.id}
                          onClick={() => setDisputeTarget(order)}
                        >
                          <ShieldAlert size={15} />
                          Ajukan Komplain
                        </button>
                      </>
                    )}

                    {order.status === 'DISPUTED' && (
                      <button
                        type="button"
                        className="btn btn-teal btn-sm"
                        disabled={busyId === order.id}
                        onClick={() => handleResolveDispute(order.id)}
                      >
                        <CheckCircle2 size={15} />
                        Masalah Selesai &amp; Cairkan Dana
                      </button>
                    )}

                    {order.status === 'COMPLETED' && !order.review && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setReviewTarget(order)}
                      >
                        <Star size={15} />
                        Beri Ulasan
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() =>
                        setInvoiceTarget({
                          invoiceNumber: `INV-${order.id}`,
                          routeLabel:
                            order.fulfillmentMode === 'ready_indo'
                              ? 'READY INDO'
                              : `${order.destinationCity || 'HANDCARRY'} ✈ ID`,
                          issuedAt: new Date(order.createdAt).toLocaleDateString('id-ID'),
                          items: [
                            {
                              title: order.itemTitle,
                              quantity: order.quantity,
                              subtotalIdr: order.itemSubtotalIdr,
                            },
                          ],
                          feeIdr: order.jastipFeeIdr + order.escrowFeeIdr,
                          shippingIdr: order.domesticShippingIdr,
                          totalIdr: order.totalIdr,
                          dpAmountIdr: order.dp50AmountIdr,
                          stampLabel:
                            order.escrowStatus === 'RELEASED'
                              ? 'DANA CAIR'
                              : order.status === 'DISPUTED'
                                ? 'REKBER HOLD'
                                : 'REKBER AMAN',
                        })
                      }
                    >
                      <Printer size={14} />
                      Cetak Invoice
                    </button>

                    {(order.status === 'PENDING_CONFIRMATION' ||
                      order.status === 'AWAITING_PAYMENT') &&
                      (confirmCancelId === order.id ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={busyId === order.id}
                            onClick={() => handleCancel(order.id)}
                          >
                            Konfirmasi Batal
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => setConfirmCancelId(null)}
                          >
                            Kembali
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          disabled={busyId === order.id}
                          onClick={() => setConfirmCancelId(order.id)}
                        >
                          Batalkan
                        </button>
                      ))}
                  </div>
                </div>

                <OrderActivityLog order={order} />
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

      {disputeTarget && (
        <DisputeModal
          order={disputeTarget}
          onClose={() => setDisputeTarget(null)}
          onOpened={() => {
            setDisputeTarget(null);
            onNotify('Komplain dibuka! Pencairan dana Rekber dibekukan sementara.');
            onRefresh();
          }}
        />
      )}

      {reviewTarget && (
        <ReviewModal
          order={reviewTarget}
          onClose={() => setReviewTarget(null)}
          onSubmitted={() => {
            setReviewTarget(null);
            onNotify('Terima kasih! Ulasan terverifikasi Anda telah dipublikasikan.');
            onRefresh();
          }}
        />
      )}
      {invoiceTarget && (
        <InvoiceReceiptModal
          invoice={invoiceTarget}
          onClose={() => setInvoiceTarget(null)}
        />
      )}
    </div>
  );
}
