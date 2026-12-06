import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { JastiperStudioPage } from '../pages/JastiperStudioPage';
import {
  groupOrdersByJastipAndPenitip,
  isOrderReadyToShip,
  classifyOrderFilter,
} from '../utils/orderGrouping';
import { api } from '../api/client';
import type { Order, Trip, User } from '../types';

vi.mock('../api/client', () => ({
  api: {
    shipOrder: vi.fn(),
  },
}));

const jastiperUser: User = {
  id: 2,
  name: 'Raka Pratama',
  email: 'raka@jastipgo.id',
  role: 'jastiper',
  city: 'Jakarta Selatan',
  phone: '081234567890',
  bio: 'Jastiper rutin Jepang & Korea',
  walletBalanceIdr: 0,
  rating: 4.9,
  completedTrips: 12,
  verified: true,
};

const makeTrip = (overrides: Partial<Trip> = {}): Trip =>
  ({
    id: 10,
    jastiperId: 2,
    jastiperName: 'Raka Pratama',
    jastiperCity: 'Jakarta Selatan',
    jastiperRating: 4.9,
    jastiperCompletedTrips: 12,
    jastiperVerified: true,
    title: 'PO Tokyo Matcha & Skincare',
    fulfillmentMode: 'po_handcarry',
    originCity: 'Jakarta',
    destinationCountry: 'Jepang',
    destinationCity: 'Tokyo',
    airportCode: 'NRT',
    departureDate: '2026-12-01',
    returnDate: '2026-12-10',
    closePoDate: '2026-12-07',
    estShipDate: '2026-12-12',
    baggageTotalKg: 20,
    baggageUsedKg: 5,
    baggageRemainingKg: 15,
    currencyCode: 'JPY',
    exchangeRateIdr: 105,
    feeType: 'percent',
    feeValue: 10,
    notes: '',
    status: 'open',
    catalogItems: [],
    ...overrides,
  }) as Trip;

const makeOrder = (overrides: Partial<Order> = {}): Order =>
  ({
    id: 1,
    orderCode: 'JGP-001',
    fulfillmentMode: 'po_handcarry',
    clientId: 101,
    clientName: 'Sinta Wijaya',
    clientCity: 'Bandung',
    jastiperId: 2,
    jastiperName: 'Raka Pratama',
    jastiperVerified: true,
    tripId: 10,
    itemTitle: 'Matcha Powder',
    itemNotes: '',
    quantity: 1,
    estWeightKg: 0.5,
    foreignPrice: 2000,
    exchangeRateIdr: 105,
    itemSubtotalIdr: 210000,
    jastipFeeIdr: 21000,
    totalIdr: 241000,
    paidAmountIdr: 241000,
    remainingAmountIdr: 0,
    status: 'IN_TRANSIT',
    escrowStatus: 'HELD',
    domesticCourier: '',
    trackingNumber: '',
    createdAt: '2026-12-05T10:00:00Z',
    ...overrides,
  }) as Order;

