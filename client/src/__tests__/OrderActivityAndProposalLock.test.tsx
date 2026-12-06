import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { JastiperStudioPage } from '../pages/JastiperStudioPage';
import { OrderActivityLog } from '../components/OrderActivityLog';
import { api } from '../api/client';
import type { Order, Trip, User } from '../types';

vi.mock('../api/client', () => ({
  api: {
    withdrawProposal: vi.fn(),
  },
}));

const jastiperUser: User = {
  id: 2,
  name: 'Raka Pratama',
  email: 'raka@jastipgo.id',
  role: 'jastiper',
  city: 'Jakarta Selatan',
  phone: '081234567890',
  bio: 'Jastiper rutin Jepang',
  walletBalanceIdr: 0,
  rating: 4.9,
  completedTrips: 12,
  verified: true,
};

const trip: Trip = {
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
  supportedCouriers: 'JNE Regular',
  acceptedCategories: 'Skincare, Snack',
  coverImage: '',
  status: 'open',
  catalogItems: [],
};

const orderWithPendingProposal: Order = {
  id: 50,
  orderCode: 'JG-202612-0050',
  fulfillmentMode: 'po_handcarry',
  clientId: 101,
  clientName: 'Sinta Wijaya',
  clientCity: 'Bandung',
  jastiperId: 2,
  jastiperName: 'Raka Pratama',
  jastiperVerified: true,
  tripId: 10,
  itemTitle: 'Shiseido UV Gel',
  itemNotes: 'Beli yang biru',
  quantity: 1,
  estWeightKg: 0.4,
  currencyCode: 'JPY',
  foreignPrice: 3000,
  exchangeRateIdr: 105,
  itemSubtotalIdr: 315000,
  jastipFeeIdr: 31500,
  totalIdr: 356500,
  paidAmountIdr: 356500,
  remainingAmountIdr: 0,
  status: 'PURCHASING',
  escrowStatus: 'HELD',
  receiptImageUrl: 'data:image/png;base64,AAA',
  domesticCourier: '',
  trackingNumber: '',
  createdAt: '2026-12-05T10:00:00Z',
  proposals: [
    {
      id: 99,
      orderId: 50,
      proposalType: 'PRICE_CHANGE',
      proposedTitle: '',
      proposedForeignPrice: 3500,
      reason: 'Harga naik di Matsumoto Kiyoshi',
      photoUrl: 'data:image/png;base64,BBB',
      status: 'pending',
      createdAt: '2026-12-06T09:00:00Z',
      resolvedAt: null,
    },
  ],
  events: [
    {
      id: 1,
      actorRole: 'client',
      eventType: 'ORDER_CREATED',
      note: 'Pesanan dibuat oleh Penitip.',
      createdAt: '2026-12-05T10:00:00Z',
    },
    {
      id: 2,
      actorRole: 'jastiper',
      eventType: 'PROPOSAL_CREATED',
      note: 'Harga toko berubah menjadi 3500 JPY. (Harga naik di Matsumoto Kiyoshi)',
      createdAt: '2026-12-06T09:00:00Z',
    },
  ],
} as Order;

describe('OrderActivityLog component', () => {
  it('renders collapsible newest-first timeline with actor badges and photo thumbnails', () => {
    render(<OrderActivityLog order={orderWithPendingProposal} />);

    const toggleBtn = screen.getByRole('button', { name: /Lihat Riwayat Aktivitas \(2\)/i });
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText(/Pesanan dibuat oleh Penitip/i)).toBeNull();

    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    // Newest first: PROPOSAL_CREATED before ORDER_CREATED
    expect(items[0].textContent).toMatch(/Update Kondisi Toko/i);
    expect(items[1].textContent).toMatch(/Pesanan Dibuat/i);

    // Proposal photo thumbnail rendered
    expect(screen.getByAltText(/Bukti update kondisi toko/i)).toBeTruthy();
  });
});

describe('JastiperStudioPage pending store update lock & withdraw', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('locks Info Toko and Upload Struk while proposal is pending and allows withdrawing it', async () => {
    vi.mocked(api.withdrawProposal).mockResolvedValue({
      order: { ...orderWithPendingProposal, proposals: [] },
    });

    const onRefresh = vi.fn();
    const onNotify = vi.fn();

    render(
      <JastiperStudioPage
        user={jastiperUser}
        escrowHeldIdr={356500}
        orders={[orderWithPendingProposal]}
        myTrips={[trip]}
        onRefresh={onRefresh}
        onRequireAuth={vi.fn()}
        onNotify={onNotify}
      />,
    );

    // Open the Slide-Over Detail Drawer by clicking the order code
    const orderBtns = screen.getAllByRole('button', { name: /JG-202612-0050/i });
    fireEvent.click(orderBtns[0]);

    // Indicator banner visible inside drawer
    expect(screen.getByText(/Update Kondisi Toko Terkirim — Menunggu Respons Penitip/i)).toBeTruthy();

    // Both buttons disabled
    const infoBtn = screen.getByRole('button', { name: /Update Terkirim \(Menunggu\)/i }) as HTMLButtonElement;
    const receiptBtn = screen.getByRole('button', { name: /Upload Struk & Handcarry/i }) as HTMLButtonElement;
    expect(infoBtn.disabled).toBe(true);
    expect(receiptBtn.disabled).toBe(true);

    // Withdraw button triggers API
    const withdrawBtn = screen.getByRole('button', { name: /Batalkan Update/i });
    fireEvent.click(withdrawBtn);

    await waitFor(() => {
      expect(api.withdrawProposal).toHaveBeenCalledWith(50, 99);
    });
    expect(onRefresh).toHaveBeenCalled();

    // Activity log toggle present in drawer
    expect(screen.getByRole('button', { name: /Lihat Riwayat Aktivitas \(2\)/i })).toBeTruthy();
  });
});
