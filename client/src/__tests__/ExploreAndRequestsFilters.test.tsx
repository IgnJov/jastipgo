import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TripCard } from '../components/TripCard';
import { ExplorePage } from '../pages/ExplorePage';
import { RequestsPage } from '../pages/RequestsPage';
import type { Trip } from '../types';

const tripWithCatalog: Trip = {
  id: 1,
  jastiperId: 2,
  title: 'PO Tokyo Ginza & Matcha Uji',
  jastiperName: 'Budi Santoso',
  jastiperCity: 'Jakarta Selatan',
  jastiperVerified: true,
  jastiperRating: 4.9,
  jastiperCompletedTrips: 18,
  fulfillmentMode: 'po_handcarry',
  originCity: 'Jakarta (CGK)',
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
  baggageUsedKg: 0,
  baggageRemainingKg: 20,
  supportedCouriers: 'JNE Regular',
  acceptedCategories: 'Snacks, Fashion',
  notes: 'Belanja di Ginza',
  coverImage: '/images/tokyo-matcha.jpg',
  status: 'open',
  catalogItems: [
    { id: 1, tripId: 1, title: 'Uji Matcha Tin', category: 'Snacks', foreignPrice: 2400, estWeightKg: 0.4, stockQty: 5, imageUrl: '', description: '' },
    { id: 2, tripId: 1, title: 'Tokyo Banana Box', category: 'Snacks', foreignPrice: 1500, estWeightKg: 0.5, stockQty: 4, imageUrl: '', description: '' },
    { id: 3, tripId: 1, title: 'Shiseido Eyelash', category: 'Skincare', foreignPrice: 1200, estWeightKg: 0.2, stockQty: 3, imageUrl: '', description: '' },
    { id: 4, tripId: 1, title: 'Royce Nama Matcha', category: 'Snacks', foreignPrice: 900, estWeightKg: 0.3, stockQty: 6, imageUrl: '', description: '' },
  ],
};

describe('TripCard PO Title, Catalog Preview & Advanced Filters', () => {
  it('displays PO title as main headline and up to 3 catalog item names with +1 lainnya on TripCard', () => {
    render(<TripCard trip={tripWithCatalog} onSelect={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'PO Tokyo Ginza & Matcha Uji' })).toBeInTheDocument();
    expect(screen.getByText(/Tokyo, Jepang/i)).toBeInTheDocument();
    expect(screen.getByText(/Uji Matcha Tin/i)).toBeInTheDocument();
    expect(screen.getByText(/Tokyo Banana Box/i)).toBeInTheDocument();
    expect(screen.getByText(/Shiseido Eyelash/i)).toBeInTheDocument();
    expect(screen.queryByText(/Royce Nama Matcha/i)).not.toBeInTheDocument();
    expect(screen.getByText(/\+1 lainnya/i)).toBeInTheDocument();
  });

  it('renders collapsible Filter Lanjutan panel in ExplorePage and RequestsPage', () => {
    render(<ExplorePage user={null} onRequireAuth={vi.fn()} onOrderCreated={vi.fn()} />);
    const exploreFilterBtn = screen.getByRole('button', { name: /Filter Lanjutan/i });
    fireEvent.click(exploreFilterBtn);
    expect(screen.getByLabelText(/Kategori/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Urutkan/i)).toBeInTheDocument();

    render(
      <RequestsPage
        user={null}
        onRequireAuth={vi.fn()}
        onOrderCreated={vi.fn()}
        onNotify={vi.fn()}
      />,
    );
    expect(screen.getByPlaceholderText(/Cari barang, negara, atau penitip/i)).toBeInTheDocument();
    const reqFilterBtns = screen.getAllByRole('button', { name: /Filter Lanjutan/i });
    fireEvent.click(reqFilterBtns[reqFilterBtns.length - 1]);
    expect(screen.getByLabelText(/Status Penawaran/i)).toBeInTheDocument();
  });
});