describe('orderGrouping utility', () => {
  it('groups orders by tripId and unlinked tripId=null under Pesanan Custom, sub-grouped by Penitip', () => {
    const trips: Trip[] = [
      makeTrip({ id: 10, title: 'PO Tokyo Matcha' }),
      makeTrip({ id: 20, title: 'PO Seoul Completed', destinationCity: 'Seoul', airportCode: 'ICN' }),
    ];

    const orders: Order[] = [
      makeOrder({ id: 1, tripId: 20, clientId: 102, clientName: 'Budi Santoso', status: 'COMPLETED', escrowStatus: 'RELEASED', totalIdr: 100000 }),
      makeOrder({ id: 2, tripId: 10, clientId: 101, clientName: 'Sinta Wijaya', status: 'IN_TRANSIT', remainingAmountIdr: 0, escrowStatus: 'HELD', estWeightKg: 1.0, totalIdr: 200000 }),
      makeOrder({ id: 3, tripId: 10, clientId: 101, clientName: 'Sinta Wijaya', status: 'IN_TRANSIT', remainingAmountIdr: 0, escrowStatus: 'HELD', estWeightKg: 0.5, totalIdr: 150000 }),
      makeOrder({ id: 4, tripId: null, fulfillmentMode: 'ready_indo', clientId: 103, clientName: 'Citra Lestari', status: 'PENDING_CONFIRMATION', totalIdr: 300000 }),
    ];

    const groups = groupOrdersByJastipAndPenitip(orders, trips, 'all');

    // Active groups sorted before completed-only groups
    expect(groups).toHaveLength(3);
    expect(groups[2].tripId).toBe(20);
    expect(groups[2].defaultExpanded).toBe(false);
    expect(groups[2].hasActiveOrders).toBe(false);

    const tokyoGroup = groups.find((g) => g.tripId === 10)!;
    expect(tokyoGroup.title).toBe('PO Tokyo Matcha');
    expect(tokyoGroup.defaultExpanded).toBe(true);
    expect(tokyoGroup.orderCount).toBe(2);
    expect(tokyoGroup.totalIdr).toBe(350000);
    expect(tokyoGroup.penitipGroups).toHaveLength(1);
    expect(tokyoGroup.penitipGroups[0].clientName).toBe('Sinta Wijaya');
    expect(tokyoGroup.penitipGroups[0].totalWeightKg).toBeCloseTo(1.5);
    expect(tokyoGroup.penitipGroups[0].readyToShipOrders).toHaveLength(2);

    const customGroup = groups.find((g) => g.tripId === null)!;
    expect(customGroup.title).toBe('Pesanan Custom (Papan Titip Barang)');
    expect(customGroup.defaultExpanded).toBe(true);
    expect(customGroup.penitipGroups[0].clientName).toBe('Citra Lestari');
  });

  it('classifies and filters orders by all | action | waiting | done', () => {
    const readyOrder = makeOrder({ id: 1, status: 'IN_TRANSIT', remainingAmountIdr: 0, escrowStatus: 'HELD' });
    const readyIndoOrder = makeOrder({ id: 5, fulfillmentMode: 'ready_indo', status: 'PURCHASING', remainingAmountIdr: 0, escrowStatus: 'HELD' });
    const awaitingPelunasan = makeOrder({ id: 2, status: 'IN_TRANSIT', remainingAmountIdr: 100000, escrowStatus: 'HELD' });
    const pendingConfirm = makeOrder({ id: 3, status: 'PENDING_CONFIRMATION' });
    const doneOrder = makeOrder({ id: 4, status: 'COMPLETED', escrowStatus: 'RELEASED' });

    expect(isOrderReadyToShip(readyOrder)).toBe(true);
    expect(isOrderReadyToShip(readyIndoOrder)).toBe(true);
    expect(isOrderReadyToShip(awaitingPelunasan)).toBe(false);

    expect(classifyOrderFilter(readyOrder)).toBe('action');
    expect(classifyOrderFilter(pendingConfirm)).toBe('action');
    expect(classifyOrderFilter(awaitingPelunasan)).toBe('waiting');
    expect(classifyOrderFilter(doneOrder)).toBe('done');

    const trips = [makeTrip({ id: 10 })];
    const allOrders = [readyOrder, awaitingPelunasan, pendingConfirm, doneOrder];

    expect(groupOrdersByJastipAndPenitip(allOrders, trips, 'action')[0].orderCount).toBe(2);
    expect(groupOrdersByJastipAndPenitip(allOrders, trips, 'waiting')[0].orderCount).toBe(1);
    expect(groupOrdersByJastipAndPenitip(allOrders, trips, 'done')[0].orderCount).toBe(1);
  });
});

