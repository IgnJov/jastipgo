import type { CatalogItem, CustomRequest, Order, Trip, User } from '../types';

const TOKEN_STORAGE_KEY = 'jastipgo_auth_token';

export function getStoredToken(): string {
  return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
}

export function setStoredToken(token: string): void {
  if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
  else localStorage.removeItem(TOKEN_STORAGE_KEY);
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Terjadi kesalahan (HTTP ${res.status})`);
  }
  return data as T;
}

export const api = {
  // Auth
  register: (payload: {
    name: string;
    email: string;
    password: string;
    role: 'client' | 'jastiper';
    city: string;
    phone?: string;
  }) =>
    apiFetch<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiFetch<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  guestLogin: (payload: { name?: string; city?: string; phone?: string } = {}) =>
    apiFetch<{ token: string; user: User }>('/api/auth/guest', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  upgradeGuest: (payload: {
    name: string;
    email: string;
    password: string;
    city: string;
    phone?: string;
  }) =>
    apiFetch<{ user: User }>('/api/auth/upgrade-guest', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  me: () => apiFetch<{ user: User; escrowHeldIdr: number }>('/api/auth/me'),

  // Trips
  listTrips: (
    params: {
      mode?: string;
      country?: string;
      search?: string;
      mine?: boolean;
      category?: string;
      verifiedOnly?: boolean;
      hasCatalog?: boolean;
      sort?: string;
    } = {},
  ) => {
    const qs = new URLSearchParams();
    if (params.mode && params.mode !== 'all') qs.set('mode', params.mode);
    if (params.country && params.country !== 'all') qs.set('country', params.country);
    if (params.search) qs.set('search', params.search);
    if (params.mine) qs.set('mine', 'true');
    if (params.category && params.category !== 'all') qs.set('category', params.category);
    if (params.verifiedOnly) qs.set('verifiedOnly', 'true');
    if (params.hasCatalog) qs.set('hasCatalog', 'true');
    if (params.sort && params.sort !== 'close_po') qs.set('sort', params.sort);
    const q = qs.toString();
    return apiFetch<{ trips: Trip[] }>(`/api/trips${q ? `?${q}` : ''}`);
  },

  getTrip: (tripId: number) => apiFetch<{ trip: Trip }>(`/api/trips/${tripId}`),

  createTrip: (payload: Record<string, unknown>) =>
    apiFetch<{ trip: Trip }>('/api/trips', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTrip: (tripId: number, payload: Record<string, unknown>) =>
    apiFetch<{ trip: Trip }>(`/api/trips/${tripId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteTrip: (tripId: number) =>
    apiFetch<{ ok: boolean; deletedTripId: number }>(`/api/trips/${tripId}`, {
      method: 'DELETE',
    }),

  addCatalogItem: (tripId: number, payload: Record<string, unknown>) =>
    apiFetch<{ item: CatalogItem; trip: Trip }>(`/api/trips/${tripId}/catalog`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCatalogItem: (tripId: number, itemId: number, payload: Record<string, unknown>) =>
    apiFetch<{ item: CatalogItem; trip: Trip }>(`/api/trips/${tripId}/catalog/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteCatalogItem: (tripId: number, itemId: number) =>
    apiFetch<{ ok: boolean; deletedItemId: number; trip: Trip }>(
      `/api/trips/${tripId}/catalog/${itemId}`,
      {
        method: 'DELETE',
      },
    ),

  // Custom Requests
  listRequests: (
    params: {
      mode?: string;
      country?: string;
      search?: string;
      status?: string;
      offerFilter?: string;
      sort?: string;
    } = {},
  ) => {
    const qs = new URLSearchParams();
    if (params.mode && params.mode !== 'all') qs.set('mode', params.mode);
    if (params.country && params.country !== 'all') qs.set('country', params.country);
    if (params.search) qs.set('search', params.search);
    if (params.status && params.status !== 'all') qs.set('status', params.status);
    if (params.offerFilter && params.offerFilter !== 'all') qs.set('offerFilter', params.offerFilter);
    if (params.sort && params.sort !== 'most_ikut') qs.set('sort', params.sort);
    const q = qs.toString();
    return apiFetch<{ requests: CustomRequest[] }>(`/api/requests${q ? `?${q}` : ''}`);
  },

  createRequest: (payload: Record<string, unknown>) =>
    apiFetch<{ request: CustomRequest }>('/api/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  ikutTitip: (requestId: number) =>
    apiFetch<{ request: CustomRequest }>(`/api/requests/${requestId}/ikut-titip`, {
      method: 'POST',
    }),

  createOffer: (requestId: number, payload: Record<string, unknown>) =>
    apiFetch<{ offer: unknown }>(`/api/requests/${requestId}/offers`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  acceptOffer: (requestId: number, offerId: number, shippingAddress: string) =>
    apiFetch<{ order: Order }>(`/api/requests/${requestId}/offers/${offerId}/accept`, {
      method: 'POST',
      body: JSON.stringify({ shippingAddress }),
    }),

  // Orders & Rekber
  listOrders: () => apiFetch<{ orders: Order[] }>('/api/orders'),

  createOrder: (payload: Record<string, unknown>) =>
    apiFetch<{ order: Order }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createOrderBatch: (payload: {
    tripId: number;
    domesticShippingIdr: number;
    shippingAddress: string;
    items: Array<{
      catalogItemId?: number | null;
      itemTitle: string;
      itemNotes?: string;
      quantity: number;
      estWeightKg: number;
      foreignPrice: number;
    }>;
  }) =>
    apiFetch<{ checkoutGroupId: string; orders: Order[] }>('/api/orders/batch', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  confirmOrder: (orderId: number) =>
    apiFetch<{ order: Order }>(`/api/orders/${orderId}/confirm`, { method: 'POST' }),

  bulkConfirmOrders: (orderIds: number[]) =>
    apiFetch<{
      succeeded: Order[];
      skipped: Array<{ orderId: number; orderCode: string; reason: string }>;
    }>('/api/orders/bulk-confirm', {
      method: 'POST',
      body: JSON.stringify({ orderIds }),
    }),

  payOrder: (orderId: number, payload: { paymentMethod: string; paymentPlan: 'full' | 'dp_50' }) =>
    apiFetch<{ order: Order }>(`/api/orders/${orderId}/pay`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  settleOrder: (orderId: number, payload: { paymentMethod: string }) =>
    apiFetch<{ order: Order }>(`/api/orders/${orderId}/settle`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  uploadReceipt: (
    orderId: number,
    payload: { imageDataUrl: string; actualForeignPrice?: number; note?: string },
  ) =>
    apiFetch<{ order: Order }>(`/api/orders/${orderId}/receipt`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  bulkUploadReceipt: (payload: { orderIds: number[]; imageDataUrl: string; note?: string }) =>
    apiFetch<{
      succeeded: Order[];
      skipped: Array<{ orderId: number; orderCode: string; reason: string }>;
    }>('/api/orders/bulk-receipt', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  shipOrder: (orderId: number, payload: { domesticCourier: string; trackingNumber: string }) =>
    apiFetch<{ order: Order }>(`/api/orders/${orderId}/ship`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  completeOrder: (orderId: number) =>
    apiFetch<{ order: Order }>(`/api/orders/${orderId}/complete`, { method: 'POST' }),

  cancelOrder: (orderId: number, reason: string) =>
    apiFetch<{ order: Order }>(`/api/orders/${orderId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  createProposal: (
    orderId: number,
    payload: {
      proposalType: 'PRICE_CHANGE' | 'SUBSTITUTE_ITEM' | 'OUT_OF_STOCK';
      proposedTitle?: string;
      proposedForeignPrice?: number | null;
      reason?: string;
      photoUrl?: string;
    },
  ) =>
    apiFetch<{ order: Order }>(`/api/orders/${orderId}/proposals`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  respondProposal: (orderId: number, proposalId: number, decision: 'accept' | 'decline') =>
    apiFetch<{ order: Order }>(`/api/orders/${orderId}/proposals/${proposalId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    }),

  withdrawProposal: (orderId: number, proposalId: number) =>
    apiFetch<{ order: Order }>(`/api/orders/${orderId}/proposals/${proposalId}`, {
      method: 'DELETE',
    }),

  openDispute: (
    orderId: number,
    payload: {
      category: 'DAMAGED' | 'WRONG_ITEM' | 'COUNTERFEIT' | 'NOT_RECEIVED' | 'OTHER';
      description: string;
      evidenceImageUrl?: string;
    },
  ) =>
    apiFetch<{ order: Order }>(`/api/orders/${orderId}/dispute`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  respondDispute: (
    orderId: number,
    payload: { action: 'respond' | 'refund'; message?: string },
  ) =>
    apiFetch<{ order: Order }>(`/api/orders/${orderId}/dispute/respond`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resolveDispute: (orderId: number) =>
    apiFetch<{ order: Order }>(`/api/orders/${orderId}/dispute/resolve`, {
      method: 'POST',
    }),

  submitReview: (
    orderId: number,
    payload: { rating: number; comment?: string; tags?: string },
  ) =>
    apiFetch<{ order: Order }>(`/api/orders/${orderId}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getLookupsMetadata: () =>
    apiFetch<{ categories: string[]; couriers: string[] }>('/api/lookups/metadata'),

  getAirports: (q?: string) => {
    const qs = q ? `?q=${encodeURIComponent(q)}` : '';
    return apiFetch<{
      airports: Array<{
        iata: string;
        airportName: string;
        city: string;
        country: string;
        currencyCode: import('../types').CurrencyCode;
      }>;
    }>(`/api/lookups/airports${qs}`);
  },

  getLiveRates: () =>
    apiFetch<{
      source: 'live' | 'fallback';
      rates: Record<import('../types').CurrencyCode, number>;
      updatedAt: string;
    }>('/api/lookups/rates'),

  getRegions: (level: 'provinces' | 'regencies' | 'districts', parentCode?: string, q?: string) => {
    const params = new URLSearchParams({ level });
    if (parentCode) params.set('parentCode', parentCode);
    if (q) params.set('q', q);
    return apiFetch<{
      source: 'live' | 'fallback';
      regions: Array<{ code: string; name: string }>;
    }>(`/api/lookups/regions?${params.toString()}`);
  },

  getCountries: (q?: string) => {
    const qs = q ? `?q=${encodeURIComponent(q)}` : '';
    return apiFetch<{
      source: 'live' | 'fallback';
      countries: Array<{
        code: string;
        name: string;
        currencyCode: import('../types').CurrencyCode;
      }>;
    }>(`/api/lookups/countries${qs}`);
  },
};
