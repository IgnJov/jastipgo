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

export type GranularOrderStage =
  | 'all'
  | 'confirm'
  | 'purchasing'
  | 'ready_ship'
  | 'waiting'
  | 'disputed'
  | 'done';

export type StudioOrderSort = 'action_first' | 'newest' | 'client_asc' | 'value_desc';

export interface ClientBundle {
  key: string;
  tripId: number | null;
  trip: Trip | null;
  tripLabel: string;
  routeLabel: string;
  fulfillmentMode: FulfillmentMode | 'custom';
  clientId: number;
  clientName: string;
  clientCity: string;
  shippingAddress: string;
  orders: Order[];
  totalIdr: number;
  totalWeightKg: number;
  readyToShipOrders: Order[];
  needsConfirmOrders: Order[];
}

export interface ShoppingItemSummary {
  key: string;
  tripId: number | null;
  tripLabel: string;
  routeLabel: string;
  itemTitle: string;
  currencyCode: string;
  unitForeignPrice: number;
  orders: Order[];
  totalQty: number;
  unboughtQty: number;
  unboughtOrders: Order[];
  lockedOrders: Order[];
  totalForeignSpend: number;
  totalWeightKg: number;
}

export function getOrderStage(order: Order): Exclude<GranularOrderStage, 'all'> {
  if (order.status === 'DISPUTED') return 'disputed';
  if (order.status === 'COMPLETED' || order.status === 'CANCELLED') return 'done';
  if (order.status === 'PENDING_CONFIRMATION') return 'confirm';
  if (order.status === 'PURCHASING' && hasPendingStoreProposal(order)) return 'waiting';
  if (isOrderReadyToShip(order)) return 'ready_ship';
  if (order.status === 'PURCHASING') return 'purchasing';
  return 'waiting';
}

function getStagePriority(stage: Exclude<GranularOrderStage, 'all'>): number {
  const order: Record<Exclude<GranularOrderStage, 'all'>, number> = {
    disputed: 0,
    confirm: 1,
    ready_ship: 2,
    purchasing: 3,
    waiting: 4,
    done: 5,
  };
  return order[stage] ?? 9;
}

export function getOrderStageCounts(orders: Order[]): Record<GranularOrderStage, number> {
  const counts: Record<GranularOrderStage, number> = {
    all: orders.length,
    confirm: 0,
    purchasing: 0,
    ready_ship: 0,
    waiting: 0,
    disputed: 0,
    done: 0,
  };
  for (const o of orders) {
    counts[getOrderStage(o)] += 1;
  }
  return counts;
}

