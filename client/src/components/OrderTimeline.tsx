import {
  CheckCircle2,
  Clock,
  CreditCard,
  PackageCheck,
  Plane,
  ShoppingBag,
  Truck,
  AlertCircle,
} from 'lucide-react';
import type { EscrowStatus, FulfillmentMode, OrderStatus } from '../types';
import { formatIDR } from '../utils/format';

interface OrderTimelineProps {
  fulfillmentMode: FulfillmentMode;
  status: OrderStatus;
  escrowStatus: EscrowStatus;
  remainingAmountIdr: number;
}

const PO_STEPS: { key: OrderStatus; label: string; icon: typeof Clock }[] = [
  { key: 'PENDING_CONFIRMATION', label: 'Menunggu Konfirmasi', icon: Clock },
  { key: 'AWAITING_PAYMENT', label: 'Bayar Rekber', icon: CreditCard },
  { key: 'PURCHASING', label: 'Sedang Dibelanjakan', icon: ShoppingBag },
  { key: 'IN_TRANSIT', label: 'Dibawa Pulang (Handcarry)', icon: Plane },
  { key: 'SHIPPED_LOCAL', label: 'Dikirim Kurir Lokal', icon: Truck },
  { key: 'COMPLETED', label: 'Selesai & Dana Cair', icon: PackageCheck },
];

const READY_STEPS: { key: OrderStatus; label: string; icon: typeof Clock }[] = [
  { key: 'PENDING_CONFIRMATION', label: 'Menunggu Konfirmasi', icon: Clock },
  { key: 'AWAITING_PAYMENT', label: 'Bayar Rekber', icon: CreditCard },
  { key: 'PURCHASING', label: 'Disiapkan / Packing', icon: ShoppingBag },
  { key: 'SHIPPED_LOCAL', label: 'Dikirim Kurir Lokal', icon: Truck },
  { key: 'COMPLETED', label: 'Selesai & Dana Cair', icon: PackageCheck },
];

export function OrderTimeline({
  fulfillmentMode,
  status,
  escrowStatus,
  remainingAmountIdr,
}: OrderTimelineProps) {
  if (status === 'DISPUTED') {
    return (
      <div className="customs-box warn" style={{ marginTop: 0 }}>
        <div className="customs-box-title">
          <AlertCircle size={17} />
          Komplain Dibuka · Dana Rekber Dibekukan Sementara
        </div>
      </div>
    );
  }

  if (status === 'CANCELLED') {
    return (
      <div className="customs-box warn" style={{ marginTop: 0 }}>
        <div className="customs-box-title">
          <AlertCircle size={17} />
          Pesanan Dibatalkan
          {escrowStatus === 'REFUNDED' ? ' · Dana Rekber Dikembalikan' : ''}
        </div>
      </div>
    );
  }

  const steps = fulfillmentMode === 'po_handcarry' ? PO_STEPS : READY_STEPS;
  const activeIdx = steps.findIndex((s) => s.key === status);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="order-timeline" role="list" aria-label="Status perjalanan pesanan">
        {steps.map((step, index) => {
          const Icon = step.icon;
          const isDone = status === 'COMPLETED' || index < activeIdx;
          const isCurrent = index === activeIdx && status !== 'COMPLETED';
          return (
            <div
              key={step.key}
              role="listitem"
              className={`timeline-step ${isDone ? 'done' : ''} ${isCurrent ? 'current' : ''}`}
            >
              <div className="timeline-step-head">
                {isDone ? <CheckCircle2 size={15} /> : <Icon size={15} />}
                <span>{index + 1}</span>
              </div>
              <span>{step.label}</span>
            </div>
          );
        })}
      </div>

      {escrowStatus === 'DP_HELD' && remainingAmountIdr > 0 && (
        <div
          className="badge badge-amber"
          style={{ alignSelf: 'flex-start', padding: '6px 12px', fontSize: '0.84rem' }}
        >
          <AlertCircle size={15} />
          DP 50% Ditahan di Rekber · Perlu Pelunasan {formatIDR(remainingAmountIdr)} sebelum kirim
          kurir lokal
        </div>
      )}
    </div>
  );
}
