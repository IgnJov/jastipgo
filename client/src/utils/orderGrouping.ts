import type { FulfillmentMode, Order, Trip } from '../types';

export type StudioOrderFilter = 'all' | 'action' | 'waiting' | 'done';

export interface PenitipOrderGroup {
  clientId: number;
  clientName: string;
  clientCity: string;
  orders: Order[];
  totalIdr: number;
  totalWeightKg: number;
  readyToShipOrders: Order[];
  needsActionCount: number;
  defaultExpanded: boolean;
}

export interface JastipOrderGroup {
  key: string;
  tripId: number | null;
  trip: Trip | null;
  title: string;
  subtitle: string;
  fulfillmentMode: FulfillmentMode | 'custom';
  penitipGroups: PenitipOrderGroup[];
  orderCount: number;
  totalIdr: number;
  needsActionCount: number;
  hasActiveOrders: boolean;
  defaultExpanded: boolean;
}

export function hasPendingStoreProposal(order: Order): boolean {
  return Boolean(order.proposals?.some((p) => p.status === 'pending'));
}

export function isOrderReadyToShip(order: Order): boolean {
  if (hasPendingStoreProposal(order)) {
    return false;
  }
  const waitingForDpSettlement =
    order.remainingAmountIdr > 0 || order.escrowStatus === 'DP_HELD';
  if (waitingForDpSettlement || order.escrowStatus !== 'HELD') {
    return false;
  }
  if (order.fulfillmentMode === 'ready_indo') {
    return order.status === 'PURCHASING';
  }
  return order.status === 'IN_TRANSIT';
}

export function classifyOrderFilter(order: Order): Exclude<StudioOrderFilter, 'all'> {
  if (order.status === 'PURCHASING' && hasPendingStoreProposal(order)) {
    return 'waiting';
  }
  if (
    order.status === 'PENDING_CONFIRMATION' ||
    order.status === 'PURCHASING' ||
    order.status === 'DISPUTED' ||
    isOrderReadyToShip(order)
  ) {
    return 'action';
  }
  if (order.status === 'COMPLETED' || order.status === 'CANCELLED') {
    return 'done';
  }
  return 'waiting';
}

export function groupOrdersByJastipAndPenitip(
  orders: Order[],
  trips: Trip[],
  filter: StudioOrderFilter = 'all',
): JastipOrderGroup[] {
  const tripMap = new Map<number, Trip>(trips.map((t) => [t.id, t]));
  const filteredOrders =
    filter === 'all'
      ? orders
      : orders.filter((order) => classifyOrderFilter(order) === filter);

  const outerBuckets = new Map<
    string,
    {
      trip: Trip | null;
      orders: Order[];
    }
  >();

  for (const order of filteredOrders) {
    const trip = order.tripId != null ? tripMap.get(order.tripId) ?? null : null;
    const key = trip ? `trip-${trip.id}` : 'custom';
    const existing = outerBuckets.get(key);
    if (existing) {
      existing.orders.push(order);
    } else {
      outerBuckets.set(key, { trip, orders: [order] });
    }
  }

  const groups: JastipOrderGroup[] = [];

  for (const [key, bucket] of outerBuckets.entries()) {
    const { trip, orders: groupOrders } = bucket;

    const penitipBuckets = new Map<number, Order[]>();
    for (const order of groupOrders) {
      const list = penitipBuckets.get(order.clientId);
      if (list) {
        list.push(order);
      } else {
        penitipBuckets.set(order.clientId, [order]);
      }
    }

    const penitipGroups: PenitipOrderGroup[] = [];
    for (const [clientId, clientOrders] of penitipBuckets.entries()) {
      const first = clientOrders[0];
      const totalIdr = clientOrders.reduce((sum, o) => sum + o.totalIdr, 0);
      const totalWeightKg = clientOrders.reduce((sum, o) => sum + o.estWeightKg, 0);
      const readyToShipOrders = clientOrders.filter(isOrderReadyToShip);
      const needsActionCount = clientOrders.filter(
        (o) => classifyOrderFilter(o) === 'action',
      ).length;
      const defaultExpanded = clientOrders.some(
        (o) => classifyOrderFilter(o) !== 'done',
      );

      penitipGroups.push({
        clientId,
        clientName: first.clientName,
        clientCity: first.clientCity,
        orders: clientOrders,
        totalIdr,
        totalWeightKg,
        readyToShipOrders,
        needsActionCount,
        defaultExpanded,
      });
    }

    penitipGroups.sort((a, b) => {
      if (b.readyToShipOrders.length !== a.readyToShipOrders.length) {
        return b.readyToShipOrders.length - a.readyToShipOrders.length;
      }
      if (b.needsActionCount !== a.needsActionCount) {
        return b.needsActionCount - a.needsActionCount;
      }
      return a.clientName.localeCompare(b.clientName);
    });

    const totalIdr = groupOrders.reduce((sum, o) => sum + o.totalIdr, 0);
    const needsActionCount = groupOrders.filter(
      (o) => classifyOrderFilter(o) === 'action',
    ).length;
    const hasActiveOrders = groupOrders.some(
      (o) => classifyOrderFilter(o) !== 'done',
    );

    const title = trip
      ? trip.title || `${trip.destinationCity} (${trip.airportCode})`
      : 'Pesanan Custom (Papan Titip Barang)';

    const subtitle = trip
      ? trip.fulfillmentMode === 'ready_indo'
        ? `${trip.originCity} · Ready Indo`
        : `${trip.destinationCity} (${trip.airportCode}) → ${trip.originCity}`
      : 'Penawaran langsung dari Papan Titip Barang';

    groups.push({
      key,
      tripId: trip ? trip.id : null,
      trip,
      title,
      subtitle,
      fulfillmentMode: trip ? trip.fulfillmentMode : 'custom',
      penitipGroups,
      orderCount: groupOrders.length,
      totalIdr,
      needsActionCount,
      hasActiveOrders,
      defaultExpanded: hasActiveOrders,
    });
  }

  groups.sort((a, b) => {
    if (a.hasActiveOrders !== b.hasActiveOrders) {
      return a.hasActiveOrders ? -1 : 1;
    }
    if (b.needsActionCount !== a.needsActionCount) {
      return b.needsActionCount - a.needsActionCount;
    }
    if (a.tripId === null && b.tripId !== null) return 1;
    if (b.tripId === null && a.tripId !== null) return -1;
    return a.title.localeCompare(b.title);
  });

  return groups;
}
