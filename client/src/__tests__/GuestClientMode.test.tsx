import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TripDetailModal } from '../components/TripDetailModal';
import { AuthModal } from '../components/AuthModal';
import { RequestsPage } from '../pages/RequestsPage';
import { OrdersPage } from '../pages/OrdersPage';
import { api, getStoredToken, setStoredToken } from '../api/client';
import type { Order, Trip, User } from '../types';

const SAMPLE_TRIP: Trip = {
  id: 77,
  jastiperId: 2,
  title: 'PO Handcarry Tokyo Ginza',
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
  notes: 'Belanja Ginza',
  coverImage: '',
  status: 'open',
  catalogItems: [
    {
      id: 201,
      tripId: 77,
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

const GUEST_USER: User = {
  id: 901,
  name: 'Rani Tamu',
  email: 'guest-uuid@guest.jastipgo.local',
  role: 'client',
  city: 'Bandung',
  phone: '08123456789',
  bio: '',
  verified: false,
  rating: 4.9,
  completedTrips: 0,
  walletBalanceIdr: 0,
  isGuest: true,
};

const SAMPLE_ORDER: Order = {
  id: 501,
  orderCode: 'JG-901',
  fulfillmentMode: 'po_handcarry',
  clientId: 901,
  clientName: 'Rani Tamu',
  clientCity: 'Bandung',
  jastiperId: 2,
  jastiperName: 'Budi Santoso',
  jastiperVerified: true,
  tripId: 77,
  catalogItemId: 201,
  destinationCountry: 'Jepang',
  destinationCity: 'Tokyo',
  airportCode: 'NRT',
  itemTitle: 'Matcha Uji 40g',
  itemNotes: '',
  quantity: 1,
  estWeightKg: 0.3,
  currencyCode: 'JPY',
  foreignPrice: 3500,
  exchangeRateIdr: 114,
  itemSubtotalIdr: 399000,
  jastipFeeIdr: 65000,
  escrowFeeIdr: 10000,
  domesticShippingIdr: 25000,
  totalIdr: 499000,
  paymentPlan: 'full',
  paidAmountIdr: 0,
  remainingAmountIdr: 499000,
  dp50AmountIdr: 250000,
  status: 'AWAITING_PAYMENT',
  escrowStatus: 'UNPAID',
  paymentMethod: '',
  receiptImageUrl: '',
  actualForeignPrice: null,
  domesticCourier: '',
  trackingNumber: '',
  shippingAddress: 'Jl. Dago No. 10, Kota Bandung, Jawa Barat',
  createdAt: '2026-12-09T00:00:00Z',
  updatedAt: '2026-12-09T00:00:00Z',
  events: [],
};

describe('Guest Mode for Client (Sign-In Optional)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setStoredToken('');
  });

  it('allows an unauthenticated client to check out as Guest in TripDetailModal and reuses token on retry', async () => {
    const guestLoginSpy = vi
      .spyOn(api, 'guestLogin')
      .mockResolvedValue({ token: 'guest-tok-123', user: GUEST_USER });
    const createOrderSpy = vi
      .spyOn(api, 'createOrder')
      .mockRejectedValueOnce(new Error('Stok tidak mencukupi'))
      .mockResolvedValueOnce({ order: SAMPLE_ORDER });
    const onRequireAuth = vi.fn();
    const onGuestCreated = vi.fn();
    const onOrderCreated = vi.fn();

    render(
      <TripDetailModal
        trip={SAMPLE_TRIP}
        user={null}
        onClose={vi.fn()}
        onRequireAuth={onRequireAuth}
        onGuestCreated={onGuestCreated}
        onOrderCreated={onOrderCreated}
      />,
    );

    expect(screen.getByText(/Mode Tamu/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ajukan Titipan \(Dilindungi Rekber\)/i })).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Nama Pemesan/i), { target: { value: 'Rani Tamu' } });
    fireEvent.change(screen.getByLabelText(/No\. WhatsApp/i), { target: { value: '08123456789' } });
    fireEvent.change(screen.getByLabelText(/Detail Alamat Jalan/i), {
      target: { value: 'Jl. Dago No. 10' },
    });

    // First attempt fails at createOrder after provisioning Guest token
    fireEvent.click(screen.getByRole('button', { name: /Ajukan Titipan \(Dilindungi Rekber\)/i }));
    await waitFor(() => {
      expect(guestLoginSpy).toHaveBeenCalledTimes(1);
      expect(onGuestCreated).toHaveBeenCalledWith(GUEST_USER);
      expect(screen.getByText(/Stok tidak mencukupi/i)).toBeTruthy();
    });

    // Second attempt retries createOrder without creating a second Guest account
    fireEvent.click(screen.getByRole('button', { name: /Ajukan Titipan \(Dilindungi Rekber\)/i }));
    await waitFor(() => {
      expect(createOrderSpy).toHaveBeenCalledTimes(2);
      expect(onOrderCreated).toHaveBeenCalledTimes(1);
    });
    expect(guestLoginSpy).toHaveBeenCalledTimes(1);
    expect(onRequireAuth).not.toHaveBeenCalled();
    expect(getStoredToken()).toBe('guest-tok-123');
  });

  it('allows unauthenticated client to open Posting Titip Barang directly and use Ikut Titip as Guest', async () => {
    const sampleRequest = {
      id: 88,
      clientId: 901,
      clientName: 'Rani Tamu',
      clientCity: 'Bandung',
      fulfillmentMode: 'po_handcarry' as const,
      title: 'Matcha Kyoto Tin',
      targetCountry: 'Jepang',
      currencyCode: 'JPY' as const,
      estForeignPrice: 3000,
      offeredFeeIdr: 60000,
      quantity: 1,
      estWeightKg: 0.5,
      referenceUrl: '',
      notes: '',
      ikutTitipCount: 1,
      status: 'open' as const,
      createdAt: '2026-12-09T00:00:00Z',
      offers: [],
    };
    vi.spyOn(api, 'listRequests').mockResolvedValue({ requests: [sampleRequest] });
    const guestLoginSpy = vi
      .spyOn(api, 'guestLogin')
      .mockResolvedValue({ token: 'guest-req-tok', user: GUEST_USER });
    const ikutSpy = vi
      .spyOn(api, 'ikutTitip')
      .mockResolvedValue({ request: { ...sampleRequest, ikutTitipCount: 2 } });
    const createReqSpy = vi.spyOn(api, 'createRequest').mockResolvedValue({
      request: sampleRequest,
    });
    const onRequireAuth = vi.fn();

    render(
      <RequestsPage
        user={null}
        onRequireAuth={onRequireAuth}
        onOrderCreated={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    const ikutBtn = await screen.findByRole('button', { name: /Ikut Titip/i });
    fireEvent.click(ikutBtn);
    await waitFor(() => {
      expect(guestLoginSpy).toHaveBeenCalledTimes(1);
      expect(ikutSpy).toHaveBeenCalledWith(88);
    });

    fireEvent.click(screen.getByRole('button', { name: /Posting Titip Barang/i }));
    expect(onRequireAuth).not.toHaveBeenCalled();
    expect(await screen.findByText(/Buat Permintaan Titip Barang/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Nama Produk yang Dicari/i), {
      target: { value: 'Matcha Kyoto Tin' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Publikasikan Permintaan/i }));

    await waitFor(() => {
      expect(createReqSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('supports 1-click Lanjut sebagai Tamu and guest account upgrade in AuthModal', async () => {
    const guestLoginSpy = vi
      .spyOn(api, 'guestLogin')
      .mockResolvedValue({ token: 'guest-modal-tok', user: GUEST_USER });
    const onSuccess = vi.fn();

    const { rerender } = render(
      <AuthModal currentUser={null} onClose={vi.fn()} onSuccess={onSuccess} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Lanjut sebagai Tamu/i }));
    await waitFor(() => {
      expect(guestLoginSpy).toHaveBeenCalledTimes(1);
      expect(onSuccess).toHaveBeenCalledWith(GUEST_USER, expect.any(String));
    });

    const upgradedUser: User = { ...GUEST_USER, isGuest: false, email: 'rani@jastip.id' };
    const upgradeSpy = vi
      .spyOn(api, 'upgradeGuest')
      .mockResolvedValue({ user: upgradedUser });

    rerender(<AuthModal currentUser={GUEST_USER} onClose={vi.fn()} onSuccess={onSuccess} />);

    expect(screen.getByText(/Simpan Akun Permanen/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'rani@jastip.id' } });
    fireEvent.change(screen.getByLabelText(/Kata Sandi/i), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan Akun Permanen/i }));

    await waitFor(() => {
      expect(upgradeSpy).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'rani@jastip.id', password: 'secret123' }),
      );
      expect(onSuccess).toHaveBeenCalledWith(upgradedUser, expect.any(String));
    });
  });

  it('offers Guest entry when signed out and upgrade prompt for Guest orders in OrdersPage', async () => {
    const guestLoginSpy = vi
      .spyOn(api, 'guestLogin')
      .mockResolvedValue({ token: 'guest-orders-tok', user: GUEST_USER });
    const onRefresh = vi.fn();
    const onRequireAuth = vi.fn();

    const { rerender } = render(
      <OrdersPage
        user={null}
        orders={[]}
        onRefresh={onRefresh}
        onRequireAuth={onRequireAuth}
        onNotify={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Lanjutkan sebagai Tamu/i }));
    await waitFor(() => {
      expect(guestLoginSpy).toHaveBeenCalledTimes(1);
      expect(onRefresh).toHaveBeenCalled();
    });

    rerender(
      <OrdersPage
        user={GUEST_USER}
        orders={[SAMPLE_ORDER]}
        onRefresh={onRefresh}
        onRequireAuth={onRequireAuth}
        onNotify={vi.fn()}
      />,
    );

    expect(screen.getByText(/Mode Tamu aktif/i)).toBeTruthy();
    expect(screen.getByText('JG-901')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Simpan Akun Permanen/i }));
    expect(onRequireAuth).toHaveBeenCalledTimes(1);
  });
});
