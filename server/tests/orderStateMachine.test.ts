import { describe, it, expect } from 'vitest';
import { transitionOrder, type OrderSnapshot } from '../src/domain/orderStateMachine.js';

function makeOrder(overrides: Partial<OrderSnapshot> = {}): OrderSnapshot {
  return {
    fulfillmentMode: 'po_handcarry',
    status: 'PENDING_CONFIRMATION',
    escrowStatus: 'UNPAID',
    totalIdr: 1000000,
    paidAmountIdr: 0,
    remainingAmountIdr: 1000000,
    paymentPlan: 'full',
    ...overrides,
  };
}

describe('orderStateMachine', () => {
  it('allows Jastiper to confirm pending order and reserves baggage quota', () => {
    const res = transitionOrder(makeOrder(), { type: 'CONFIRM', actorRole: 'jastiper' });
    expect(res.nextStatus).toBe('AWAITING_PAYMENT');
    expect(res.quotaDelta).toBe('reserve');
  });

  it('rejects Client trying to confirm their own order', () => {
    expect(() =>
      transitionOrder(makeOrder(), { type: 'CONFIRM', actorRole: 'client' }),
    ).toThrow(/jastiper/i);
  });

  it('supports DP 50% on PO Handcarry and blocks local shipping until Pelunasan settles remaining 50%', () => {
    const awaiting = makeOrder({ status: 'AWAITING_PAYMENT' });
    const paidDp = transitionOrder(awaiting, {
      type: 'PAY',
      actorRole: 'client',
      paymentPlan: 'dp_50',
    });

    expect(paidDp.nextStatus).toBe('PURCHASING');
    expect(paidDp.nextEscrowStatus).toBe('DP_HELD');
    expect(paidDp.paidAmountIdr).toBe(500000);
    expect(paidDp.remainingAmountIdr).toBe(500000);

    // Upload receipt advances po_handcarry to IN_TRANSIT
    const inTransit = transitionOrder(
      makeOrder({
        status: 'PURCHASING',
        escrowStatus: 'DP_HELD',
        paymentPlan: 'dp_50',
        paidAmountIdr: 500000,
        remainingAmountIdr: 500000,
      }),
      { type: 'UPLOAD_RECEIPT', actorRole: 'jastiper' },
    );
    expect(inTransit.nextStatus).toBe('IN_TRANSIT');

    // Shipping while remainingAmountIdr > 0 MUST throw
    const dpInTransit = makeOrder({
      status: 'IN_TRANSIT',
      escrowStatus: 'DP_HELD',
      paymentPlan: 'dp_50',
      paidAmountIdr: 500000,
      remainingAmountIdr: 500000,
    });
    expect(() =>
      transitionOrder(dpInTransit, { type: 'SHIP_LOCAL', actorRole: 'jastiper' }),
    ).toThrow(/pelunasan/i);

    // Client settles remaining 50%
    const settled = transitionOrder(dpInTransit, { type: 'SETTLE_DP', actorRole: 'client' });
    expect(settled.nextEscrowStatus).toBe('HELD');
    expect(settled.paidAmountIdr).toBe(1000000);
    expect(settled.remainingAmountIdr).toBe(0);

    // Now Jastiper can ship locally
    const shipped = transitionOrder(
      makeOrder({
        status: 'IN_TRANSIT',
        escrowStatus: 'HELD',
        paymentPlan: 'dp_50',
        paidAmountIdr: 1000000,
        remainingAmountIdr: 0,
      }),
      { type: 'SHIP_LOCAL', actorRole: 'jastiper' },
    );
    expect(shipped.nextStatus).toBe('SHIPPED_LOCAL');
  });

  it('rejects skipping IN_TRANSIT on PO Handcarry', () => {
    const purchasing = makeOrder({
      fulfillmentMode: 'po_handcarry',
      status: 'PURCHASING',
      escrowStatus: 'HELD',
      paidAmountIdr: 1000000,
      remainingAmountIdr: 0,
    });
    expect(() =>
      transitionOrder(purchasing, { type: 'SHIP_LOCAL', actorRole: 'jastiper' }),
    ).toThrow(/struk|handcarry/i);
  });

  it('allows Ready Indo to dispatch directly from PURCHASING to SHIPPED_LOCAL without flight step and rejects DP 50%', () => {
    const readyAwaiting = makeOrder({
      fulfillmentMode: 'ready_indo',
      status: 'AWAITING_PAYMENT',
    });

    expect(() =>
      transitionOrder(readyAwaiting, {
        type: 'PAY',
        actorRole: 'client',
        paymentPlan: 'dp_50',
      }),
    ).toThrow(/lunas/i);

    const paid = transitionOrder(readyAwaiting, {
      type: 'PAY',
      actorRole: 'client',
      paymentPlan: 'full',
    });
    expect(paid.nextStatus).toBe('PURCHASING');
    expect(paid.nextEscrowStatus).toBe('HELD');

    // Optional photo upload keeps ready_indo in PURCHASING (never enters IN_TRANSIT)
    const photoUploaded = transitionOrder(
      makeOrder({
        fulfillmentMode: 'ready_indo',
        status: 'PURCHASING',
        escrowStatus: 'HELD',
        paidAmountIdr: 1000000,
        remainingAmountIdr: 0,
      }),
      { type: 'UPLOAD_RECEIPT', actorRole: 'jastiper' },
    );
    expect(photoUploaded.nextStatus).toBe('PURCHASING');

    // Direct local courier dispatch works from PURCHASING!
    const shipped = transitionOrder(
      makeOrder({
        fulfillmentMode: 'ready_indo',
        status: 'PURCHASING',
        escrowStatus: 'HELD',
        paidAmountIdr: 1000000,
        remainingAmountIdr: 0,
      }),
      { type: 'SHIP_LOCAL', actorRole: 'jastiper' },
    );
    expect(shipped.nextStatus).toBe('SHIPPED_LOCAL');
  });

  it('releases escrow to Jastiper when Client completes delivered order and refunds if cancelled while DP_HELD', () => {
    const completed = transitionOrder(
      makeOrder({
        status: 'SHIPPED_LOCAL',
        escrowStatus: 'HELD',
        paidAmountIdr: 1000000,
        remainingAmountIdr: 0,
      }),
      { type: 'COMPLETE', actorRole: 'client' },
    );
    expect(completed.nextStatus).toBe('COMPLETED');
    expect(completed.nextEscrowStatus).toBe('RELEASED');

    const refunded = transitionOrder(
      makeOrder({
        status: 'PURCHASING',
        escrowStatus: 'DP_HELD',
        paidAmountIdr: 500000,
        remainingAmountIdr: 500000,
      }),
      { type: 'CANCEL', actorRole: 'jastiper' },
    );
    expect(refunded.nextStatus).toBe('CANCELLED');
    expect(refunded.nextEscrowStatus).toBe('REFUNDED');
    expect(refunded.quotaDelta).toBe('release');
  });

  it('freezes escrow in DISPUTED when Client opens dispute on SHIPPED_LOCAL, and supports refund or release resolution', () => {
    // Reject opening dispute before SHIPPED_LOCAL
    expect(() =>
      transitionOrder(
        makeOrder({
          status: 'PURCHASING',
          escrowStatus: 'HELD',
          paidAmountIdr: 1000000,
          remainingAmountIdr: 0,
        }),
        { type: 'OPEN_DISPUTE', actorRole: 'client' },
      ),
    ).toThrow(/dikirim/i);

    const disputed = transitionOrder(
      makeOrder({
        status: 'SHIPPED_LOCAL',
        escrowStatus: 'HELD',
        paidAmountIdr: 1000000,
        remainingAmountIdr: 0,
      }),
      { type: 'OPEN_DISPUTE', actorRole: 'client' },
    );
    expect(disputed.nextStatus).toBe('DISPUTED');
    expect(disputed.nextEscrowStatus).toBe('HELD');

    const refunded = transitionOrder(
      makeOrder({
        status: 'DISPUTED',
        escrowStatus: 'HELD',
        paidAmountIdr: 1000000,
        remainingAmountIdr: 0,
      }),
      { type: 'RESOLVE_DISPUTE_REFUND', actorRole: 'jastiper' },
    );
    expect(refunded.nextStatus).toBe('CANCELLED');
    expect(refunded.nextEscrowStatus).toBe('REFUNDED');
    expect(refunded.quotaDelta).toBe('release');

    const released = transitionOrder(
      makeOrder({
        status: 'DISPUTED',
        escrowStatus: 'HELD',
        paidAmountIdr: 1000000,
        remainingAmountIdr: 0,
      }),
      { type: 'RESOLVE_DISPUTE_RELEASE', actorRole: 'client' },
    );
    expect(released.nextStatus).toBe('COMPLETED');
    expect(released.nextEscrowStatus).toBe('RELEASED');
    expect(released.creditJastiperIdr).toBe(1000000);
  });
});
