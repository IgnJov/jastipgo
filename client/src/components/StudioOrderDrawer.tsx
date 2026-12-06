import { useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Lock,
  Package,
  Plane,
  Store,
  Truck,
  X,
} from 'lucide-react';
import type { Order } from '../types';
import {
  hasPendingStoreProposal,
  isOrderReadyToShip,
  type ClientBundle,
  type ShoppingItemSummary,
} from '../utils/orderGrouping';
import { formatIDR } from '../utils/format';
import { OrderTimeline } from './OrderTimeline';
import { OrderActivityLog } from './OrderActivityLog';

export type DrawerContextState =
  | { type: 'order'; id: number; listKeys: number[] }
  | { type: 'client'; id: string; listKeys: string[] }
  | { type: 'item'; id: string; listKeys: string[] };

interface StudioOrderDrawerProps {
  drawer: DrawerContextState | null;
  orders: Order[];
  clientBundles: ClientBundle[];
  shoppingItems: ShoppingItemSummary[];
  busyId: number | null;
  disputeReplies: Record<number, string>;
  onDisputeReplyChange: (orderId: number, value: string) => void;
  onClose: () => void;
  onNavigate: (delta: -1 | 1) => void;
  onSelectOrder: (orderId: number) => void;
  onConfirmOrder: (orderId: number) => void;
  onOpenProposal: (order: Order) => void;
  onOpenReceipt: (order: Order) => void;
  onOpenBulkReceipt: (orderIds: number[], itemLabel?: string) => void;
  onOpenShip: (targets: Order[]) => void;
  onWithdrawProposal: (orderId: number, proposalId: number) => void;
  onRespondDispute: (orderId: number, resolution: 'RESEND_OR_KEEP' | 'REFUND') => void;
}

