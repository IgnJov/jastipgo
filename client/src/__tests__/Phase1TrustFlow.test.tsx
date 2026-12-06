import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OrdersPage } from '../pages/OrdersPage';
import { JastiperStudioPage } from '../pages/JastiperStudioPage';
import type { Order, User } from '../types';

const clientUser: User = {
  id: 1,
  name: 'Siti Rahma',
  email: 'siti@jastipgo.id',
  role: 'client',
  city: 'Jakarta Selatan',
  phone: '08111',
  bio: '',
  verified: true,
  rating: 5,
  completedTrips: 3,
  walletBalanceIdr: 0,
};

const jastiperUser: User = {
  id: 2,
  name: 'Budi Santoso',
  email: 'budi@jastipgo.id',
  role: 'jastiper',
  city: 'Jakarta Selatan',
  phone: '08222',
  bio: '',
  verified: true,
  rating: 4.9,
  completedTrips: 12,
  walletBalanceIdr: 2000000,
};

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 50,
    orderCode: 'JG-202612-0050',
    fulfillmentMode: 'po_handcarry',
    clientId: 1,
    clientName: 'Siti Rahma',
    clientCity: 'Jakarta Selatan',
    jastiperId: 2,
    jastiperName: 'Budi Santoso',
    jastiperVerified: true,
    tripId: 10,
    destinationCountry: 'Jepang',
    destinationCity: 'Tokyo',
    airportCode: 'NRT',
    itemTitle: 'Uji Matcha Tin',
    itemNotes: '',
    quantity: 1,
    estWeightKg: 0.5,
    currencyCode: 'JPY',
    foreignPrice: 2000,
    exchangeRateIdr: 110,
    itemSubtotalIdr: 220000,
    jastipFeeIdr: 50000,
    escrowFeeIdr: 5500,
    domesticShippingIdr: 22000,
    totalIdr: 297500,
    paymentPlan: 'full',
    paidAmountIdr: 297500,
    remainingAmountIdr: 0,
    dp50AmountIdr: 148750,
    status: 'PURCHASING',
    escrowStatus: 'HELD',
    paymentMethod: 'QRIS',
    receiptImageUrl: '',
    actualForeignPrice: null,
    domesticCourier: '',
    trackingNumber: '',
    shippingAddress: 'Jakarta',
    createdAt: '2026-12-06T00:00:00Z',
    updatedAt: '2026-12-06T00:00:00Z',
    events: [],
    proposals: [],
    dispute: null,
    review: null,
    ...overrides,
  };
}

describe('Phase 1 Trust, Dispute & Store-Reality UI', () => {
  it('renders pending store proposal actions and dispute/review buttons on OrdersPage', () => {
    const orders: Order[] = [
      makeOrder({
        id: 1,
        orderCode: 'JG-PROP-1',
        status: 'PURCHASING',
        proposals: [
          {
            id: 9,
            orderId: 1,
            proposalType: 'PRICE_CHANGE',
            proposedTitle: '',
            proposedForeignPrice: 2800,
            reason: 'Harga naik di toko Ginza',
            photoUrl: '',
            status: 'pending',
            createdAt: '2026-12-06T00:00:00Z',
            resolvedAt: null,
          },
        ],
      }),
      makeOrder({
        id: 2,
        orderCode: 'JG-SHIP-2',
        status: 'SHIPPED_LOCAL',
        domesticCourier: 'JNE Regular',
        trackingNumber: 'JNE-123',
      }),
      makeOrder({
        id: 3,
        orderCode: 'JG-DONE-3',
        status: 'COMPLETED',
        escrowStatus: 'RELEASED',
      }),
    ];

    render(
      <OrdersPage
        user={clientUser}
        orders={orders}
        onRefresh={vi.fn()}
        onRequireAuth={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    expect(screen.getByText(/Harga naik di toko Ginza/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Setujui Perubahan/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tolak/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Ajukan Komplain/i }));
    expect(screen.getByRole('dialog', { name: /Komplain & Bekukan Rekber/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));

    fireEvent.click(screen.getByRole('button', { name: /Beri Ulasan/i }));
    expect(screen.getByRole('dialog', { name: /Beri Ulasan Terverifikasi/i })).toBeInTheDocument();
  });

  it('allows Jastiper to open OrderProposalModal on PURCHASING orders in JastiperStudioPage', () => {
    render(
      <JastiperStudioPage
        user={jastiperUser}
        escrowHeldIdr={297500}
        orders={[makeOrder({ id: 11, status: 'PURCHASING' })]}
        myTrips={[]}
        onRefresh={vi.fn()}
        onRequireAuth={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    const orderBtns = screen.getAllByRole('button', { name: /JG-/i });
    fireEvent.click(orderBtns[0]);
    fireEvent.click(screen.getByRole('button', { name: /Info Toko \/ Harga/i }));
    expect(screen.getByRole('dialog', { name: /Update Kondisi Toko/i })).toBeInTheDocument();
  });
});
