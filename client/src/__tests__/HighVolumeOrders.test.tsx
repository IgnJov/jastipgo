import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { JastiperStudioPage } from '../pages/JastiperStudioPage';
import { api } from '../api/client';
import type { Order, Trip, User } from '../types';

vi.mock('../api/client', () => ({
  api: {
    bulkConfirmOrders: vi.fn(),
    bulkUploadReceipt: vi.fn(),
    confirmOrder: vi.fn(),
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
  title: 'PO Tokyo Autumn',
  fulfillmentMode: 'po_handcarry',
  originCity: 'Jakarta',
  destinationCountry: 'Jepang',
  destinationCity: 'Tokyo',
  airportCode: 'NRT',
  departureDate: '2026-12-01',
  returnDate: '2026-12-10',
  closePoDate: '2026-12-07',
  estShipDate: '2026-12-12',
  baggageTotalKg: 25,
  baggageUsedKg: 5,
  baggageRemainingKg: 20,
  currencyCode: 'JPY',
  exchangeRateIdr: 110,
  feeType: 'flat',
  feeValue: 50000,
  notes: '',
  supportedCouriers: 'JNE Regular',
  acceptedCategories: 'Snack & Makanan',
  coverImage: '',
  status: 'open',
  catalogItems: [],
};

const makeOrder = (idx: number, overrides: Partial<Order> = {}): Order =>
  ({
    id: idx,
    orderCode: `JG-24${String(idx).padStart(2, '0')}`,
    fulfillmentMode: 'po_handcarry',
    clientId: 100 + (idx % 5),
    clientName: `Penitip ${idx}`,
    clientCity: 'Bandung',
    shippingAddress: 'Jl. Dago No. 10, Bandung',
    jastiperId: 2,
    jastiperName: 'Raka Pratama',
    jastiperVerified: true,
    tripId: 10,
    itemTitle: idx % 2 === 0 ? 'Uji Matcha KitKat' : 'Tokyo Banana 8pcs',
    itemNotes: '',
    quantity: 1,
    estWeightKg: 0.4,
    currencyCode: 'JPY',
    foreignPrice: 1400,
    exchangeRateIdr: 110,
    itemSubtotalIdr: 154000,
    jastipFeeIdr: 50000,
    totalIdr: 204000,
    paidAmountIdr: 102000,
    remainingAmountIdr: 102000,
    status: 'PENDING_CONFIRMATION',
    escrowStatus: 'UNPAID',
    domesticCourier: '',
    trackingNumber: '',
    createdAt: '2026-12-06T08:00:00Z',
    ...overrides,
  }) as Order;

describe('High-Volume Pesanan Masuk Workspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('paginates 30 orders (25 per page), opens Slide-Over Drawer with Prev/Next, and executes Bulk Confirm', async () => {
    const thirtyOrders = Array.from({ length: 30 }, (_, i) => makeOrder(i + 1));
    vi.mocked(api.bulkConfirmOrders).mockResolvedValue({
      succeeded: [thirtyOrders[0], thirtyOrders[1]],
      skipped: [],
    });

    const onRefresh = vi.fn();

    render(
      <JastiperStudioPage
        user={jastiperUser}
        escrowHeldIdr={0}
        orders={thirtyOrders}
        myTrips={[trip]}
        onRefresh={onRefresh}
        onRequireAuth={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    // Pagination shows 1-25 of 30
    expect(screen.getByText(/1–25/i)).toBeTruthy();
    expect(screen.getByText(/1 \/ 2/i)).toBeTruthy();

    // Open Drawer on first order and step Next
    const firstCodeBtns = screen.getAllByRole('button', { name: /JG-2430/i });
    fireEvent.click(firstCodeBtns[0]);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/1 dari 30/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Berikutnya' }));
    expect(screen.getByText(/2 dari 30/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tutup panel' }));

    // Next page shows 26-30
    fireEvent.click(screen.getByRole('button', { name: /Next →/i }));
    expect(screen.getByText(/26–30/i)).toBeTruthy();

    // Select two orders on page 2 and trigger Bulk Confirm
    const checkboxes = screen.getAllByRole('checkbox', { name: /Pilih JG-24/i });
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);

    const bulkConfirmBtn = screen.getByRole('button', {
      name: /Terima & Kunci Slot \(2\)/i,
    });
    fireEvent.click(bulkConfirmBtn);

    await waitFor(() => {
      expect(api.bulkConfirmOrders).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText(/2 pesanan dikonfirmasi & dikunci slotnya/i)).toBeTruthy();
    expect(onRefresh).toHaveBeenCalled();
  });

  it('aggregates items in Rekap Belanja mode and supports Bulk Upload Struk with partial-skip summary', async () => {
    const orders = [
      makeOrder(1, {
        itemTitle: 'Matcha KitKat',
        quantity: 2,
        status: 'PURCHASING',
        escrowStatus: 'DP_HELD',
      }),
      makeOrder(2, {
        itemTitle: 'Matcha KitKat',
        quantity: 3,
        status: 'PURCHASING',
        escrowStatus: 'DP_HELD',
        proposals: [
          {
            id: 88,
            orderId: 2,
            proposalType: 'PRICE_CHANGE',
            proposedTitle: '',
            proposedForeignPrice: 1600,
            reason: 'Harga naik',
            photoUrl: '',
            status: 'pending',
            createdAt: '2026-12-06T09:00:00Z',
            resolvedAt: null,
          },
        ],
      }),
    ];

    render(
      <JastiperStudioPage
        user={jastiperUser}
        escrowHeldIdr={0}
        orders={orders}
        myTrips={[trip]}
        onRefresh={vi.fn()}
        onRequireAuth={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /Rekap Belanja/i }));
    expect(screen.getAllByText('Matcha KitKat').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('5 pcs')).toBeTruthy();
    expect(screen.getByText(/Perlu beli: 2 pcs \(1 order\)/i)).toBeTruthy();
    expect(screen.getAllByText(/1 terkunci/i).length).toBeGreaterThanOrEqual(1);

    // Open Bulk Receipt modal from Rekap Belanja
    const uploadBtns = screen.getAllByRole('button', { name: /Upload 1 Struk/i });
    fireEvent.click(uploadBtns[0]);
    expect(screen.getByText(/Upload 1 Struk Belanja Massal/i)).toBeTruthy();
    expect(screen.getByText(/1 pesanan siap diproses/i)).toBeTruthy();
    expect(screen.getByText(/1 pesanan akan dilewati/i)).toBeTruthy();
  });
});