export function filterAndSortStudioOrders(
  orders: Order[],
  opts: {
    tripFilter: string;
    stage: GranularOrderStage;
    search: string;
    sort: StudioOrderSort;
  },
): Order[] {
  const q = opts.search.trim().toLowerCase();
  const filtered = orders.filter((o) => {
    if (opts.tripFilter !== 'all') {
      if (opts.tripFilter === 'custom') {
        if (o.tripId != null) return false;
      } else if (String(o.tripId) !== opts.tripFilter) {
        return false;
      }
    }
    if (opts.stage !== 'all' && getOrderStage(o) !== opts.stage) return false;
    if (q) {
      const hay = `${o.orderCode} ${o.clientName} ${o.clientCity} ${o.itemTitle} ${o.shippingAddress}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (opts.sort === 'action_first') {
      const pa = getStagePriority(getOrderStage(a));
      const pb = getStagePriority(getOrderStage(b));
      if (pa !== pb) return pa - pb;
      return b.id - a.id;
    }
    if (opts.sort === 'newest') return b.id - a.id;
    if (opts.sort === 'client_asc') return a.clientName.localeCompare(b.clientName);
    if (opts.sort === 'value_desc') return b.totalIdr - a.totalIdr;
    return 0;
  });
}

export function buildClientBundles(orders: Order[], trips: Trip[]): ClientBundle[] {
  const tripMap = new Map<number, Trip>(trips.map((t) => [t.id, t]));
  const map = new Map<string, ClientBundle>();

  for (const o of orders) {
    const trip = o.tripId != null ? tripMap.get(o.tripId) ?? null : null;
    const tripKey = trip ? `trip-${trip.id}` : 'custom';
    const key = `${tripKey}:${o.clientId}`;

    let bundle = map.get(key);
    if (!bundle) {
      const tripLabel = trip
        ? trip.title || `${trip.destinationCity} (${trip.airportCode})`
        : 'Pesanan Custom (Papan Titip Barang)';
      const routeLabel = trip
        ? trip.fulfillmentMode === 'ready_indo'
          ? `${trip.originCity} · Ready Indo`
          : `${trip.airportCode || trip.destinationCity} → CGK`
        : 'Custom Request';
      bundle = {
        key,
        tripId: trip ? trip.id : null,
        trip,
        tripLabel,
        routeLabel,
        fulfillmentMode: trip ? trip.fulfillmentMode : 'custom',
        clientId: o.clientId,
        clientName: o.clientName,
        clientCity: o.clientCity,
        shippingAddress: o.shippingAddress,
        orders: [],
        totalIdr: 0,
        totalWeightKg: 0,
        readyToShipOrders: [],
        needsConfirmOrders: [],
      };
      map.set(key, bundle);
    }

    bundle.orders.push(o);
    bundle.totalIdr += o.totalIdr;
    bundle.totalWeightKg = Number((bundle.totalWeightKg + o.estWeightKg).toFixed(2));
    if (isOrderReadyToShip(o)) bundle.readyToShipOrders.push(o);
    if (o.status === 'PENDING_CONFIRMATION') bundle.needsConfirmOrders.push(o);
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.readyToShipOrders.length !== a.readyToShipOrders.length) {
      return b.readyToShipOrders.length - a.readyToShipOrders.length;
    }
    if (b.needsConfirmOrders.length !== a.needsConfirmOrders.length) {
      return b.needsConfirmOrders.length - a.needsConfirmOrders.length;
    }
    return b.totalIdr - a.totalIdr;
  });
}

export function buildShoppingItems(orders: Order[], trips: Trip[]): ShoppingItemSummary[] {
  const tripMap = new Map<number, Trip>(trips.map((t) => [t.id, t]));
  const map = new Map<string, ShoppingItemSummary>();

  for (const o of orders) {
    const trip = o.tripId != null ? tripMap.get(o.tripId) ?? null : null;
    const tripKey = trip ? `trip-${trip.id}` : 'custom';
    const key = `${tripKey}:${o.itemTitle.trim().toLowerCase()}`;

    let item = map.get(key);
    if (!item) {
      const tripLabel = trip
        ? trip.title || `${trip.destinationCity} (${trip.airportCode})`
        : 'Pesanan Custom';
      const routeLabel = trip
        ? trip.fulfillmentMode === 'ready_indo'
          ? trip.originCity
          : `${trip.airportCode || trip.destinationCity} → CGK`
        : 'Custom';
      item = {
        key,
        tripId: trip ? trip.id : null,
        tripLabel,
        routeLabel,
        itemTitle: o.itemTitle,
        currencyCode: o.currencyCode || 'IDR',
        unitForeignPrice: o.foreignPrice,
        orders: [],
        totalQty: 0,
        unboughtQty: 0,
        unboughtOrders: [],
        lockedOrders: [],
        totalForeignSpend: 0,
        totalWeightKg: 0,
      };
      map.set(key, item);
    }

    item.orders.push(o);
    item.totalQty += o.quantity;
    item.totalForeignSpend += o.foreignPrice * o.quantity;
    item.totalWeightKg = Number((item.totalWeightKg + o.estWeightKg).toFixed(2));
    if (o.status === 'PURCHASING' && !isOrderReadyToShip(o)) {
      if (hasPendingStoreProposal(o)) item.lockedOrders.push(o);
      else {
        item.unboughtQty += o.quantity;
        item.unboughtOrders.push(o);
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => b.unboughtQty - a.unboughtQty || b.totalQty - a.totalQty,
  );
}

