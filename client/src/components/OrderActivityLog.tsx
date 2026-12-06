import { useState } from 'react';
import { ChevronDown, ChevronRight, History } from 'lucide-react';
import type { Order, OrderEvent, OrderProposal } from '../types';

interface OrderActivityLogProps {
  order: Order;
}

const EVENT_TITLE_MAP: Record<string, string> = {
  ORDER_CREATED: 'Pesanan Dibuat',
  CONFIRMED: 'Slot Dikonfirmasi Jastiper',
  PAID_ESCROW: 'Pembayaran Diterima (Rekber)',
  DP_SETTLED: 'Pelunasan 50% Diterima',
  PROPOSAL_CREATED: 'Update Kondisi Toko Dikirim',
  PROPOSAL_ACCEPTED: 'Update Kondisi Toko Disetujui',
  PROPOSAL_DECLINED: 'Update Kondisi Toko Ditolak',
  PROPOSAL_WITHDRAWN: 'Update Kondisi Toko Dibatalkan',
  OUT_OF_STOCK_REFUND: 'Stok Habis — Dana Dikembalikan (Refund)',
  RECEIPT_UPLOADED: 'Struk / Foto Barang Diunggah',
  SHIPPED_LOCAL: 'Dikirim via Kurir Lokal',
  DISPUTE_OPENED: 'Komplain / Kendala Diajukan',
  DISPUTE_RESPONSE: 'Jastiper Merespons Komplain',
  DISPUTE_REFUNDED: 'Komplain Disetujui — Refund Penuh',
  DISPUTE_RESOLVED: 'Komplain Diselesaikan',
  REVIEW_SUBMITTED: 'Ulasan Penitip Dikirim',
  COMPLETED: 'Pesanan Selesai & Dana Cair',
  CANCELLED: 'Pesanan Dibatalkan',
};

const ACTOR_LABEL_MAP: Record<string, { label: string; className: string }> = {
  jastiper: { label: 'Jastiper', className: 'actor-jastiper' },
  client: { label: 'Penitip', className: 'actor-client' },
  system: { label: 'Sistem', className: 'actor-system' },
};

function formatDateTimeID(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function isSafeImageUrl(url: string): boolean {
  return (
    url.startsWith('data:image/') ||
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    url.startsWith('/')
  );
}

function resolveEventPhoto(
  event: OrderEvent,
  proposalIndexByEventId: Map<number, number>,
  sortedProposals: OrderProposal[],
  order: Order,
): { url: string; alt: string } | null {
  if (event.eventType === 'RECEIPT_UPLOADED' && order.receiptImageUrl && isSafeImageUrl(order.receiptImageUrl)) {
    return { url: order.receiptImageUrl, alt: 'Foto struk belanja atau packing' };
  }
  if (
    event.eventType === 'DISPUTE_OPENED' &&
    order.dispute?.evidenceImageUrl &&
    isSafeImageUrl(order.dispute.evidenceImageUrl)
  ) {
    return { url: order.dispute.evidenceImageUrl, alt: 'Foto bukti komplain' };
  }
  if (event.eventType === 'PROPOSAL_CREATED' && sortedProposals.length > 0) {
    const idx = proposalIndexByEventId.get(event.id);
    if (idx !== undefined) {
      const matched = sortedProposals[idx];
      if (matched?.photoUrl && isSafeImageUrl(matched.photoUrl)) {
        return { url: matched.photoUrl, alt: 'Bukti update kondisi toko' };
      }
    }
  }
  return null;
}

export function OrderActivityLog({ order }: OrderActivityLogProps) {
  const [open, setOpen] = useState(false);
  const [expandedPhotoEventId, setExpandedPhotoEventId] = useState<number | null>(null);
  const events = order.events ?? [];

  if (events.length === 0) return null;

  const sortedProposals = order.proposals
    ? [...order.proposals].sort((a, b) => a.id - b.id)
    : [];

  const proposalIndexByEventId = new Map<number, number>();
  let proposalCounter = 0;
  for (const ev of events) {
    if (ev.eventType === 'PROPOSAL_CREATED') {
      proposalIndexByEventId.set(ev.id, proposalCounter);
      proposalCounter += 1;
    }
  }

  const newestFirst = [...events].reverse();
  const listId = `order-activity-log-${order.id}`;

  return (
    <div className="activity-log-wrapper">
      <button
        type="button"
        className="activity-log-toggle"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="activity-log-toggle-left">
          <History size={15} aria-hidden="true" />
          <span>
            {open
              ? `Sembunyikan Riwayat Aktivitas (${events.length})`
              : `Lihat Riwayat Aktivitas (${events.length})`}
          </span>
        </span>
        {open ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
      </button>

      {open && (
        <ol id={listId} className="activity-timeline">
          {newestFirst.map((ev) => {
            const actor = ACTOR_LABEL_MAP[ev.actorRole] ?? {
              label: ev.actorRole,
              className: 'actor-system',
            };
            const title = EVENT_TITLE_MAP[ev.eventType] ?? ev.eventType.replace(/_/g, ' ');
            const photo = resolveEventPhoto(ev, proposalIndexByEventId, sortedProposals, order);
            const isDataUri = photo?.url.startsWith('data:image/') ?? false;
            const isPhotoExpanded = expandedPhotoEventId === ev.id;

            return (
              <li key={ev.id} className="activity-item">
                <span className="activity-dot" aria-hidden="true" />
                <div className="activity-content">
                  <div className="activity-head">
                    <span className={`activity-actor-badge ${actor.className}`}>
                      {actor.label}
                    </span>
                    <strong className="activity-title">{title}</strong>
                    <span className="activity-time mono">{formatDateTimeID(ev.createdAt)}</span>
                  </div>
                  {ev.note && <p className="activity-note">{ev.note}</p>}
                  {photo &&
                    (isDataUri ? (
                      <button
                        type="button"
                        className="activity-thumb-btn"
                        onClick={() =>
                          setExpandedPhotoEventId((prev) => (prev === ev.id ? null : ev.id))
                        }
                        title={isPhotoExpanded ? 'Perkecil foto' : 'Perbesar foto'}
                      >
                        <img
                          src={photo.url}
                          alt={photo.alt}
                          className={isPhotoExpanded ? 'activity-thumb is-expanded' : 'activity-thumb'}
                        />
                      </button>
                    ) : (
                      <a
                        href={photo.url}
                        target="_blank"
                        rel="noreferrer"
                        className="activity-thumb-link"
                      >
                        <img src={photo.url} alt={photo.alt} className="activity-thumb" />
                      </a>
                    ))}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
