import type { FulfillmentMode } from './pricing.js';

export type OrderStatus =
  | 'PENDING_CONFIRMATION'
  | 'AWAITING_PAYMENT'
  | 'PURCHASING'
  | 'IN_TRANSIT'
  | 'SHIPPED_LOCAL'
  | 'DISPUTED'
  | 'COMPLETED'
  | 'CANCELLED';

export type EscrowStatus = 'UNPAID' | 'DP_HELD' | 'HELD' | 'RELEASED' | 'REFUNDED';
export type PaymentPlan = 'full' | 'dp_50';
export type ActorRole = 'client' | 'jastiper';
export type QuotaDelta = 'reserve' | 'release' | 'none';

export interface OrderSnapshot {
  fulfillmentMode: FulfillmentMode;
  status: OrderStatus;
  escrowStatus: EscrowStatus;
  totalIdr: number;
  paidAmountIdr: number;
  remainingAmountIdr: number;
  paymentPlan: PaymentPlan;
}

export type OrderAction =
  | { type: 'CONFIRM'; actorRole: ActorRole }
  | { type: 'PAY'; actorRole: ActorRole; paymentPlan: PaymentPlan }
  | { type: 'SETTLE_DP'; actorRole: ActorRole }
  | { type: 'UPLOAD_RECEIPT'; actorRole: ActorRole }
  | { type: 'SHIP_LOCAL'; actorRole: ActorRole }
  | { type: 'COMPLETE'; actorRole: ActorRole }
  | { type: 'OPEN_DISPUTE'; actorRole: ActorRole }
  | { type: 'RESOLVE_DISPUTE_REFUND'; actorRole: ActorRole }
  | { type: 'RESOLVE_DISPUTE_RELEASE'; actorRole: ActorRole }
  | { type: 'CANCEL'; actorRole: ActorRole };

export interface TransitionResult {
  nextStatus: OrderStatus;
  nextEscrowStatus: EscrowStatus;
  nextPaymentPlan: PaymentPlan;
  paidAmountIdr: number;
  remainingAmountIdr: number;
  quotaDelta: QuotaDelta;
  creditJastiperIdr: number;
}

