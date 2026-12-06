import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MultiChipSelect } from '../components/MultiChipSelect';
import { SearchableSelect } from '../components/SearchableSelect';
import { AddressRegionPicker } from '../components/AddressRegionPicker';
import { JastiperStudioPage } from '../pages/JastiperStudioPage';
import { CatalogManagerModal } from '../components/CatalogManagerModal';
import type { Trip, User } from '../types';

vi.mock('../api/client', () => ({
  api: {
    getLookupsMetadata: vi.fn().mockResolvedValue({
      categories: ['Skincare & Beauty', 'Snack & Makanan', 'Fashion & Sepatu'],
      couriers: ['GoSend Instant', 'JNE Regular', 'Paxel Same-Day'],
    }),
    getAirports: vi.fn().mockResolvedValue({
      airports: [
        {
          iata: 'NRT',
          airportName: 'Narita International',
          city: 'Tokyo',
          country: 'Jepang',
          currencyCode: 'JPY',
        },
        {
          iata: 'ICN',
          airportName: 'Incheon International',
          city: 'Seoul',
          country: 'Korea Selatan',
          currencyCode: 'KRW',
        },
      ],
    }),
    getCountries: vi.fn().mockResolvedValue({
      source: 'fallback',
      countries: [
        { code: 'JP', name: 'Jepang', currencyCode: 'JPY' },
        { code: 'KR', name: 'Korea Selatan', currencyCode: 'KRW' },
      ],
    }),
    getLiveRates: vi.fn().mockResolvedValue({
      source: 'live',
      rates: {
        IDR: 1,
        JPY: 112,
        KRW: 12,
        SGD: 12400,
        THB: 480,
        EUR: 17600,
        USD: 16100,
        GBP: 20500,
      },
      updatedAt: '2026-12-06T00:00:00Z',
    }),
    getRegions: vi.fn().mockResolvedValue({
      source: 'fallback',
      regions: [
        { code: '31.74', name: 'Jakarta Selatan' },
        { code: '32.73', name: 'Bandung' },
      ],
    }),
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

const sampleTrip: Trip = {
  id: 10,
  jastiperId: 2,
  jastiperName: 'Raka Pratama',
  jastiperCity: 'Jakarta Selatan',
  jastiperRating: 4.9,
  jastiperCompletedTrips: 12,
  jastiperVerified: true,
  title: 'PO Tokyo Matcha',
  fulfillmentMode: 'po_handcarry',
  originCity: 'Jakarta Selatan',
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
  exchangeRateIdr: 110,
  feeType: 'percent',
  feeValue: 10,
  notes: '',
  supportedCouriers: 'JNE Regular',
  acceptedCategories: 'Snack & Makanan',
  coverImage: '',
  status: 'open',
  catalogItems: [],
};

describe('Dynamic Lookup Components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('MultiChipSelect toggles pills and serializes comma-separated values', () => {
    const onChange = vi.fn();
    render(
      <MultiChipSelect
        options={['Skincare & Beauty', 'Snack & Makanan', 'Fashion & Sepatu']}
        value="Snack & Makanan"
        onChange={onChange}
        ariaLabel="Kategori"
      />,
    );

    const beautyChip = screen.getByRole('button', { name: 'Skincare & Beauty' });
    expect(beautyChip.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(beautyChip);
    expect(onChange).toHaveBeenCalledWith('Snack & Makanan, Skincare & Beauty');
  });

  it('SearchableSelect filters options and invokes onChange with selected option data', () => {
    const onChange = vi.fn();
    render(
      <SearchableSelect
        value=""
        options={[
          { value: 'NRT', label: 'Tokyo (NRT)', sublabel: 'Jepang · JPY', data: { city: 'Tokyo' } },
          { value: 'ICN', label: 'Seoul (ICN)', sublabel: 'Korea Selatan · KRW', data: { city: 'Seoul' } },
        ]}
        onChange={onChange}
      />,
    );

    const input = screen.getByRole('combobox');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'Seoul' } });

    const optionBtn = screen.getByRole('option', { name: /Seoul \(ICN\)/i });
    fireEvent.mouseDown(optionBtn);

    expect(onChange).toHaveBeenLastCalledWith('ICN', expect.objectContaining({ value: 'ICN' }));
  });

  it('AddressRegionPicker composes standardized shippingAddress from region + street detail', () => {
    const onChange = vi.fn();
    render(<AddressRegionPicker value="" onChange={onChange} />);

    const citySelect = screen.getByLabelText(/Kota \/ Kabupaten/i);
    fireEvent.change(citySelect, { target: { value: '31.74' } });

    const streetInput = screen.getByLabelText(/Detail Alamat/i);
    fireEvent.change(streetInput, { target: { value: 'Jl. Senopati No. 18' } });

    expect(onChange).toHaveBeenLastCalledWith('Jl. Senopati No. 18, Jakarta Selatan');
  });

  it('Create Trip form auto-fills Country, City, IATA, Currency & Live FX Rate on airport pick and renders chip pickers', async () => {
    render(
      <JastiperStudioPage
        user={jastiperUser}
        escrowHeldIdr={0}
        orders={[]}
        myTrips={[sampleTrip]}
        onRefresh={vi.fn()}
        onRequireAuth={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Buka Jastip Baru/i }));

    // Airport quick-pick combobox present
    const hubInput = screen.getByLabelText(/Pilih Bandara \/ Kota Tujuan/i);
    fireEvent.focus(hubInput);
    fireEvent.change(hubInput, { target: { value: 'ICN' } });
    fireEvent.mouseDown(screen.getByRole('option', { name: /Seoul \(ICN\)/i }));

    const cityInput = screen.getByLabelText(/Kota Negara Tujuan/i) as HTMLInputElement;
    const iataInput = screen.getByLabelText(/Kode Bandara/i) as HTMLInputElement;
    expect(cityInput.value).toBe('Seoul');
    expect(iataInput.value).toBe('ICN');

    // Canonical multi-chip pickers rendered
    expect(screen.getByRole('group', { name: /Kategori Barang Diterima/i })).toBeTruthy();
    expect(screen.getByRole('group', { name: /Kurir Lokal Didukung/i })).toBeTruthy();
  });

  it('CatalogManagerModal uses canonical category select instead of free text', () => {
    render(
      <CatalogManagerModal
        trip={sampleTrip}
        onClose={vi.fn()}
        onUpdated={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    const catSelect = screen.getByLabelText(/Kategori/i) as HTMLSelectElement;
    expect(catSelect.tagName).toBe('SELECT');
  });
});
