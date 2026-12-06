import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { JastiperStudioPage } from '../pages/JastiperStudioPage';
import { TripDetailModal } from '../components/TripDetailModal';
import type { Trip, User } from '../types';

const jastiperUser: User = {
  id: 2,
  name: 'Budi Santoso',
  email: 'budi@jastipgo.id',
  role: 'jastiper',
  city: 'Jakarta Selatan',
  phone: '08123456789',
  bio: 'Jastiper verified',
  verified: true,
  rating: 4.9,
  completedTrips: 14,
  walletBalanceIdr: 2500000,
};

const sampleTrip: Trip = {
  id: 10,
  jastiperId: 2,
  title: 'PO Tokyo Matcha & Snacks',
  jastiperName: 'Budi Santoso',
  jastiperCity: 'Jakarta Selatan',
  jastiperVerified: true,
  jastiperRating: 4.9,
  jastiperCompletedTrips: 14,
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
  exchangeRateIdr: 110,
  feeType: 'flat',
  feeValue: 65000,
  baggageTotalKg: 20,
  baggageUsedKg: 3,
  baggageRemainingKg: 17,
  supportedCouriers: 'JNE Regular, GoSend Instant',
  acceptedCategories: 'Snacks, Skincare',
  notes: 'Belanja di Ginza & Shibuya',
  coverImage: '/images/tokyo-matcha.jpg',
  status: 'open',
  catalogItems: [
    {
      id: 101,
      tripId: 10,
      title: 'Uji Matcha Tin',
      category: 'Minuman',
      foreignPrice: 2400,
      estWeightKg: 0.4,
      stockQty: 5,
      imageUrl: '/images/tokyo-matcha.jpg',
      description: 'Ceremonial grade',
    },
    {
      id: 102,
      tripId: 10,
      title: 'Tokyo Banana Limited',
      category: 'Snack',
      foreignPrice: 1500,
      estWeightKg: 0.5,
      stockQty: 0,
      imageUrl: '/images/tokyo-matcha.jpg',
      description: 'Habis terjual',
    },
  ],
};

describe('JastiperStudioPage & Catalog Management', () => {
  it('switches to Jastip & Etalase Saya tab and opens Edit Jastip and Kelola Etalase modals', () => {
    render(
      <JastiperStudioPage
        user={jastiperUser}
        escrowHeldIdr={500000}
        orders={[]}
        myTrips={[sampleTrip]}
        onRefresh={vi.fn()}
        onRequireAuth={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    const listingsTab = screen.getByRole('button', { name: /Jastip & Etalase Saya \(1\)/i });
    fireEvent.click(listingsTab);

    expect(screen.getByText('PO Tokyo Matcha & Snacks')).toBeInTheDocument();
    expect(screen.getByText(/Tokyo, Jepang/i)).toBeInTheDocument();
    expect(screen.getByText('2 item · 0 aktif')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Edit Jastip/i }));
    expect(screen.getByRole('dialog', { name: /Edit Jastip/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));

    fireEvent.click(screen.getByRole('button', { name: /Kelola Etalase \(2\)/i }));
    expect(screen.getByRole('dialog', { name: /Kelola Etalase · Tokyo/i })).toBeInTheDocument();
    expect(screen.getByText('Uji Matcha Tin')).toBeInTheDocument();
    expect(screen.getByText('Tokyo Banana Limited')).toBeInTheDocument();
  });

  it('disables out-of-stock catalog items with Habis badge in TripDetailModal', () => {
    render(
      <TripDetailModal
        trip={sampleTrip}
        user={{ ...jastiperUser, id: 1, role: 'client', name: 'Siti' }}
        onClose={vi.fn()}
        onRequireAuth={vi.fn()}
        onOrderCreated={vi.fn()}
      />,
    );

    const availableBtn = screen.getByRole('button', { name: /Uji Matcha Tin/i });
    const soldOutBtn = screen.getByRole('button', { name: /Tokyo Banana Limited/i });

    expect(availableBtn).not.toBeDisabled();
    expect(soldOutBtn).toBeDisabled();
    expect(screen.getByText('Habis')).toBeInTheDocument();
  });
});