describe('JastiperStudioPage grouped Pesanan Masuk', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nested Jastip -> Penitip headers, status filter pills, and batch shipping CTA', async () => {
    vi.mocked(api.shipOrder).mockResolvedValue({
      order: makeOrder({ status: 'SHIPPED_LOCAL' }),
    });

    const trips = [makeTrip({ id: 10, title: 'PO Tokyo Matcha & Skincare' })];
    const orders = [
      makeOrder({
        id: 1,
        orderCode: 'JGP-101',
        tripId: 10,
        clientId: 101,
        clientName: 'Sinta Wijaya',
        itemTitle: 'Matcha Uji Ceremonial',
        status: 'IN_TRANSIT',
        remainingAmountIdr: 0,
        escrowStatus: 'HELD',
      }),
      makeOrder({
        id: 2,
        orderCode: 'JGP-102',
        tripId: 10,
        clientId: 101,
        clientName: 'Sinta Wijaya',
        itemTitle: 'Hada Labo Lotion',
        status: 'IN_TRANSIT',
        remainingAmountIdr: 0,
        escrowStatus: 'HELD',
      }),
      makeOrder({
        id: 3,
        orderCode: 'JGP-103',
        tripId: null,
        clientId: 102,
        clientName: 'Budi Santoso',
        itemTitle: 'Custom Snack Request',
        status: 'COMPLETED',
        escrowStatus: 'RELEASED',
      }),
    ];

    const onRefresh = vi.fn();
    const onNotify = vi.fn();

    render(
      <JastiperStudioPage
        user={jastiperUser}
        escrowHeldIdr={0}
        orders={orders}
        myTrips={trips}
        onRefresh={onRefresh}
        onRequireAuth={vi.fn()}
        onNotify={onNotify}
      />,
    );

    // Outer Jastip header & Custom header rendered
    expect(screen.getByText('PO Tokyo Matcha & Skincare')).toBeTruthy();
    expect(screen.getByText('Pesanan Custom (Papan Titip Barang)')).toBeTruthy();

    // Active group expanded by default -> Penitip Sinta Wijaya and items visible
    expect(screen.getByText('Sinta Wijaya')).toBeTruthy();
    expect(screen.getByText('Matcha Uji Ceremonial')).toBeTruthy();
    expect(screen.getByText('Hada Labo Lotion')).toBeTruthy();

    // Completed-only group collapsed by default -> item hidden until toggled
    expect(screen.queryByText('Custom Snack Request')).toBeNull();

    // Filter pills work
    fireEvent.click(screen.getByRole('button', { name: /Selesai \/ Batal/i }));
    expect(screen.queryByText('PO Tokyo Matcha & Skincare')).toBeNull();
    expect(screen.getByText('Pesanan Custom (Papan Titip Barang)')).toBeTruthy();

    // Switch back to Semua
    fireEvent.click(screen.getByRole('button', { name: /Semua/i }));

    // Batch ship CTA visible for Sinta Wijaya (2 ready-to-ship orders)
    const batchBtn = screen.getByRole('button', { name: /Kirim Semua via 1 Resi \(2\)/i });
    fireEvent.click(batchBtn);

    // Modal opens listing both orders
    expect(screen.getByText(/Input Resi Kurir Lokal/i)).toBeTruthy();
    const resiInput = screen.getByPlaceholderText(/JP1234567890/i);
    fireEvent.change(resiInput, { target: { value: 'JNE-BATCH-999' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan Resi & Kirim/i }));

    await waitFor(() => {
      expect(api.shipOrder).toHaveBeenCalledTimes(2);
    });
    expect(api.shipOrder).toHaveBeenCalledWith(1, {
      domesticCourier: expect.any(String),
      trackingNumber: 'JNE-BATCH-999',
    });
    expect(api.shipOrder).toHaveBeenCalledWith(2, {
      domesticCourier: expect.any(String),
      trackingNumber: 'JNE-BATCH-999',
    });
    expect(onRefresh).toHaveBeenCalled();
  });
});
