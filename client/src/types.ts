export type FulfillmentMode = 'po_handcarry' | 'ready_indo';
export type TripStatus = 'open' | 'closed' | 'in_transit' | 'completed';

export type CurrencyCode = 'IDR' | 'JPY' | 'KRW' | 'SGD' | 'THB' | 'EUR' | 'USD' | 'GBP';
export type FeeType = 'flat' | 'percent' | 'per_kg';
export type PaymentPlan = 'full' | 'dp_50';
export type OrderStatus =
  | 'PENDING_CONFIRMATION'
  | 'AWAITING_PAYMENT'
  | 'PURCHASING'
  | 'IN_TRANSIT'
  | 'SHIPPED_LOCAL'
  | 'COMPLETED'
  | 'CANCELLED';
export type EscrowStatus = 'UNPAID' | 'DP_HELD' | 'HELD' | 'RELEASED' | 'REFUNDED';

export interface User {
  id: number;
  name: string;
  email: string;
  role: 'client' | 'jastiper';
  city: string;
  phone: string;
  bio: string;
  verified: boolean;
  rating: number;
  completedTrips: number;
  walletBalanceIdr: number;
}

export interface CatalogItem {
  id: number;
  tripId: number;
  title: string;
  category: string;
  foreignPrice: number;
  estWeightKg: number;
  stockQty: number;
  imageUrl: string;
  description: string;
}

export interface Trip {
  id: number;
  jastiperId: number;
  jastiperName: string;
  jastiperCity: string;
  jastiperVerified: boolean;
  jastiperRating: number;
  jastiperCompletedTrips: number;
  fulfillmentMode: FulfillmentMode;
  originCity: string;
  destinationCountry: string;
  destinationCity: string;
  airportCode: string;
  departureDate: string;
  closePoDate: string;
  returnDate: string;
  estShipDate: string;
  currencyCode: CurrencyCode;
  exchangeRateIdr: number;
  feeType: FeeType;
  feeValue: number;
  baggageTotalKg: number;
  baggageUsedKg: number;
  baggageRemainingKg: number;
  supportedCouriers: string;
  acceptedCategories: string;
  notes: string;
  coverImage: string;
  status: TripStatus;
  catalogItems: CatalogItem[];
}

export interface RequestOffer {
  id: number;
  requestId: number;
  jastiperId: number;
  jastiperName: string;
  jastiperVerified: boolean;
  jastiperRating: number;
  jastiperCity: string;
  tripId: number | null;
  quotedRateIdr: number;
  quotedFeeIdr: number;
  estReturnDate: string;
  message: string;
  status: string;
}

export interface CustomRequest {
  id: number;
  clientId: number;
  clientName: string;
  clientCity: string;
  fulfillmentMode: FulfillmentMode;
  title: string;
  targetCountry: string;
  currencyCode: CurrencyCode;
  estForeignPrice: number;
  offeredFeeIdr: number;
  quantity: number;
  estWeightKg: number;
  referenceUrl: string;
  notes: string;
  ikutTitipCount: number;
  status: string;
  createdAt: string;
  offers: RequestOffer[];
}

export interface OrderEvent {
  id: number;
  actorRole: string;
  eventType: string;
  note: string;
  createdAt: string;
}

export interface Order {
  id: number;
  orderCode: string;
  fulfillmentMode: FulfillmentMode;
  clientId: number;
  clientName: string;
  clientCity: string;
  jastiperId: number;
  jastiperName: string;
  jastiperVerified: boolean;
  tripId: number | null;
  catalogItemId?: number | null;
  destinationCountry: string;
  destinationCity: string;
  airportCode: string;
  itemTitle: string;
  itemNotes: string;
  quantity: number;
  estWeightKg: number;
  currencyCode: CurrencyCode;
  foreignPrice: number;
  exchangeRateIdr: number;
  itemSubtotalIdr: number;
  jastipFeeIdr: number;
  escrowFeeIdr: number;
  domesticShippingIdr: number;
  totalIdr: number;
  paymentPlan: PaymentPlan;
  paidAmountIdr: number;
  remainingAmountIdr: number;
  dp50AmountIdr: number;
  status: OrderStatus;
  escrowStatus: EscrowStatus;
  paymentMethod: string;
  receiptImageUrl: string;
  actualForeignPrice: number | null;
  domesticCourier: string;
  trackingNumber: string;
  shippingAddress: string;
  createdAt: string;
  updatedAt: string;
  events: OrderEvent[];
}
