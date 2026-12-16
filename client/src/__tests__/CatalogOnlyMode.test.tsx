import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TripDetailModal } from '../components/TripDetailModal';
import { EditTripModal } from '../components/EditTripModal';
import { api } from '../api/client';
import type { Trip, User } from '../types';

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

const BASE_TRIP: Trip = {
  id: 88,
  jastiperId: 2,
  title: 'PO Khusus Etalase Tokyo',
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
  notes: 'Khusus produk pilihan di etalase.',
  coverImage: '',
  allowCustomItems: false,
  status: 'open',
  catalogItems: [
    {
      id: 301,
      tripId: 88,
      title: 'Matcha Uji 40g',
      category: 'Snacks',
      foreignPrice: 3500,
      estWeightKg: 0.3,
      stockQty: 5,
      imageUrl: '',
      description: 'Fresh',
    },
  ],
};

describe('Jastiper Catalog-Only vs Custom Item Toggle', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('hides custom item inputs in TripDetailModal when allowCustomItems is false and submits catalog order', async () => {
    const createOrderSpy = vi.spyOn(api, 'createOrder').mockResolvedValue({ order: {} as never });
    const onOrderCreated = vi.fn();

    render(
      <TripDetailModal
        trip={BASE_TRIP}
        user={CLIENT_USER}
        onClose={vi.fn()}
        onRequireAuth={vi.fn()}
        onOrderCreated={onOrderCreated}
      />,
    );

    expect(screen.getByText(/Hanya Produk Etalase/i)).toBeTruthy();
    expect(screen.queryByLabelText(/Nama Barang yang Dititip/i)).toBeNull();
    expect(screen.queryByLabelText(/Harga di Toko/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Ajukan Titipan \(Dilindungi Rekber\)/i }));

    await waitFor(() => {
      expect(createOrderSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          tripId: 88,
          catalogItemId: 301,
          itemTitle: 'Matcha Uji 40g',
        }),
      );
      expect(onOrderCreated).toHaveBeenCalledTimes(1);
    });
  });

  it('disables checkout and shows warning banner in TripDetailModal when allowCustomItems is false and all catalog items are out of stock', () => {
    const outOfStockTrip: Trip = {
      ...BASE_TRIP,
      catalogItems: [{ ...BASE_TRIP.catalogItems[0], stockQty: 0 }],
    };
    render(
      <TripDetailModal
        trip={outOfStockTrip}
        user={CLIENT_USER}
        onClose={vi.fn()}
        onRequireAuth={vi.fn()}
        onOrderCreated={vi.fn()}
      />,
    );

    expect(screen.getByText(/belum menambahkan produk ke Etalase atau semua stok sedang habis/i)).toBeTruthy();
    const btn = screen.getByRole('button', { name: /Etalase Belum Tersedia/i });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
  });

  it('lets Jastiper toggle allowCustomItems in EditTripModal and saves via api.updateTrip', async () => {
    const updateSpy = vi
      .spyOn(api, 'updateTrip')
      .mockResolvedValue({ trip: { ...BASE_TRIP, allowCustomItems: false } });
    const onSaved = vi.fn();

    render(
      <EditTripModal
        trip={{ ...BASE_TRIP, allowCustomItems: true }}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Hanya Produk Etalase/i }));
    fireEvent.click(screen.getByRole('button', { name: /Simpan Perubahan/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        88,
        expect.objectContaining({ allowCustomItems: false }),
      );
      expect(onSaved).toHaveBeenCalledTimes(1);
    });
  });
});
