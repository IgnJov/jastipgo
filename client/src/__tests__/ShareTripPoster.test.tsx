import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ShareTripModal } from '../components/ShareTripModal';
import { TripDetailModal } from '../components/TripDetailModal';
import { ExplorePage } from '../pages/ExplorePage';
import { api } from '../api/client';
import type { Trip } from '../types';

vi.mock('../utils/posterCanvas', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/posterCanvas')>();
  return {
    ...actual,
    renderTripPosterToCanvas: vi.fn().mockResolvedValue(undefined),
  };
});

const SAMPLE_TRIP: Trip = {
  id: 42,
  jastiperId: 2,
  title: 'PO Tokyo Ginza & Matcha Uji',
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
  baggageUsedKg: 6.5,
  baggageRemainingKg: 13.5,
  supportedCouriers: 'GoSend Instant, JNE Regular',
  acceptedCategories: 'Snacks, Skincare & Beauty',
  notes: 'Belanja langsung di Ginza & Shibuya.',
  coverImage: '',
  status: 'open',
  catalogItems: [
    {
      id: 101,
      tripId: 42,
      title: 'Matcha Uji Ceremonial 40g',
      category: 'Snacks',
      foreignPrice: 3500,
      estWeightKg: 0.3,
      stockQty: 5,
      imageUrl: '',
      description: 'Fresh pack',
    },
  ],
};

describe('ShareTripModal & QR Deep Linking', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('switches formats, moods, stamp, and custom fields in ShareTripModal and closes on Escape', async () => {
    const onClose = vi.fn();
    const { renderTripPosterToCanvas, buildSocialCaption } = await import('../utils/posterCanvas');
    render(<ShareTripModal trip={SAMPLE_TRIP} onClose={onClose} />);

    expect(screen.getByText(/Bagikan Poster Editorial QR/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Terracotta Pop/i }));
    expect(screen.getByRole('button', { name: /Terracotta Pop/i }).getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: /SLOT TERBATAS/i }));
    fireEvent.change(screen.getByLabelText(/Handle Sosmed/i), { target: { value: '@budi.tokyo' } });
    fireEvent.click(screen.getByRole('tab', { name: /Feed \(1:1\)/i }));

    expect(screen.getByRole('button', { name: /Unduh PNG \(1080×1080\)/i })).toBeTruthy();
    await waitFor(() => {
      expect(renderTripPosterToCanvas).toHaveBeenLastCalledWith(
        expect.any(HTMLCanvasElement),
        expect.objectContaining({
          format: 'feed',
          mood: 'terracotta',
          stampText: 'SLOT TERBATAS',
          socialHandle: '@budi.tokyo',
        }),
      );
    });

    const caption = buildSocialCaption(SAMPLE_TRIP, 'https://jastipgo.vercel.app/?trip=42', 'Slot terbatas!');
    expect(caption).toContain('Snacks, Skincare & Beauty');
    expect(caption).not.toContain('Matcha Uji Ceremonial 40g');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('disables order submission and shows warning banner when deep-linked trip is closed', () => {
    const closedTrip: Trip = { ...SAMPLE_TRIP, status: 'closed' };
    render(
      <TripDetailModal
        trip={closedTrip}
        user={null}
        onClose={vi.fn()}
        onRequireAuth={vi.fn()}
        onOrderCreated={vi.fn()}
      />,
    );

    expect(screen.getByText(/PO \/ Etalase Berstatus CLOSED/i)).toBeTruthy();
    const submitBtn = screen.getByRole('button', { name: /PO \/ Etalase Sudah Tutup/i });
    expect((submitBtn as HTMLButtonElement).disabled).toBe(true);
  });

  it('auto-opens TripDetailModal from initialTripId and clears URL param on close', async () => {
    vi.spyOn(api, 'listTrips').mockResolvedValue({ trips: [SAMPLE_TRIP] });
    vi.spyOn(api, 'getTrip').mockResolvedValue({ trip: SAMPLE_TRIP });

    const onClearInitialTrip = vi.fn();
    render(
      <ExplorePage
        user={null}
        initialTripId={42}
        onClearInitialTrip={onClearInitialTrip}
        onRequireAuth={vi.fn()}
        onOrderCreated={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /PO Tokyo Ginza & Matcha Uji/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /Kembali ke Jelajah/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Kembali ke Jelajah/i }));
    expect(onClearInitialTrip).toHaveBeenCalledTimes(1);
  });
});