export function transitionOrder(order: OrderSnapshot, action: OrderAction): TransitionResult {
  const base: TransitionResult = {
    nextStatus: order.status,
    nextEscrowStatus: order.escrowStatus,
    nextPaymentPlan: order.paymentPlan,
    paidAmountIdr: order.paidAmountIdr,
    remainingAmountIdr: order.remainingAmountIdr,
    quotaDelta: 'none',
    creditJastiperIdr: 0,
  };

  switch (action.type) {
    case 'CONFIRM': {
      if (action.actorRole !== 'jastiper') {
        throw new Error('Hanya Jastiper yang dapat mengonfirmasi pesanan masuk.');
      }
      if (order.status !== 'PENDING_CONFIRMATION') {
        throw new Error('Pesanan tidak dalam status menunggu konfirmasi.');
      }
      return {
        ...base,
        nextStatus: 'AWAITING_PAYMENT',
        quotaDelta: 'reserve',
      };
    }

    case 'PAY': {
      if (action.actorRole !== 'client') {
        throw new Error('Hanya Penitip (Client) yang dapat melakukan pembayaran Rekber.');
      }
      if (order.status !== 'AWAITING_PAYMENT') {
        throw new Error('Pesanan tidak dalam status menunggu pembayaran.');
      }
      if (order.fulfillmentMode === 'ready_indo' && action.paymentPlan === 'dp_50') {
        throw new Error('Pesanan Ready Indo menggunakan pembayaran Lunas 100% di Rekber.');
      }

      if (action.paymentPlan === 'dp_50') {
        const dpAmount = Math.ceil(order.totalIdr / 2);
        return {
          ...base,
          nextStatus: 'PURCHASING',
          nextEscrowStatus: 'DP_HELD',
          nextPaymentPlan: 'dp_50',
          paidAmountIdr: dpAmount,
          remainingAmountIdr: order.totalIdr - dpAmount,
        };
      }

      return {
        ...base,
        nextStatus: 'PURCHASING',
        nextEscrowStatus: 'HELD',
        nextPaymentPlan: 'full',
        paidAmountIdr: order.totalIdr,
        remainingAmountIdr: 0,
      };
    }

    case 'SETTLE_DP': {
      if (action.actorRole !== 'client') {
        throw new Error('Hanya Penitip (Client) yang dapat melunasi sisa tagihan DP.');
      }
      if (order.escrowStatus !== 'DP_HELD' || order.remainingAmountIdr <= 0) {
        throw new Error('Pesanan ini tidak memiliki sisa tagihan DP yang perlu dilunasi.');
      }
      if (order.status !== 'PURCHASING' && order.status !== 'IN_TRANSIT') {
        throw new Error('Pelunasan hanya dapat dilakukan saat pesanan sedang diproses atau dibawa pulang.');
      }
      return {
        ...base,
        nextEscrowStatus: 'HELD',
        paidAmountIdr: order.totalIdr,
        remainingAmountIdr: 0,
      };
    }

    case 'UPLOAD_RECEIPT': {
      if (action.actorRole !== 'jastiper') {
        throw new Error('Hanya Jastiper yang dapat mengunggah struk atau foto barang.');
      }
      if (order.status !== 'PURCHASING') {
        throw new Error('Struk belanja hanya dapat diunggah saat tahap belanja / persiapan.');
      }
      if (order.fulfillmentMode === 'po_handcarry') {
        return {
          ...base,
          nextStatus: 'IN_TRANSIT',
        };
      }
      // For ready_indo, photo upload attaches proof without entering international flight step
      return {
        ...base,
        nextStatus: 'PURCHASING',
      };
    }

    case 'SHIP_LOCAL': {
      if (action.actorRole !== 'jastiper') {
        throw new Error('Hanya Jastiper yang dapat memasukkan pengiriman kurir lokal.');
      }
      if (order.remainingAmountIdr > 0 || order.escrowStatus === 'DP_HELD') {
        throw new Error(
          'Menunggu pelunasan sisa tagihan 50% dari Penitip sebelum pengiriman kurir lokal.',
        );
      }
      if (order.escrowStatus !== 'HELD') {
        throw new Error('Dana Rekber harus berstatus lunas ditahan sebelum pengiriman.');
      }

      if (order.fulfillmentMode === 'po_handcarry') {
        if (order.status !== 'IN_TRANSIT') {
          throw new Error(
            'Untuk PO Handcarry, unggah struk belanja dan tandai Dibawa Pulang (Handcarry) terlebih dahulu.',
          );
        }
      } else {
        if (order.status !== 'PURCHASING') {
          throw new Error('Pesanan Ready Indo harus dalam tahap Disiapkan / Packing sebelum dikirim.');
        }
      }

      return {
        ...base,
        nextStatus: 'SHIPPED_LOCAL',
      };
    }

    case 'COMPLETE': {
      if (action.actorRole !== 'client') {
        throw new Error('Hanya Penitip (Client) yang dapat mengonfirmasi barang diterima.');
      }
      if (order.status !== 'SHIPPED_LOCAL') {
        throw new Error('Pesanan belum dikirim via kurir lokal.');
      }
      if (order.escrowStatus !== 'HELD') {
        throw new Error('Status dana Rekber tidak valid untuk pencairan.');
      }
      return {
        ...base,
        nextStatus: 'COMPLETED',
        nextEscrowStatus: 'RELEASED',
        creditJastiperIdr: order.paidAmountIdr,
      };
    }

    case 'OPEN_DISPUTE': {
      if (action.actorRole !== 'client') {
        throw new Error('Hanya Penitip (Client) yang dapat membuka komplain / sengketa.');
      }
      if (order.status !== 'SHIPPED_LOCAL') {
        throw new Error('Komplain hanya dapat dibuka setelah pesanan dikirim via kurir lokal.');
      }
      if (order.escrowStatus !== 'HELD') {
        throw new Error('Status dana Rekber tidak valid untuk membuka sengketa.');
      }
      return {
        ...base,
        nextStatus: 'DISPUTED',
        nextEscrowStatus: 'HELD',
      };
    }

    case 'RESOLVE_DISPUTE_REFUND': {
      if (action.actorRole !== 'jastiper') {
        throw new Error('Hanya Jastiper yang dapat menyetujui refund penuh dari sengketa ini.');
      }
      if (order.status !== 'DISPUTED') {
        throw new Error('Pesanan tidak sedang dalam status sengketa.');
      }
      return {
        ...base,
        nextStatus: 'CANCELLED',
        nextEscrowStatus: 'REFUNDED',
        quotaDelta: 'release',
      };
    }

    case 'RESOLVE_DISPUTE_RELEASE': {
      if (action.actorRole !== 'client') {
        throw new Error('Hanya Penitip yang dapat menyelesaikan sengketa dan mencairkan dana.');
      }
      if (order.status !== 'DISPUTED') {
        throw new Error('Pesanan tidak sedang dalam status sengketa.');
      }
      if (order.escrowStatus !== 'HELD') {
        throw new Error('Status dana Rekber tidak valid untuk pencairan.');
      }
      return {
        ...base,
        nextStatus: 'COMPLETED',
        nextEscrowStatus: 'RELEASED',
        creditJastiperIdr: order.paidAmountIdr,
      };
    }

    case 'CANCEL': {
      if (
        order.status === 'SHIPPED_LOCAL' ||
        order.status === 'DISPUTED' ||
        order.status === 'COMPLETED' ||
        order.status === 'CANCELLED'
      ) {
        throw new Error('Pesanan yang sudah dikirim, disengketakan, atau selesai tidak dapat dibatalkan.');
      }
      if (order.status === 'IN_TRANSIT' && action.actorRole === 'client') {
        throw new Error('Pesanan yang sudah dibeli dan dibawa pulang tidak dapat dibatalkan sepihak.');
      }
      const needsRefund = order.escrowStatus === 'HELD' || order.escrowStatus === 'DP_HELD';
      const hadReservedQuota = order.status !== 'PENDING_CONFIRMATION';
      return {
        ...base,
        nextStatus: 'CANCELLED',
        nextEscrowStatus: needsRefund ? 'REFUNDED' : 'UNPAID',
        quotaDelta: hadReservedQuota ? 'release' : 'none',
      };
    }
  }
}
