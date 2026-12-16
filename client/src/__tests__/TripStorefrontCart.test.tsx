import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TripStorefrontView } from '../components/TripStorefrontView';
import { api, setStoredToken } from '../api/client';
import type { Trip, User } from '../types';

const SAMPLE_TRIP: Trip = {
  id: 55,
  jastiperId: 2,
  title: 'PO Storefront Tokyo Ginza',
  jastiperName: 'Budi Santoso',
  jastiperCity: 'Jakarta Selatan',
  jastiperVerified: true,
  jastiperRating: 4.9,
  jastiperCompletedTrips: 18,
  fulfillmentMode: 'po_handcarry',
  originCity: 'Jakarta Selatan',
  destinationCountry: 'Jepang',
  destinationCity: 'Tokyo',
  airportCode: 'NRT',
  departureDate: '2026-12-18',
  closePoDate: '2026-12-20',
  returnDate: '2026-12-24',
  estShipDate: '2026-12-26',
  currencyCode: 'JPY',
  exchangeRateIdr: 114,
  feeType: 'flat',
  feeValue: 65000,
  baggageTotalKg: 20,
  baggageUsedKg: 5,
  baggageRemainingKg: 15,
  supportedCouriers: 'GoSend Instant, JNE Regular',
  acceptedCategories: 'Snacks, Skincare',
  notes: 'Belanja langsung di Ginza.',
  coverImage: '',
  allowCustomItems: true,
  status: 'open',
  catalogItems: [
    {
      id: 401,
      tripId: 55,
      title: 'Uji Matcha Tin 40g',
      category: 'Snacks',
      foreignPrice: 3500,
      estWeightKg: 0.3,
      stockQty: 5,
      imageUrl: '',
      description: 'Fresh',
    },
    {
      id: 402,
      tripId: 55,
      title: 'Shiseido Fino Mask',
      category: 'Skincare',
      foreignPrice: 1100,
      estWeightKg: 0.4,
      stockQty: 4,
      imageUrl: '',
      description: 'Hair mask',
    },
  ],
};

const CLIENT_USER: User = {
  id: 10,
  name: 'Siti Rahma',
  email: 'siti@jastipgo.id',
  role: 'client',
  city: 'Jakarta Selatan',
  phone: '08123456789',
  bio: '',
  verified: false,
  rating: 4.9,
  completedTrips: 2,
  walletBalanceIdr: 0,
};

describe('PO Storefront & Animated Bottom Floating Cart', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    setStoredToken('');
  });

  it('adds multiple catalog items + custom item, opens animated bottom invoice sheet, and submits batch checkout', async () => {
    const batchSpy = vi
      .spyOn(api, 'createOrderBatch')
      .mockResolvedValue({ checkoutGroupId: 'CHK-1', orders: [] });
    const onOrderCreated = vi.fn();

    render(
      <TripStorefrontView
        trip={SAMPLE_TRIP}
        user={CLIENT_USER}
        onBack={vi.fn()}
        onRequireAuth={vi.fn()}
        onOrderCreated={onOrderCreated}
      />,
    );

    // Add 2 catalog items
    const addButtons = screen.getAllByRole('button', { name: /Tambah ke Keranjang/i });
    fireEvent.click(addButtons[0]);
    fireEvent.click(addButtons[1]);

    // Add 1 custom item via modal
    fireEvent.click(screen.getByRole('button', { name: /Tambah Barang Custom/i }));
    fireEvent.change(screen.getByLabelText(/Nama Barang Custom/i), {
      target: { value: 'Porter Tanker Pouch' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Tambahkan ke Keranjang PO/i }));

    // Animated bottom invoice sheet opens showing all 3 items
    expect(screen.getByText(/Rincian Keranjang & Invoice PO/i)).toBeTruthy();
    expect(screen.getByText(/Porter Tanker Pouch/i)).toBeTruthy();

    // Open checkout modal from bottom floating bar
    fireEvent.click(screen.getByRole('button', { name: /Checkout →/i }));
    fireEvent.click(screen.getByRole('button', { name: /Ajukan 3 Titipan/i }));

    await waitFor(() => {
      expect(batchSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          tripId: 55,
          items: expect.arrayContaining([
            expect.objectContaining({ catalogItemId: 401, quantity: 1 }),
            expect.objectContaining({ catalogItemId: 402, quantity: 1 }),
            expect.objectContaining({ catalogItemId: null, itemTitle: 'Porter Tanker Pouch' }),
          ]),
        }),
      );
      expect(screen.getByText('JASTIPGO · REKBER RECEIPT')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    expect(onOrderCreated).toHaveBeenCalledTimes(1);
  });

  it('hides + Request Barang Custom card when allowCustomItems is false', () => {
    render(
      <TripStorefrontView
        trip={{ ...SAMPLE_TRIP, allowCustomItems: false }}
        user={CLIENT_USER}
        onBack={vi.fn()}
        onRequireAuth={vi.fn()}
        onOrderCreated={vi.fn()}
      />,
    );

    expect(screen.getByText(/Hanya Produk Etalase/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Tambah Barang Custom/i })).toBeNull();
  });
});