export function StudioOrderDrawer({
  drawer,
  orders,
  clientBundles,
  shoppingItems,
  busyId,
  disputeReplies,
  onDisputeReplyChange,
  onClose,
  onNavigate,
  onSelectOrder,
  onConfirmOrder,
  onOpenProposal,
  onOpenReceipt,
  onOpenBulkReceipt,
  onOpenShip,
  onWithdrawProposal,
  onRespondDispute,
}: StudioOrderDrawerProps) {
  const panelRef = useRef<HTMLElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!drawer) return;
    lastFocusedRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();
    return () => {
      if (lastFocusedRef.current && typeof lastFocusedRef.current.focus === 'function') {
        lastFocusedRef.current.focus();
      }
    };
  }, [Boolean(drawer)]);

  useEffect(() => {
    if (!drawer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA' && activeTag !== 'SELECT') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onNavigate(-1);
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          onNavigate(1);
          return;
        }
      }
      if (e.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawer, onClose, onNavigate]);

  if (!drawer) return null;

  const idx =
    drawer.type === 'order'
      ? drawer.listKeys.indexOf(drawer.id)
      : drawer.listKeys.indexOf(drawer.id);
  const hasPrev = idx > 0;
  const hasNext = idx >= 0 && idx < drawer.listKeys.length - 1;

  const activeOrder =
    drawer.type === 'order' ? orders.find((o) => o.id === drawer.id) ?? null : null;
  const activeBundle =
    drawer.type === 'client' ? clientBundles.find((b) => b.key === drawer.id) ?? null : null;
  const activeItem =
    drawer.type === 'item' ? shoppingItems.find((i) => i.key === drawer.id) ?? null : null;

  if (
    (drawer.type === 'order' && !activeOrder) ||
    (drawer.type === 'client' && !activeBundle) ||
    (drawer.type === 'item' && !activeItem)
  ) {
    return null;
  }

  return (
    <div
      className="studio-drawer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="studio-drawer-title"
        tabIndex={-1}
        className="studio-drawer-panel"
      >
        {/* Header */}
        <div className="studio-drawer-header">
          <div className="studio-drawer-head-main">
            {activeOrder && (
              <>
                <div className="studio-drawer-badges">
                  <h2 id="studio-drawer-title" className="mono studio-drawer-code">
                    {activeOrder.orderCode}
                  </h2>
                  <span className="badge badge-teal">
                    {activeOrder.fulfillmentMode === 'ready_indo' ? (
                      <Package size={12} />
                    ) : (
                      <Plane size={12} />
                    )}
                    {activeOrder.fulfillmentMode === 'ready_indo'
                      ? 'Ready Indo'
                      : 'PO Handcarry'}
                  </span>
                </div>
                <p className="studio-drawer-sub">
                  {idx + 1} dari {drawer.listKeys.length} · {activeOrder.clientName} (
                  {activeOrder.clientCity})
                </p>
              </>
            )}

            {activeBundle && (
              <>
                <h2 id="studio-drawer-title" className="studio-drawer-title-text">
                  {activeBundle.clientName} · {activeBundle.clientCity}
                </h2>
                <p className="studio-drawer-sub">
                  {activeBundle.orders.length} item ({activeBundle.totalWeightKg.toFixed(1)} kg) ·{' '}
                  {activeBundle.routeLabel}
                </p>
              </>
            )}

            {activeItem && (
              <>
                <h2 id="studio-drawer-title" className="studio-drawer-title-text">
                  {activeItem.itemTitle}
                </h2>
                <p className="studio-drawer-sub">
                  <Store size={12} aria-hidden="true" /> {activeItem.tripLabel} · Total{' '}
                  {activeItem.totalQty} pcs ({activeItem.orders.length} order)
                </p>
              </>
            )}
          </div>

          <div className="studio-drawer-nav">
            <button
              type="button"
              className="studio-icon-btn"
              disabled={!hasPrev}
              onClick={() => onNavigate(-1)}
              aria-label="Sebelumnya"
              title="Sebelumnya (←)"
            >
              <ArrowLeft size={16} />
            </button>
            <button
              type="button"
              className="studio-icon-btn"
              disabled={!hasNext}
              onClick={() => onNavigate(1)}
              aria-label="Berikutnya"
              title="Berikutnya (→)"
            >
              <ArrowRight size={16} />
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              className="studio-icon-btn"
              onClick={onClose}
              aria-label="Tutup panel"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="studio-drawer-body">
          {activeOrder && (() => {
            const isReadyIndo = activeOrder.fulfillmentMode === 'ready_indo';
            const waitingForDp =
              activeOrder.remainingAmountIdr > 0 || activeOrder.escrowStatus === 'DP_HELD';
            const canShipNow = isOrderReadyToShip(activeOrder);
            const pendingProposal =
              activeOrder.status === 'PURCHASING'
                ? (activeOrder.proposals?.find((p) => p.status === 'pending') ?? null)
                : null;

            return (
              <>
                <div className="studio-drawer-card">
                  <div className="studio-drawer-item-top">
                    <div>
                      <h3 className="studio-drawer-item-title">{activeOrder.itemTitle}</h3>
                      <p className="studio-drawer-item-meta">
                        Qty {activeOrder.quantity} · {activeOrder.estWeightKg} kg
                      </p>
                    </div>
                    <div className="studio-drawer-price">
                      <span className="mono">{formatIDR(activeOrder.totalIdr)}</span>
                      <span>Masuk Rekber: {formatIDR(activeOrder.paidAmountIdr)}</span>
                    </div>
                  </div>
                  <div className="studio-drawer-address">
                    <strong>
                      {activeOrder.clientName} · {activeOrder.clientCity}
                    </strong>
                    {activeOrder.shippingAddress && <span>{activeOrder.shippingAddress}</span>}
                    {activeOrder.itemNotes && (
                      <span className="studio-drawer-note">
                        Catatan: {activeOrder.itemNotes}
                      </span>
                    )}
                  </div>
                </div>

                {waitingForDp &&
                  activeOrder.status !== 'AWAITING_PAYMENT' &&
                  activeOrder.status !== 'PENDING_CONFIRMATION' &&
                  activeOrder.status !== 'CANCELLED' && (
                    <div className="badge badge-amber" style={{ alignSelf: 'flex-start' }}>
                      <AlertCircle size={13} />
                      Menunggu Pelunasan 50% ({formatIDR(activeOrder.remainingAmountIdr)})
                    </div>
                  )}

                <OrderTimeline
                  fulfillmentMode={activeOrder.fulfillmentMode}
                  status={activeOrder.status}
                  escrowStatus={activeOrder.escrowStatus}
                  remainingAmountIdr={activeOrder.remainingAmountIdr}
                />

                {activeOrder.trackingNumber && (
                  <div className="order-meta-strip">
                    <div>
                      <span className="metric-cell-label">Kurir Lokal Terkirim</span>
                      <span className="metric-cell-value" style={{ display: 'inline-flex', gap: 6 }}>
                        <Truck size={15} color="var(--brand-teal)" />
                        {activeOrder.domesticCourier}
                      </span>
                    </div>
                    <div>
                      <span className="metric-cell-label">No. Resi / Info Driver</span>
                      <span className="metric-cell-value mono">{activeOrder.trackingNumber}</span>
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
                            ? `Usulan pengganti: ${pendingProposal.proposedTitle}${pendingProposal.proposedForeignPrice ? ` (${pendingProposal.proposedForeignPrice} ${activeOrder.currencyCode})` : ''}.`
                            : `Usulan harga baru: ${pendingProposal.proposedForeignPrice} ${activeOrder.currencyCode}.`}
                        {pendingProposal.reason ? ` Alasan: ${pendingProposal.reason}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger-outline btn-sm"
                      disabled={busyId === activeOrder.id}
                      onClick={() => onWithdrawProposal(activeOrder.id, pendingProposal.id)}
                    >
                      Batalkan Update
                    </button>
                  </div>
                )}

                {activeOrder.status === 'DISPUTED' && activeOrder.dispute && (
                  <div className="dispute-box">
                    <strong>Komplain Penitip: {activeOrder.dispute.category}</strong>
                    <p>{activeOrder.dispute.description}</p>
                    {!activeOrder.dispute.jastiperResponse && (
                      <div className="dispute-respond-row">
                        <input
                          type="text"
                          placeholder="Tulis tanggapan Jastiper..."
                          value={disputeReplies[activeOrder.id] ?? ''}
                          onChange={(e) => onDisputeReplyChange(activeOrder.id, e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={busyId === activeOrder.id}
                          onClick={() => onRespondDispute(activeOrder.id, 'RESEND_OR_KEEP')}
                        >
                          Beri Solusi
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busyId === activeOrder.id}
                          onClick={() => onRespondDispute(activeOrder.id, 'REFUND')}
                        >
                          Setujui Refund
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <OrderActivityLog order={activeOrder} />

                <div className="studio-drawer-actions">
                  {activeOrder.status === 'PENDING_CONFIRMATION' && (
                    <button
                      type="button"
                      className="btn btn-teal"
                      disabled={busyId === activeOrder.id}
                      onClick={() => onConfirmOrder(activeOrder.id)}
                    >
                      <CheckCircle2 size={16} />
                      Terima &amp; Kunci Slot
                    </button>
                  )}

                  {activeOrder.status === 'PURCHASING' && (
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
                        onClick={() => onOpenProposal(activeOrder)}
                      >
                        <AlertCircle size={15} />
                        {pendingProposal ? 'Update Terkirim (Menunggu)' : 'Info Toko / Harga'}
                      </button>
                      <button
                        type="button"
                        className={isReadyIndo ? 'btn btn-outline' : 'btn btn-teal'}
                        disabled={Boolean(pendingProposal)}
                        title={
                          pendingProposal
                            ? 'Terkunci sementara sampai Penitip merespons update kondisi toko'
                            : undefined
                        }
                        onClick={() => onOpenReceipt(activeOrder)}
                      >
                        <Camera size={16} />
                        {isReadyIndo ? 'Foto Barang (Opsional)' : 'Upload Struk & Handcarry'}
                      </button>
                    </>
                  )}

                  {canShipNow && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => onOpenShip([activeOrder])}
                    >
                      <Truck size={16} />
                      Input Resi Kurir Lokal
                    </button>
                  )}
                </div>
              </>
            );
          })()}

          {activeBundle && (
            <>
              <div className="studio-drawer-card">
                <span className="metric-cell-label">Alamat Pengiriman</span>
                <p style={{ marginTop: 4, fontSize: '0.88rem' }}>
                  {activeBundle.shippingAddress || activeBundle.clientCity}
                </p>
              </div>
              <div className="studio-drawer-list">
                <span className="metric-cell-label">
                  Daftar Barang dalam Paket ({activeBundle.orders.length})
                </span>
                {activeBundle.orders.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className="studio-drawer-list-item"
                    onClick={() => onSelectOrder(o.id)}
                  >
                    <div>
                      <span className="mono" style={{ color: 'var(--brand-teal)', fontWeight: 700 }}>
                        {o.orderCode}
                      </span>
                      <strong>{o.itemTitle}</strong>
                      <span>
                        Qty {o.quantity} · {o.estWeightKg} kg · {o.status}
                      </span>
                    </div>
                    <span className="mono" style={{ fontWeight: 700 }}>
                      {formatIDR(o.totalIdr)}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}

          {activeItem && (
            <>
              <div className="studio-drawer-kpi-pair">
                <div className="studio-drawer-card">
                  <span className="metric-cell-label">Perlu Dibeli</span>
                  <strong className="mono" style={{ fontSize: '1.1rem' }}>
                    {activeItem.unboughtQty} pcs
                  </strong>
                </div>
                <div className="studio-drawer-card">
                  <span className="metric-cell-label">Est. Total Toko</span>
                  <strong className="mono" style={{ fontSize: '1.1rem' }}>
                    {activeItem.totalForeignSpend.toLocaleString('id-ID')} {activeItem.currencyCode}
                  </strong>
                </div>
              </div>

              {activeItem.lockedOrders.length > 0 && (
                <div className="pending-proposal-banner" role="status">
                  <span className="pending-proposal-title">
                    <Lock size={14} />
                    {activeItem.lockedOrders.length} order terkunci update toko (otomatis dilewati
                    saat Upload Struk Massal).
                  </span>
                </div>
              )}

              <div className="studio-drawer-list">
                <span className="metric-cell-label">
                  Daftar Penitip ({activeItem.orders.length})
                </span>
                {activeItem.orders.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className="studio-drawer-list-item"
                    onClick={() => onSelectOrder(o.id)}
                  >
                    <div>
                      <strong>
                        {o.clientName}{' '}
                        <span className="mono" style={{ color: 'var(--brand-teal)' }}>
                          ({o.orderCode})
                        </span>
                      </strong>
                      <span>
                        Qty {o.quantity} · {o.clientCity} ·{' '}
                        {hasPendingStoreProposal(o) ? 'Terkunci Update Toko' : o.status}
                      </span>
                    </div>
                    <span className="mono" style={{ fontWeight: 700 }}>
                      {formatIDR(o.totalIdr)}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="studio-drawer-footer">
          {activeOrder && (
            <>
              <span className="studio-drawer-foot-hint">Gunakan ← / → untuk order lain</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
                Tutup
              </button>
            </>
          )}

          {activeBundle && (
            <>
              <strong className="mono">{formatIDR(activeBundle.totalIdr)}</strong>
              {activeBundle.readyToShipOrders.length > 0 ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onOpenShip(activeBundle.readyToShipOrders)}
                >
                  <Truck size={15} />
                  Kirim {activeBundle.readyToShipOrders.length} Item via 1 Resi
                </button>
              ) : (
                <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
                  Tutup
                </button>
              )}
            </>
          )}

          {activeItem && (
            <>
              <span className="studio-drawer-foot-hint">1 struk untuk semua penitip</span>
              {activeItem.unboughtOrders.length + activeItem.lockedOrders.length > 0 ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    onOpenBulkReceipt(
                      [...activeItem.unboughtOrders, ...activeItem.lockedOrders].map((o) => o.id),
                      activeItem.itemTitle,
                    )
                  }
                >
                  <Camera size={15} />
                  Upload 1 Struk ({activeItem.unboughtOrders.length} siap)
                </button>
              ) : (
                <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
                  Tutup
                </button>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
