import { Router } from 'express';
import type { Db } from '../db/connection.js';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth.js';
import {
  calculateOrderEstimate,
  type CurrencyCode,
  type FulfillmentMode,
} from '../domain/pricing.js';
import {
  transitionOrder,
  type EscrowStatus,
  type OrderSnapshot,
  type OrderStatus,
  type PaymentPlan,
} from '../domain/orderStateMachine.js';
import { validateImageDataUrl, validateOptionalImageUrl } from '../utils/imageValidation.js';

async function generateOrderCode(db: Db): Promise<string> {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const countRes = await db.query<{ cnt: string | number }>('SELECT COUNT(*) AS cnt FROM orders');
  const seq = String(Number(countRes.rows[0]?.cnt ?? 0) + 1).padStart(4, '0');
  const suffix = Math.floor(10 + Math.random() * 89);
  return `JG-${ym}-${seq}${suffix}`;
}

async function serializeOrdersBatch(db: Db, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return [];

  const orderIds = Array.from(new Set(rows.map((r) => Number(r.id))));
  const orderPlaceholders = orderIds.map((_, i) => `$${i + 1}`).join(', ');
  const [eventsRes, proposalsRes, disputesRes, reviewsRes] = await Promise.all([
    db.query(
      `SELECT * FROM order_events WHERE order_id IN (${orderPlaceholders}) ORDER BY id ASC`,
      orderIds,
    ),
    db.query(
      `SELECT * FROM order_proposals WHERE order_id IN (${orderPlaceholders}) ORDER BY id DESC`,
      orderIds,
    ),
    db.query(
      `SELECT * FROM order_disputes WHERE order_id IN (${orderPlaceholders}) ORDER BY id DESC`,
      orderIds,
    ),
    db.query(`SELECT * FROM reviews WHERE order_id IN (${orderPlaceholders})`, orderIds),
  ]);

  const eventsByOrder = new Map<number, Record<string, unknown>[]>();
  for (const ev of eventsRes.rows) {
    const oid = Number(ev.order_id);
    const list = eventsByOrder.get(oid);
    if (list) list.push(ev);
    else eventsByOrder.set(oid, [ev]);
  }

  const proposalsByOrder = new Map<number, Record<string, unknown>[]>();
  for (const p of proposalsRes.rows) {
    const oid = Number(p.order_id);
    const list = proposalsByOrder.get(oid);
    if (list) list.push(p);
    else proposalsByOrder.set(oid, [p]);
  }

  const disputeByOrder = new Map<number, Record<string, unknown>>();
  for (const d of disputesRes.rows) {
    const oid = Number(d.order_id);
    if (!disputeByOrder.has(oid)) disputeByOrder.set(oid, d);
  }

  const reviewByOrder = new Map<number, Record<string, unknown>>();
  for (const r of reviewsRes.rows) {
    const oid = Number(r.order_id);
    if (!reviewByOrder.has(oid)) reviewByOrder.set(oid, r);
  }

  return rows.map((row) => {
    const orderId = Number(row.id);
    const dRow = disputeByOrder.get(orderId);
    const rRow = reviewByOrder.get(orderId);

    return {
      id: orderId,
      orderCode: String(row.order_code),
      fulfillmentMode: row.fulfillment_mode as FulfillmentMode,
      clientId: Number(row.client_id),
      clientName: String(row.client_name || ''),
      clientCity: String(row.client_city || ''),
      jastiperId: Number(row.jastiper_id),
      jastiperName: String(row.jastiper_name || ''),
      jastiperVerified: Boolean(row.jastiper_verified),
      tripId: row.trip_id ? Number(row.trip_id) : null,
      catalogItemId: row.catalog_item_id ? Number(row.catalog_item_id) : null,
      checkoutGroupId: String(row.checkout_group_id || ''),
      destinationCountry: String(row.destination_country || (row.fulfillment_mode === 'ready_indo' ? 'Indonesia' : '')),
      destinationCity: String(row.destination_city || ''),
      airportCode: String(row.airport_code || ''),
      itemTitle: String(row.item_title),
      itemNotes: String(row.item_notes || ''),
      quantity: Number(row.quantity),
      estWeightKg: Number(row.est_weight_kg),
      currencyCode: row.currency_code as CurrencyCode,
      foreignPrice: Number(row.foreign_price),
      exchangeRateIdr: Number(row.exchange_rate_idr),
      itemSubtotalIdr: Number(row.item_subtotal_idr),
      jastipFeeIdr: Number(row.jastip_fee_idr),
      escrowFeeIdr: Number(row.escrow_fee_idr),
      domesticShippingIdr: Number(row.domestic_shipping_idr),
      totalIdr: Number(row.total_idr),
      paymentPlan: row.payment_plan as PaymentPlan,
      paidAmountIdr: Number(row.paid_amount_idr),
      remainingAmountIdr: Number(row.remaining_amount_idr),
      dp50AmountIdr: Math.ceil(Number(row.total_idr) / 2),
      status: row.status as OrderStatus,
      escrowStatus: row.escrow_status as EscrowStatus,
      paymentMethod: String(row.payment_method || ''),
      receiptImageUrl: String(row.receipt_image_url || ''),
      actualForeignPrice: row.actual_foreign_price !== null && row.actual_foreign_price !== undefined ? Number(row.actual_foreign_price) : null,
      domesticCourier: String(row.domestic_courier || ''),
      trackingNumber: String(row.tracking_number || ''),
      shippingAddress: String(row.shipping_address || ''),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      events: (eventsByOrder.get(orderId) ?? []).map((ev) => ({
        id: Number(ev.id),
        actorRole: String(ev.actor_role),
        eventType: String(ev.event_type),
        note: String(ev.note || ''),
        createdAt: String(ev.created_at),
      })),
      proposals: (proposalsByOrder.get(orderId) ?? []).map((p) => ({
        id: Number(p.id),
        orderId: Number(p.order_id),
        proposalType: String(p.proposal_type),
        proposedTitle: String(p.proposed_title || ''),
        proposedForeignPrice:
          p.proposed_foreign_price !== null && p.proposed_foreign_price !== undefined
            ? Number(p.proposed_foreign_price)
            : null,
        reason: String(p.reason || ''),
        photoUrl: String(p.photo_url || ''),
        status: String(p.status),
        createdAt: String(p.created_at),
        resolvedAt: p.resolved_at ? String(p.resolved_at) : null,
      })),
      dispute: dRow
        ? {
            id: Number(dRow.id),
            orderId: Number(dRow.order_id),
            openedById: Number(dRow.opened_by_id),
            category: String(dRow.category),
            description: String(dRow.description),
            evidenceImageUrl: String(dRow.evidence_image_url || ''),
            jastiperResponse: String(dRow.jastiper_response || ''),
            resolution: String(dRow.resolution),
            createdAt: String(dRow.created_at),
            resolvedAt: dRow.resolved_at ? String(dRow.resolved_at) : null,
          }
        : null,
      review: rRow
        ? {
            id: Number(rRow.id),
            orderId: Number(rRow.order_id),
            tripId: rRow.trip_id ? Number(rRow.trip_id) : null,
            clientId: Number(rRow.client_id),
            jastiperId: Number(rRow.jastiper_id),
            rating: Number(rRow.rating),
            comment: String(rRow.comment || ''),
            tags: String(rRow.tags || ''),
            createdAt: String(rRow.created_at),
          }
        : null,
    };
  });
}

async function serializeOrder(db: Db, row: Record<string, unknown>) {
  const [serialized] = await serializeOrdersBatch(db, [row]);
  return serialized;
}

async function getOrderWithJoins(db: Db, orderId: number): Promise<Record<string, unknown> | undefined> {
  const res = await db.query(
    `SELECT o.*,
            c.name AS client_name, c.city AS client_city,
            j.name AS jastiper_name, j.verified AS jastiper_verified,
            t.destination_country, t.destination_city, t.airport_code
     FROM orders o
     JOIN users c ON c.id = o.client_id
     JOIN users j ON j.id = o.jastiper_id
     LEFT JOIN trips t ON t.id = o.trip_id
     WHERE o.id = $1`,
    [orderId],
  );
  return res.rows[0];
}

function toSnapshot(row: Record<string, unknown>): OrderSnapshot {
  return {
    fulfillmentMode: row.fulfillment_mode as FulfillmentMode,
    status: row.status as OrderStatus,
    escrowStatus: row.escrow_status as EscrowStatus,
    totalIdr: Number(row.total_idr),
    paidAmountIdr: Number(row.paid_amount_idr),
    remainingAmountIdr: Number(row.remaining_amount_idr),
    paymentPlan: row.payment_plan as PaymentPlan,
  };
}

export function createOrdersRouter(db: Db): Router {
  const router = Router();

  router.get('/', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.user!;
    const result = await db.query(
      `SELECT o.*,
              c.name AS client_name, c.city AS client_city,
              j.name AS jastiper_name, j.verified AS jastiper_verified,
              t.destination_country, t.destination_city, t.airport_code
       FROM orders o
       JOIN users c ON c.id = o.client_id
       JOIN users j ON j.id = o.jastiper_id
       LEFT JOIN trips t ON t.id = o.trip_id
       WHERE o.client_id = $1 OR o.jastiper_id = $2
       ORDER BY o.updated_at DESC, o.id DESC`,
      [user.id, user.id],
    );

    const orders = await serializeOrdersBatch(db, result.rows);
    res.json({ orders });
  });

  router.post('/batch', requireRole('client'), async (req: AuthedRequest, res) => {
    const user = req.user!;
    const body = req.body ?? {};
    const tripId = Number(body.tripId);
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Keranjang masih kosong. Tambahkan minimal 1 barang.' });
      return;
    }

    const tripRes = await db.query('SELECT * FROM trips WHERE id = $1', [tripId]);
    const trip = tripRes.rows[0];
    if (!trip) {
      res.status(404).json({ error: 'Listing jastip tidak ditemukan.' });
      return;
    }
    if (trip.status !== 'open') {
      res.status(400).json({ error: 'Open PO / listing ini sudah ditutup.' });
      return;
    }

    const allowCustomItems =
      trip.allow_custom_items === undefined || trip.allow_custom_items === null
        ? true
        : Boolean(Number(trip.allow_custom_items));
    const shippingAddress = String(body.shippingAddress || `${user.city || 'Jakarta'}, Indonesia`).trim();
    const domesticShippingIdr = Math.max(0, Math.round(Number(body.domesticShippingIdr ?? 22000)));
    const mode = trip.fulfillment_mode as FulfillmentMode;

    const resolvedItems: Array<{
      catalogItemId: number | null;
      itemTitle: string;
      itemNotes: string;
      quantity: number;
      estWeightKg: number;
      foreignPrice: number;
    }> = [];
    const requestedStockByCatalog = new Map<number, number>();
    let totalBatchKg = 0;

    for (const raw of rawItems) {
      const quantity = Math.max(1, Math.floor(Number(raw?.quantity || 1)));
      let itemTitle = String(raw?.itemTitle || '').trim();
      let estWeightKg = Math.max(0.1, Number(raw?.estWeightKg || 0.5));
      let foreignPrice = Math.max(1, Number(raw?.foreignPrice || 0));
      let catalogItemId: number | null = null;

      if (raw?.catalogItemId !== undefined && raw?.catalogItemId !== null && raw?.catalogItemId !== '') {
        const parsedCatalogId = Number(raw.catalogItemId);
        const catalogRes = await db.query(
          'SELECT * FROM trip_catalog_items WHERE id = $1 AND trip_id = $2',
          [parsedCatalogId, tripId],
        );
        const catalogItem = catalogRes.rows[0];
        if (!catalogItem) {
          res.status(404).json({ error: 'Item katalog tidak ditemukan pada listing ini.' });
          return;
        }
        const prevRequested = requestedStockByCatalog.get(parsedCatalogId) ?? 0;
        const nextRequested = prevRequested + quantity;
        const availableStock = Number(catalogItem.stock_qty);
        if (availableStock < nextRequested) {
          res.status(400).json({
            error:
              availableStock <= 0
                ? `Stok ${catalogItem.title} sudah habis.`
                : `Stok ${catalogItem.title} tidak mencukupi (tersisa ${availableStock}).`,
          });
          return;
        }
        requestedStockByCatalog.set(parsedCatalogId, nextRequested);
        catalogItemId = parsedCatalogId;
        itemTitle = String(catalogItem.title);
        foreignPrice = Number(catalogItem.foreign_price);
        estWeightKg = Math.max(0.1, Number(catalogItem.est_weight_kg));
      } else if (!allowCustomItems) {
        res.status(400).json({
          error: 'Listing ini hanya menerima pesanan dari Etalase Jastiper. Silakan pilih produk dari katalog.',
        });
        return;
      }

      if (!itemTitle || foreignPrice <= 0) {
        res.status(400).json({ error: 'Nama barang dan perkiraan harga wajib diisi.' });
        return;
      }

      totalBatchKg += estWeightKg * quantity;
      resolvedItems.push({
        catalogItemId,
        itemTitle,
        itemNotes: String(raw?.itemNotes || ''),
        quantity,
        estWeightKg,
        foreignPrice,
      });
    }

    const remainingKg = Number(trip.baggage_total_kg) - Number(trip.baggage_used_kg);
    if (Number(totalBatchKg.toFixed(2)) > remainingKg + 0.001) {
      res.status(400).json({
        error: `Total berat keranjang (${totalBatchKg.toFixed(1)} kg) melebihi sisa bagasi (${remainingKg.toFixed(1)} kg).`,
      });
      return;
    }

    const checkoutGroupId = `CHK-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
    const createdOrders = [];

    for (let i = 0; i < resolvedItems.length; i++) {
      const item = resolvedItems[i];
      const itemDomesticShipping = i === 0 ? domesticShippingIdr : 0;
      const estimate = calculateOrderEstimate({
        fulfillmentMode: mode,
        currencyCode: trip.currency_code as CurrencyCode,
        foreignPrice: item.foreignPrice,
        quantity: item.quantity,
        weightKg: item.estWeightKg,
        exchangeRateIdr: Number(trip.exchange_rate_idr),
        feeType: trip.fee_type as 'flat' | 'percent' | 'per_kg',
        feeValue: Number(trip.fee_value),
        domesticShippingIdr: itemDomesticShipping,
      });

      const orderCode = await generateOrderCode(db);
      const inserted = await db.query<{ id: number }>(
        `INSERT INTO orders (
          order_code, fulfillment_mode, client_id, jastiper_id, trip_id, catalog_item_id,
          item_title, item_notes, quantity, est_weight_kg, currency_code, foreign_price,
          exchange_rate_idr, item_subtotal_idr, jastip_fee_idr, escrow_fee_idr,
          domestic_shipping_idr, total_idr, payment_plan, paid_amount_idr, remaining_amount_idr,
          status, escrow_status, shipping_address, checkout_group_id
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,'full',0,$19,'PENDING_CONFIRMATION','UNPAID',$20,$21)
        RETURNING id`,
        [
          orderCode,
          mode,
          user.id,
          Number(trip.jastiper_id),
          tripId,
          item.catalogItemId,
          item.itemTitle,
          item.itemNotes,
          item.quantity,
          item.estWeightKg,
          estimate.currencyCode,
          item.foreignPrice,
          estimate.effectiveExchangeRateIdr,
          estimate.itemSubtotalIdr,
          estimate.jastipFeeIdr,
          estimate.escrowFeeIdr,
          estimate.domesticShippingIdr,
          estimate.totalIdr,
          estimate.totalIdr,
          shippingAddress,
          checkoutGroupId,
        ],
      );

      const orderId = Number(inserted.rows[0].id);
      await db.query(
        `INSERT INTO order_events (order_id, actor_role, event_type, note)
         VALUES ($1, 'client', 'ORDER_CREATED', $2)`,
        [
          orderId,
          `Titipan gabungan (${checkoutGroupId}) diajukan. Menunggu konfirmasi Jastiper.`,
        ],
      );

      const created = (await getOrderWithJoins(db, orderId))!;
      createdOrders.push(created);
    }

    const serialized = await serializeOrdersBatch(db, createdOrders);
    res.status(201).json({ checkoutGroupId, orders: serialized });
  });

  router.post('/', requireRole('client'), async (req: AuthedRequest, res) => {
    const user = req.user!;
    const body = req.body ?? {};
    const tripId = Number(body.tripId);
    const tripRes = await db.query('SELECT * FROM trips WHERE id = $1', [tripId]);
    const trip = tripRes.rows[0];

    if (!trip) {
      res.status(404).json({ error: 'Listing jastip tidak ditemukan.' });
      return;
    }
    if (trip.status !== 'open') {
      res.status(400).json({ error: 'Open PO / listing ini sudah ditutup.' });
      return;
    }

    let itemTitle = String(body.itemTitle || '').trim();
    const quantity = Math.max(1, Math.floor(Number(body.quantity || 1)));
    let estWeightKg = Math.max(0.1, Number(body.estWeightKg || 0.5));
    let foreignPrice = Math.max(1, Number(body.foreignPrice || 0));
    const shippingAddress = String(body.shippingAddress || `${user.city || 'Jakarta'}, Indonesia`).trim();
    const domesticShippingIdr = Math.max(0, Math.round(Number(body.domesticShippingIdr ?? 22000)));

    let catalogItemId: number | null = null;
    if (body.catalogItemId !== undefined && body.catalogItemId !== null && body.catalogItemId !== '') {
      const parsedCatalogId = Number(body.catalogItemId);
      const catalogRes = await db.query(
        'SELECT * FROM trip_catalog_items WHERE id = $1 AND trip_id = $2',
        [parsedCatalogId, tripId],
      );
      const catalogItem = catalogRes.rows[0];
      if (!catalogItem) {
        res.status(404).json({ error: 'Item katalog tidak ditemukan pada listing ini.' });
        return;
      }
      const availableStock = Number(catalogItem.stock_qty);
      if (availableStock < quantity) {
        res.status(400).json({
          error:
            availableStock <= 0
              ? 'Stok item katalog ini sudah habis.'
              : `Stok item katalog tidak mencukupi (tersisa ${availableStock}).`,
        });
        return;
      }
      catalogItemId = parsedCatalogId;
      itemTitle = String(catalogItem.title);
      foreignPrice = Number(catalogItem.foreign_price);
      estWeightKg = Math.max(0.1, Number(catalogItem.est_weight_kg));
    }

    const allowCustomItems =
      trip.allow_custom_items === undefined || trip.allow_custom_items === null
        ? true
        : Boolean(Number(trip.allow_custom_items));
    if (!allowCustomItems && catalogItemId === null) {
      res.status(400).json({
        error: 'Listing ini hanya menerima pesanan dari Etalase Jastiper. Silakan pilih produk dari katalog.',
      });
      return;
    }

    if (!itemTitle || foreignPrice <= 0) {
      res.status(400).json({ error: 'Nama barang dan perkiraan harga wajib diisi.' });
      return;
    }

    const totalRequestedKg = Number((estWeightKg * quantity).toFixed(2));
    const remainingKg = Number(trip.baggage_total_kg) - Number(trip.baggage_used_kg);
    if (totalRequestedKg > remainingKg + 0.001) {
      res.status(400).json({
        error: `Sisa slot bagasi tidak mencukupi (tersisa ${remainingKg.toFixed(1)} kg).`,
      });
      return;
    }

    const mode = trip.fulfillment_mode as FulfillmentMode;
    const estimate = calculateOrderEstimate({
      fulfillmentMode: mode,
      currencyCode: trip.currency_code as CurrencyCode,
      foreignPrice,
      quantity,
      weightKg: estWeightKg,
      exchangeRateIdr: Number(trip.exchange_rate_idr),
      feeType: trip.fee_type as 'flat' | 'percent' | 'per_kg',
      feeValue: Number(trip.fee_value),
      domesticShippingIdr,
    });

    const orderCode = await generateOrderCode(db);
    const inserted = await db.query<{ id: number }>(
      `INSERT INTO orders (
        order_code, fulfillment_mode, client_id, jastiper_id, trip_id, catalog_item_id,
        item_title, item_notes, quantity, est_weight_kg, currency_code, foreign_price,
        exchange_rate_idr, item_subtotal_idr, jastip_fee_idr, escrow_fee_idr,
        domestic_shipping_idr, total_idr, payment_plan, paid_amount_idr, remaining_amount_idr,
        status, escrow_status, shipping_address
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,'full',0,$19,'PENDING_CONFIRMATION','UNPAID',$20)
      RETURNING id`,
      [
        orderCode,
        mode,
        user.id,
        Number(trip.jastiper_id),
        tripId,
        catalogItemId,
        itemTitle,
        String(body.itemNotes || ''),
        quantity,
        estWeightKg,
        estimate.currencyCode,
        foreignPrice,
        estimate.effectiveExchangeRateIdr,
        estimate.itemSubtotalIdr,
        estimate.jastipFeeIdr,
        estimate.escrowFeeIdr,
        estimate.domesticShippingIdr,
        estimate.totalIdr,
        estimate.totalIdr,
        shippingAddress,
      ],
    );

    const orderId = Number(inserted.rows[0].id);
    await db.query(
      `INSERT INTO order_events (order_id, actor_role, event_type, note)
       VALUES ($1, 'client', 'ORDER_CREATED', $2)`,
      [
        orderId,
        `Titipan diajukan (${mode === 'ready_indo' ? 'Ready Indo' : 'PO Handcarry'}). Menunggu konfirmasi Jastiper.`,
      ],
    );

    const created = (await getOrderWithJoins(db, orderId))!;
    res.status(201).json({ order: await serializeOrder(db, created), estimate });
  });

  router.post('/bulk-confirm', requireRole('jastiper'), async (req: AuthedRequest, res) => {
    const rawIds: unknown[] = Array.isArray(req.body?.orderIds) ? req.body.orderIds : [];
    const orderIds = Array.from(
      new Set(rawIds.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0)),
    );
    if (orderIds.length === 0) {
      res.status(400).json({ error: 'Pilih minimal 1 pesanan untuk dikonfirmasi.' });
      return;
    }

    const idPlaceholders = orderIds.map((_, i) => `$${i + 1}`).join(', ');
    const rowsRes = await db.query(
      `SELECT o.*,
              c.name AS client_name, c.city AS client_city,
              j.name AS jastiper_name, j.verified AS jastiper_verified,
              t.destination_country, t.destination_city, t.airport_code
       FROM orders o
       JOIN users c ON c.id = o.client_id
       JOIN users j ON j.id = o.jastiper_id
       LEFT JOIN trips t ON t.id = o.trip_id
       WHERE o.id IN (${idPlaceholders})`,
      orderIds,
    );
    const rowById = new Map<number, Record<string, unknown>>(
      rowsRes.rows.map((r) => [Number(r.id), r]),
    );

    const succeededIds: number[] = [];
    const skipped: Array<{ orderId: number; orderCode: string; reason: string }> = [];

    for (const orderId of orderIds) {
      const row = rowById.get(orderId);
      if (!row) {
        skipped.push({ orderId, orderCode: `#${orderId}`, reason: 'Pesanan tidak ditemukan.' });
        continue;
      }
      const orderCode = String(row.order_code || `#${orderId}`);
      if (Number(row.jastiper_id) !== req.user!.id) {
        skipped.push({ orderId, orderCode, reason: 'Pesanan ini bukan milik Anda.' });
        continue;
      }
      try {
        const next = transitionOrder(toSnapshot(row), { type: 'CONFIRM', actorRole: 'jastiper' });
        if (next.quotaDelta === 'reserve' && row.trip_id) {
          const weightToReserve = Number(
            (Number(row.est_weight_kg) * Number(row.quantity)).toFixed(2),
          );
          await db.query('UPDATE trips SET baggage_used_kg = baggage_used_kg + $1 WHERE id = $2', [
            weightToReserve,
            Number(row.trip_id),
          ]);
        }
        await db.query('UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2', [
          next.nextStatus,
          orderId,
        ]);
        await db.query(
          `INSERT INTO order_events (order_id, actor_role, event_type, note)
           VALUES ($1, 'jastiper', 'CONFIRMED', 'Jastiper mengonfirmasi slot & harga (Konfirmasi Massal). Silakan bayar ke Rekber.')`,
          [orderId],
        );
        succeededIds.push(orderId);
      } catch (err) {
        skipped.push({ orderId, orderCode, reason: (err as Error).message });
      }
    }

    let succeeded: unknown[] = [];
    if (succeededIds.length > 0) {
      const okPlaceholders = succeededIds.map((_, i) => `$${i + 1}`).join(', ');
      const updatedRes = await db.query(
        `SELECT o.*,
                c.name AS client_name, c.city AS client_city,
                j.name AS jastiper_name, j.verified AS jastiper_verified,
                t.destination_country, t.destination_city, t.airport_code
         FROM orders o
         JOIN users c ON c.id = o.client_id
         JOIN users j ON j.id = o.jastiper_id
         LEFT JOIN trips t ON t.id = o.trip_id
         WHERE o.id IN (${okPlaceholders})`,
        succeededIds,
      );
      succeeded = await serializeOrdersBatch(db, updatedRes.rows);
    }

    res.json({ succeeded, skipped });
  });

  router.post('/bulk-receipt', requireRole('jastiper'), async (req: AuthedRequest, res) => {
    const rawIds: unknown[] = Array.isArray(req.body?.orderIds) ? req.body.orderIds : [];
    const orderIds = Array.from(
      new Set(rawIds.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0)),
    );
    const { imageDataUrl, note } = req.body ?? {};
    if (orderIds.length === 0) {
      res.status(400).json({ error: 'Pilih minimal 1 pesanan untuk unggah struk.' });
      return;
    }
    if (!imageDataUrl) {
      res.status(400).json({ error: 'Mohon unggah foto struk belanja atau foto barang.' });
      return;
    }

    let validatedDataUrl: string;
    try {
      validatedDataUrl = validateImageDataUrl(String(imageDataUrl));
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
      return;
    }

    const idPlaceholders = orderIds.map((_, i) => `$${i + 1}`).join(', ');
    const rowsRes = await db.query(
      `SELECT o.*,
              c.name AS client_name, c.city AS client_city,
              j.name AS jastiper_name, j.verified AS jastiper_verified,
              t.destination_country, t.destination_city, t.airport_code
       FROM orders o
       JOIN users c ON c.id = o.client_id
       JOIN users j ON j.id = o.jastiper_id
       LEFT JOIN trips t ON t.id = o.trip_id
       WHERE o.id IN (${idPlaceholders})`,
      orderIds,
    );
    const rowById = new Map<number, Record<string, unknown>>(
      rowsRes.rows.map((r) => [Number(r.id), r]),
    );

    const pendingPropsRes = await db.query(
      `SELECT DISTINCT order_id FROM order_proposals WHERE order_id IN (${idPlaceholders}) AND status = 'pending'`,
      orderIds,
    );
    const lockedOrderIds = new Set<number>(pendingPropsRes.rows.map((r) => Number(r.order_id)));

    const succeededIds: number[] = [];
    const skipped: Array<{ orderId: number; orderCode: string; reason: string }> = [];

    for (const orderId of orderIds) {
      const row = rowById.get(orderId);
      if (!row) {
        skipped.push({ orderId, orderCode: `#${orderId}`, reason: 'Pesanan tidak ditemukan.' });
        continue;
      }
      const orderCode = String(row.order_code || `#${orderId}`);
      if (Number(row.jastiper_id) !== req.user!.id) {
        skipped.push({ orderId, orderCode, reason: 'Pesanan ini bukan milik Anda.' });
        continue;
      }
      if (lockedOrderIds.has(orderId)) {
        skipped.push({
          orderId,
          orderCode,
          reason: 'Terkunci update kondisi toko yang menunggu respons Penitip.',
        });
        continue;
      }
      try {
        const next = transitionOrder(toSnapshot(row), {
          type: 'UPLOAD_RECEIPT',
          actorRole: 'jastiper',
        });
        const actualPrice = Number(row.foreign_price);
        const updatedReceipt = await db.query(
          `UPDATE orders
           SET status = $1, receipt_image_url = $2, actual_foreign_price = $3, updated_at = NOW()
           WHERE id = $4
             AND status = 'PURCHASING'
             AND NOT EXISTS (
               SELECT 1 FROM order_proposals WHERE order_id = $4 AND status = 'pending'
             )
           RETURNING id`,
          [next.nextStatus, validatedDataUrl, actualPrice, orderId],
        );
        if (updatedReceipt.rows.length === 0) {
          skipped.push({
            orderId,
            orderCode,
            reason: 'Terkunci atau status pesanan sudah berubah.',
          });
          continue;
        }
        const eventNote =
          row.fulfillment_mode === 'po_handcarry'
            ? `Struk belanja massal diunggah. Barang masuk tahap Dibawa Pulang (Handcarry). ${note ? String(note) : ''}`.trim()
            : `Foto barang / packing massal diunggah oleh Jastiper. ${note ? String(note) : ''}`.trim();
        await db.query(
          `INSERT INTO order_events (order_id, actor_role, event_type, note)
           VALUES ($1, 'jastiper', 'RECEIPT_UPLOADED', $2)`,
          [orderId, eventNote],
        );
        succeededIds.push(orderId);
      } catch (err) {
        skipped.push({ orderId, orderCode, reason: (err as Error).message });
      }
    }

    let succeeded: unknown[] = [];
    if (succeededIds.length > 0) {
      const okPlaceholders = succeededIds.map((_, i) => `$${i + 1}`).join(', ');
      const updatedRes = await db.query(
        `SELECT o.*,
                c.name AS client_name, c.city AS client_city,
                j.name AS jastiper_name, j.verified AS jastiper_verified,
                t.destination_country, t.destination_city, t.airport_code
         FROM orders o
         JOIN users c ON c.id = o.client_id
         JOIN users j ON j.id = o.jastiper_id
         LEFT JOIN trips t ON t.id = o.trip_id
         WHERE o.id IN (${okPlaceholders})`,
        succeededIds,
      );
      succeeded = await serializeOrdersBatch(db, updatedRes.rows);
    }

    res.json({ succeeded, skipped });
  });

  router.post('/:id/confirm', requireRole('jastiper'), async (req: AuthedRequest, res) => {
    const orderId = Number(req.params.id);
    const row = await getOrderWithJoins(db, orderId);
    if (!row) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    if (Number(row.jastiper_id) !== req.user!.id) {
      res.status(403).json({ error: 'Pesanan ini bukan milik Anda.' });
      return;
    }

    try {
      const next = transitionOrder(toSnapshot(row), { type: 'CONFIRM', actorRole: 'jastiper' });
      if (next.quotaDelta === 'reserve' && row.trip_id) {
        const weightToReserve = Number((Number(row.est_weight_kg) * Number(row.quantity)).toFixed(2));
        await db.query('UPDATE trips SET baggage_used_kg = baggage_used_kg + $1 WHERE id = $2', [
          weightToReserve,
          Number(row.trip_id),
        ]);
      }

      await db.query('UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2', [
        next.nextStatus,
        orderId,
      ]);
      await db.query(
        `INSERT INTO order_events (order_id, actor_role, event_type, note)
         VALUES ($1, 'jastiper', 'CONFIRMED', 'Jastiper mengonfirmasi slot & harga. Silakan bayar ke Rekber.')`,
        [orderId],
      );

      res.json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/:id/pay', requireRole('client'), async (req: AuthedRequest, res) => {
    const orderId = Number(req.params.id);
    const row = await getOrderWithJoins(db, orderId);
    if (!row) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    if (Number(row.client_id) !== req.user!.id) {
      res.status(403).json({ error: 'Anda tidak berhak membayar pesanan ini.' });
      return;
    }

    const paymentPlan: PaymentPlan = req.body?.paymentPlan === 'dp_50' ? 'dp_50' : 'full';
    const paymentMethod = String(req.body?.paymentMethod || 'QRIS');

    try {
      const next = transitionOrder(toSnapshot(row), {
        type: 'PAY',
        actorRole: 'client',
        paymentPlan,
      });

      if (row.catalog_item_id) {
        const catRes = await db.query<{ stock_qty: number | string }>(
          'SELECT stock_qty FROM trip_catalog_items WHERE id = $1',
          [Number(row.catalog_item_id)],
        );
        const currentStock = catRes.rows[0] ? Number(catRes.rows[0].stock_qty) : null;
        if (currentStock !== null && currentStock < Number(row.quantity)) {
          res.status(409).json({
            error: 'Maaf, stok item katalog ini sudah habis sebelum pembayaran dikonfirmasi.',
          });
          return;
        }
      }

      const paidUpdate = await db.query<{ id: number }>(
        `UPDATE orders
         SET status = $1, escrow_status = $2, payment_plan = $3, paid_amount_idr = $4, remaining_amount_idr = $5,
             payment_method = $6, updated_at = NOW()
         WHERE id = $7 AND status = 'AWAITING_PAYMENT'
         RETURNING id`,
        [
          next.nextStatus,
          next.nextEscrowStatus,
          next.nextPaymentPlan,
          next.paidAmountIdr,
          next.remainingAmountIdr,
          paymentMethod,
          orderId,
        ],
      );
      if (paidUpdate.rows.length === 0) {
        res.status(409).json({ error: 'Pembayaran untuk pesanan ini sudah diproses sebelumnya.' });
        return;
      }

      if (row.catalog_item_id) {
        const catRes = await db.query<{ stock_qty: number | string }>(
          'SELECT stock_qty FROM trip_catalog_items WHERE id = $1',
          [Number(row.catalog_item_id)],
        );
        const currentStock = catRes.rows[0] ? Number(catRes.rows[0].stock_qty) : null;
        if (currentStock !== null) {
          const nextStock = Math.max(0, currentStock - Number(row.quantity));
          await db.query(
            'UPDATE trip_catalog_items SET stock_qty = $1 WHERE id = $2',
            [nextStock, Number(row.catalog_item_id)],
          );
        }
      }

      const note =
        paymentPlan === 'dp_50'
          ? `DP 50% sebesar Rp ${next.paidAmountIdr.toLocaleString('id-ID')} ditahan aman di Rekber (${paymentMethod}).`
          : `Pembayaran Lunas 100% sebesar Rp ${next.paidAmountIdr.toLocaleString('id-ID')} ditahan aman di Rekber (${paymentMethod}).`;
      await db.query(
        `INSERT INTO order_events (order_id, actor_role, event_type, note)
         VALUES ($1, 'client', 'PAID_ESCROW', $2)`,
        [orderId, note],
      );

      res.json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/:id/settle', requireRole('client'), async (req: AuthedRequest, res) => {
    const orderId = Number(req.params.id);
    const row = await getOrderWithJoins(db, orderId);
    if (!row) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    if (Number(row.client_id) !== req.user!.id) {
      res.status(403).json({ error: 'Anda tidak berhak melunasi pesanan ini.' });
      return;
    }

    const paymentMethod = String(req.body?.paymentMethod || 'QRIS');
    const prevRemaining = Number(row.remaining_amount_idr);

    try {
      const next = transitionOrder(toSnapshot(row), { type: 'SETTLE_DP', actorRole: 'client' });
      await db.query(
        `UPDATE orders
         SET escrow_status = $1, paid_amount_idr = $2, remaining_amount_idr = $3, updated_at = NOW()
         WHERE id = $4`,
        [next.nextEscrowStatus, next.paidAmountIdr, next.remainingAmountIdr, orderId],
      );

      await db.query(
        `INSERT INTO order_events (order_id, actor_role, event_type, note)
         VALUES ($1, 'client', 'DP_SETTLED', $2)`,
        [
          orderId,
          `Pelunasan sisa 50% (Rp ${prevRemaining.toLocaleString('id-ID')}) diterima di Rekber (${paymentMethod}). Siap dikirim kurir lokal.`,
        ],
      );

      res.json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/:id/receipt', requireRole('jastiper'), async (req: AuthedRequest, res) => {
    const orderId = Number(req.params.id);
    const row = await getOrderWithJoins(db, orderId);
    if (!row) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    if (Number(row.jastiper_id) !== req.user!.id) {
      res.status(403).json({ error: 'Pesanan ini bukan milik Anda.' });
      return;
    }

    const { imageDataUrl, actualForeignPrice, note } = req.body ?? {};
    if (!imageDataUrl) {
      res.status(400).json({ error: 'Mohon unggah foto struk belanja atau foto barang.' });
      return;
    }

    const pendingProp = await db.query(
      `SELECT id FROM order_proposals WHERE order_id = $1 AND status = 'pending' LIMIT 1`,
      [orderId],
    );
    if (pendingProp.rows.length > 0) {
      res.status(409).json({
        error:
          'Upload struk terkunci sementara karena ada update kondisi toko yang menunggu respons Penitip.',
      });
      return;
    }

    try {
      const next = transitionOrder(toSnapshot(row), {
        type: 'UPLOAD_RECEIPT',
        actorRole: 'jastiper',
      });
      const validatedDataUrl = validateImageDataUrl(String(imageDataUrl));
      const actualPrice =
        actualForeignPrice !== undefined && actualForeignPrice !== ''
          ? Number(actualForeignPrice)
          : Number(row.foreign_price);

      const updatedReceipt = await db.query(
        `UPDATE orders
         SET status = $1, receipt_image_url = $2, actual_foreign_price = $3, updated_at = NOW()
         WHERE id = $4
           AND status = 'PURCHASING'
           AND NOT EXISTS (
             SELECT 1 FROM order_proposals WHERE order_id = $4 AND status = 'pending'
           )
         RETURNING id`,
        [next.nextStatus, validatedDataUrl, actualPrice, orderId],
      );
      if (updatedReceipt.rows.length === 0) {
        res.status(409).json({
          error:
            'Upload struk terkunci sementara karena ada update kondisi toko yang menunggu respons Penitip.',
        });
        return;
      }

      const eventNote =
        row.fulfillment_mode === 'po_handcarry'
          ? `Struk belanja diunggah. Barang masuk tahap Dibawa Pulang (Handcarry). ${note ? String(note) : ''}`.trim()
          : `Foto barang / packing diunggah oleh Jastiper. ${note ? String(note) : ''}`.trim();

      await db.query(
        `INSERT INTO order_events (order_id, actor_role, event_type, note)
         VALUES ($1, 'jastiper', 'RECEIPT_UPLOADED', $2)`,
        [orderId, eventNote],
      );

      res.json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/:id/ship', requireRole('jastiper'), async (req: AuthedRequest, res) => {
    const orderId = Number(req.params.id);
    const row = await getOrderWithJoins(db, orderId);
    if (!row) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    if (Number(row.jastiper_id) !== req.user!.id) {
      res.status(403).json({ error: 'Pesanan ini bukan milik Anda.' });
      return;
    }

    const domesticCourier = String(req.body?.domesticCourier || '').trim();
    const trackingNumber = String(req.body?.trackingNumber || '').trim();
    if (!domesticCourier || !trackingNumber) {
      res.status(400).json({ error: 'Nama kurir lokal dan nomor resi / info driver wajib diisi.' });
      return;
    }

    try {
      const next = transitionOrder(toSnapshot(row), { type: 'SHIP_LOCAL', actorRole: 'jastiper' });
      await db.query(
        `UPDATE orders
         SET status = $1, domestic_courier = $2, tracking_number = $3, updated_at = NOW()
         WHERE id = $4`,
        [next.nextStatus, domesticCourier, trackingNumber, orderId],
      );

      await db.query(
        `INSERT INTO order_events (order_id, actor_role, event_type, note)
         VALUES ($1, 'jastiper', 'SHIPPED_LOCAL', $2)`,
        [orderId, `Dikirim via ${domesticCourier} · Resi/Info: ${trackingNumber}`],
      );

      res.json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  async function restoreCatalogStockIfPaid(row: Record<string, unknown>) {
    if (row.catalog_item_id && (row.escrow_status === 'DP_HELD' || row.escrow_status === 'HELD')) {
      const catRes = await db.query<{ stock_qty: number | string }>(
        'SELECT stock_qty FROM trip_catalog_items WHERE id = $1',
        [Number(row.catalog_item_id)],
      );
      if (catRes.rows[0]) {
        const nextStock = Number(catRes.rows[0].stock_qty) + Number(row.quantity);
        await db.query('UPDATE trip_catalog_items SET stock_qty = $1 WHERE id = $2', [
          nextStock,
          Number(row.catalog_item_id),
        ]);
      }
    }
  }

  async function releaseTripBaggageQuota(row: Record<string, unknown>) {
    if (row.trip_id) {
      const weightToRelease = Number((Number(row.est_weight_kg) * Number(row.quantity)).toFixed(2));
      await db.query(
        `UPDATE trips
         SET baggage_used_kg = CASE WHEN baggage_used_kg - $1 < 0 THEN 0 ELSE baggage_used_kg - $1 END
         WHERE id = $2`,
        [weightToRelease, Number(row.trip_id)],
      );
    }
  }

  async function recalculateJastiperRating(jastiperId: number) {
    const avgRes = await db.query<{ avg_rating: number | string | null }>(
      'SELECT AVG(rating) AS avg_rating FROM reviews WHERE jastiper_id = $1',
      [jastiperId],
    );
    const avgRaw = avgRes.rows[0]?.avg_rating;
    if (avgRaw !== null && avgRaw !== undefined) {
      const rounded = Math.round(Number(avgRaw) * 100) / 100;
      await db.query('UPDATE users SET rating = $1 WHERE id = $2', [rounded, jastiperId]);
    }
  }

  router.post('/:id/complete', requireRole('client'), async (req: AuthedRequest, res) => {
    const orderId = Number(req.params.id);
    const row = await getOrderWithJoins(db, orderId);
    if (!row) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    if (Number(row.client_id) !== req.user!.id) {
      res.status(403).json({ error: 'Hanya Penitip yang dapat mengonfirmasi penerimaan barang.' });
      return;
    }

    try {
      const next = transitionOrder(toSnapshot(row), { type: 'COMPLETE', actorRole: 'client' });
      const updated = await db.query<{ id: number }>(
        `UPDATE orders
         SET status = $1, escrow_status = $2, updated_at = NOW()
         WHERE id = $3 AND status = $4 AND escrow_status = $5
         RETURNING id`,
        [next.nextStatus, next.nextEscrowStatus, orderId, String(row.status), String(row.escrow_status)],
      );
      if (updated.rows.length === 0) {
        res.status(409).json({ error: 'Status pesanan baru saja berubah. Silakan muat ulang.' });
        return;
      }

      if (next.creditJastiperIdr > 0) {
        await db.query(
          'UPDATE users SET wallet_balance_idr = wallet_balance_idr + $1, completed_trips = completed_trips + 1 WHERE id = $2',
          [next.creditJastiperIdr, Number(row.jastiper_id)],
        );
      }

      await db.query(
        `INSERT INTO order_events (order_id, actor_role, event_type, note)
         VALUES ($1, 'client', 'COMPLETED', $2)`,
        [
          orderId,
          `Barang dikonfirmasi diterima. Dana Rekber Rp ${next.creditJastiperIdr.toLocaleString('id-ID')} dicairkan ke saldo Jastiper.`,
        ],
      );

      res.json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/:id/cancel', requireAuth, async (req: AuthedRequest, res) => {
    const orderId = Number(req.params.id);
    const row = await getOrderWithJoins(db, orderId);
    if (!row) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    const isClient = Number(row.client_id) === req.user!.id;
    const isJastiper = Number(row.jastiper_id) === req.user!.id;
    if (!isClient && !isJastiper) {
      res.status(403).json({ error: 'Anda tidak memiliki akses pada pesanan ini.' });
      return;
    }

    const actorRole = isJastiper ? 'jastiper' : 'client';
    try {
      const next = transitionOrder(toSnapshot(row), { type: 'CANCEL', actorRole });
      const updated = await db.query<{ id: number }>(
        `UPDATE orders
         SET status = $1, escrow_status = $2, updated_at = NOW()
         WHERE id = $3 AND status = $4 AND escrow_status = $5
         RETURNING id`,
        [next.nextStatus, next.nextEscrowStatus, orderId, String(row.status), String(row.escrow_status)],
      );
      if (updated.rows.length === 0) {
        res.status(409).json({ error: 'Status pesanan baru saja berubah. Silakan muat ulang.' });
        return;
      }

      if (next.quotaDelta === 'release') {
        await releaseTripBaggageQuota(row);
      }
      await restoreCatalogStockIfPaid(row);

      const reason = String(req.body?.reason || 'Pesanan dibatalkan.');
      const refundNote =
        next.nextEscrowStatus === 'REFUNDED'
          ? ` Dana Rp ${Number(row.paid_amount_idr).toLocaleString('id-ID')} dikembalikan penuh ke Penitip.`
          : '';
      await db.query(
        `INSERT INTO order_events (order_id, actor_role, event_type, note)
         VALUES ($1, $2, 'CANCELLED', $3)`,
        [orderId, actorRole, `${reason}${refundNote}`],
      );

      res.json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Store-Reality Proposals: PRICE_CHANGE | SUBSTITUTE_ITEM | OUT_OF_STOCK
  router.post('/:id/proposals', requireRole('jastiper'), async (req: AuthedRequest, res) => {
    const orderId = Number(req.params.id);
    const row = await getOrderWithJoins(db, orderId);
    if (!row) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    if (Number(row.jastiper_id) !== req.user!.id) {
      res.status(403).json({ error: 'Pesanan ini bukan milik Anda.' });
      return;
    }
    if (row.status !== 'PURCHASING') {
      res.status(400).json({
        error: 'Usulan perubahan harga, pengganti, atau stok habis hanya dapat dikirim saat tahap belanja.',
      });
      return;
    }

    const body = req.body ?? {};
    const proposalType = String(body.proposalType || '');
    if (!['PRICE_CHANGE', 'SUBSTITUTE_ITEM', 'OUT_OF_STOCK'].includes(proposalType)) {
      res.status(400).json({ error: 'Tipe usulan tidak valid.' });
      return;
    }

    const proposedTitle = String(body.proposedTitle || '').trim();
    const proposedForeignPrice =
      body.proposedForeignPrice !== undefined && body.proposedForeignPrice !== null && body.proposedForeignPrice !== ''
        ? Number(body.proposedForeignPrice)
        : null;

    if (proposalType === 'PRICE_CHANGE' && (proposedForeignPrice === null || !Number.isFinite(proposedForeignPrice) || proposedForeignPrice <= 0)) {
      res.status(400).json({ error: 'Harga toko terbaru wajib diisi dan harus lebih dari 0.' });
      return;
    }
    if (proposalType === 'SUBSTITUTE_ITEM') {
      if (!proposedTitle) {
        res.status(400).json({ error: 'Nama barang pengganti wajib diisi.' });
        return;
      }
      if (proposedForeignPrice !== null && (!Number.isFinite(proposedForeignPrice) || proposedForeignPrice <= 0)) {
        res.status(400).json({ error: 'Harga barang pengganti tidak valid.' });
        return;
      }
    }

    let photoUrl = '';
    try {
      photoUrl = validateOptionalImageUrl(body.photoUrl, 'foto bukti toko');
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
      return;
    }

    const reason = String(body.reason || '').trim();

    // Prevent sending multiple concurrent pending store updates
    const existingPending = await db.query(
      `SELECT id FROM order_proposals WHERE order_id = $1 AND status = 'pending' LIMIT 1`,
      [orderId],
    );
    if (existingPending.rows.length > 0) {
      res.status(409).json({
        error:
          'Sudah ada update kondisi toko yang menunggu respons Penitip. Batalkan update sebelumnya terlebih dahulu jika ingin mengubahnya.',
      });
      return;
    }

    let inserted;
    try {
      inserted = await db.query<Record<string, unknown>>(
        `INSERT INTO order_proposals (order_id, proposal_type, proposed_title, proposed_foreign_price, reason, photo_url)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [orderId, proposalType, proposedTitle, proposedForeignPrice, reason, photoUrl],
      );
    } catch (err) {
      if ((err as { code?: string })?.code === '23505') {
        res.status(409).json({
          error:
            'Sudah ada update kondisi toko yang menunggu respons Penitip. Batalkan update sebelumnya terlebih dahulu jika ingin mengubahnya.',
        });
        return;
      }
      throw err;
    }

    const label =
      proposalType === 'OUT_OF_STOCK'
        ? 'Barang habis di toko — Jastiper mengusulkan pembatalan & refund penuh.'
        : proposalType === 'SUBSTITUTE_ITEM'
          ? `Jastiper mengusulkan barang pengganti: ${proposedTitle}.`
          : `Harga toko berubah menjadi ${proposedForeignPrice} ${row.currency_code}.`;

    await db.query(
      `INSERT INTO order_events (order_id, actor_role, event_type, note)
       VALUES ($1, 'jastiper', 'PROPOSAL_CREATED', $2)`,
      [orderId, `${label}${reason ? ` (${reason})` : ''}`],
    );

    const p = inserted.rows[0];
    res.status(201).json({
      proposal: {
        id: Number(p.id),
        orderId: Number(p.order_id),
        proposalType: String(p.proposal_type),
        proposedTitle: String(p.proposed_title || ''),
        proposedForeignPrice:
          p.proposed_foreign_price !== null && p.proposed_foreign_price !== undefined
            ? Number(p.proposed_foreign_price)
            : null,
        reason: String(p.reason || ''),
        photoUrl: String(p.photo_url || ''),
        status: String(p.status),
        createdAt: String(p.created_at),
        resolvedAt: null,
      },
      order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!),
    });
  });

  router.delete(
    '/:id/proposals/:proposalId',
    requireRole('jastiper'),
    async (req: AuthedRequest, res) => {
      const orderId = Number(req.params.id);
      const proposalId = Number(req.params.proposalId);
      const row = await getOrderWithJoins(db, orderId);
      if (!row) {
        res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        return;
      }
      if (Number(row.jastiper_id) !== req.user!.id) {
        res.status(403).json({ error: 'Pesanan ini bukan milik Anda.' });
        return;
      }

      const updated = await db.query<Record<string, unknown>>(
        `UPDATE order_proposals
         SET status = 'withdrawn', resolved_at = NOW()
         WHERE id = $1 AND order_id = $2 AND status = 'pending'
         RETURNING *`,
        [proposalId, orderId],
      );
      if (updated.rows.length === 0) {
        res.status(409).json({
          error: 'Update kondisi toko sudah tidak aktif atau sudah direspons Penitip.',
        });
        return;
      }

      await db.query(
        `INSERT INTO order_events (order_id, actor_role, event_type, note)
         VALUES ($1, 'jastiper', 'PROPOSAL_WITHDRAWN', $2)`,
        [orderId, 'Jastiper membatalkan usulan update kondisi toko.'],
      );

      res.json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
    },
  );

  router.post(
    '/:id/proposals/:proposalId/respond',
    requireRole('client'),
    async (req: AuthedRequest, res) => {
      const orderId = Number(req.params.id);
      const proposalId = Number(req.params.proposalId);
      const row = await getOrderWithJoins(db, orderId);
      if (!row) {
        res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        return;
      }
      if (Number(row.client_id) !== req.user!.id) {
        res.status(403).json({ error: 'Hanya Penitip yang dapat merespons usulan ini.' });
        return;
      }
      if (row.status !== 'PURCHASING') {
        res.status(400).json({
          error: 'Usulan hanya dapat ditanggapi saat pesanan masih dalam tahap belanja.',
        });
        return;
      }

      const propRes = await db.query(
        'SELECT * FROM order_proposals WHERE id = $1 AND order_id = $2',
        [proposalId, orderId],
      );
      const proposal = propRes.rows[0];
      if (!proposal) {
        res.status(404).json({ error: 'Usulan tidak ditemukan.' });
        return;
      }
      if (proposal.status !== 'pending') {
        res.status(400).json({ error: 'Usulan ini sudah ditindaklanjuti sebelumnya.' });
        return;
      }

      const decision = req.body?.decision === 'accept' ? 'accept' : 'decline';
      const claimed = await db.query(
        `UPDATE order_proposals
         SET status = $1, resolved_at = NOW()
         WHERE id = $2 AND order_id = $3 AND status = 'pending'
         RETURNING id`,
        [decision === 'accept' ? 'accepted' : 'declined', proposalId, orderId],
      );
      if (claimed.rows.length === 0) {
        res.status(409).json({ error: 'Usulan ini sudah ditindaklanjuti atau dibatalkan sebelumnya.' });
        return;
      }

      if (decision === 'decline') {
        await db.query(
          `INSERT INTO order_events (order_id, actor_role, event_type, note)
           VALUES ($1, 'client', 'PROPOSAL_DECLINED', 'Penitip menolak usulan perubahan dari toko.')`,
          [orderId],
        );
        res.json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
        return;
      }

      const pType = String(proposal.proposal_type);
      if (pType === 'OUT_OF_STOCK') {
        const nextEscrow =
          row.escrow_status === 'DP_HELD' || row.escrow_status === 'HELD' ? 'REFUNDED' : 'UNPAID';
        const updated = await db.query<{ id: number }>(
          `UPDATE orders
           SET status = 'CANCELLED', escrow_status = $1, updated_at = NOW()
           WHERE id = $2 AND status = 'PURCHASING' AND escrow_status = $3
           RETURNING id`,
          [nextEscrow, orderId, String(row.escrow_status)],
        );
        if (updated.rows.length === 0) {
          res.status(409).json({ error: 'Status pesanan baru saja berubah. Silakan muat ulang.' });
          return;
        }
        await releaseTripBaggageQuota(row);
        await restoreCatalogStockIfPaid(row);
        await db.query(
          `INSERT INTO order_events (order_id, actor_role, event_type, note)
           VALUES ($1, 'client', 'OUT_OF_STOCK_REFUND', 'Penitip menyetujui pembatalan barang habis. Dana Rekber dikembalikan penuh & stok dipulihkan.')`,
          [orderId],
        );
        res.json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
        return;
      }

      // PRICE_CHANGE or SUBSTITUTE_ITEM accepted -> recalculate order totals
      const tripRes = row.trip_id
        ? await db.query('SELECT * FROM trips WHERE id = $1', [Number(row.trip_id)])
        : { rows: [] as Record<string, unknown>[] };
      const tripRow = tripRes.rows[0];
      const nextForeignPrice =
        proposal.proposed_foreign_price !== null && proposal.proposed_foreign_price !== undefined
          ? Number(proposal.proposed_foreign_price)
          : Number(row.foreign_price);
      const nextTitle = String(proposal.proposed_title || '').trim() || String(row.item_title);

      const recalculated = calculateOrderEstimate({
        fulfillmentMode: row.fulfillment_mode as FulfillmentMode,
        currencyCode: row.currency_code as CurrencyCode,
        foreignPrice: nextForeignPrice,
        quantity: Number(row.quantity),
        weightKg: Number(row.est_weight_kg),
        exchangeRateIdr: Number(row.exchange_rate_idr),
        feeType: (tripRow?.fee_type as 'flat' | 'percent' | 'per_kg') || 'flat',
        feeValue: tripRow ? Number(tripRow.fee_value) : Number(row.jastip_fee_idr),
        domesticShippingIdr: Number(row.domestic_shipping_idr),
      });

      const paidAmount = Number(row.paid_amount_idr);
      const nextRemaining = Math.max(0, recalculated.totalIdr - paidAmount);
      const nextPaid = Math.min(paidAmount, recalculated.totalIdr);
      let nextEscrow = String(row.escrow_status);
      if (nextRemaining > 0 && row.escrow_status === 'HELD') {
        nextEscrow = 'DP_HELD';
      } else if (nextRemaining === 0 && row.escrow_status === 'DP_HELD') {
        nextEscrow = 'HELD';
      }

      await db.query(
        `UPDATE orders
         SET item_title = $1,
             foreign_price = $2,
             item_subtotal_idr = $3,
             jastip_fee_idr = $4,
             escrow_fee_idr = $5,
             total_idr = $6,
             paid_amount_idr = $7,
             remaining_amount_idr = $8,
             escrow_status = $9,
             updated_at = NOW()
         WHERE id = $10 AND status = 'PURCHASING'`,
        [
          nextTitle,
          nextForeignPrice,
          recalculated.itemSubtotalIdr,
          recalculated.jastipFeeIdr,
          recalculated.escrowFeeIdr,
          recalculated.totalIdr,
          nextPaid,
          nextRemaining,
          nextEscrow,
          orderId,
        ],
      );

      await db.query(
        `INSERT INTO order_events (order_id, actor_role, event_type, note)
         VALUES ($1, 'client', 'PROPOSAL_ACCEPTED', $2)`,
        [
          orderId,
          `Penitip menyetujui usulan (${nextTitle}, ${nextForeignPrice} ${row.currency_code}). Total terbaru: Rp ${recalculated.totalIdr.toLocaleString('id-ID')}.`,
        ],
      );

      res.json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
    },
  );

  // Disputes & Escrow Freeze
  router.post('/:id/dispute', requireRole('client'), async (req: AuthedRequest, res) => {
    const orderId = Number(req.params.id);
    const row = await getOrderWithJoins(db, orderId);
    if (!row) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    if (Number(row.client_id) !== req.user!.id) {
      res.status(403).json({ error: 'Hanya Penitip yang dapat membuka komplain.' });
      return;
    }

    const body = req.body ?? {};
    const category = String(body.category || 'DAMAGED');
    const description = String(body.description || '').trim();
    if (!['DAMAGED', 'WRONG_ITEM', 'COUNTERFEIT', 'NOT_RECEIVED', 'OTHER'].includes(category)) {
      res.status(400).json({ error: 'Kategori komplain tidak valid.' });
      return;
    }
    if (!description) {
      res.status(400).json({ error: 'Deskripsi kendala wajib diisi.' });
      return;
    }

    let evidenceImageUrl = '';
    try {
      evidenceImageUrl = validateOptionalImageUrl(body.evidenceImageUrl, 'foto bukti unboxing');
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
      return;
    }

    try {
      const next = transitionOrder(toSnapshot(row), { type: 'OPEN_DISPUTE', actorRole: 'client' });
      const updated = await db.query<{ id: number }>(
        `UPDATE orders
         SET status = $1, escrow_status = $2, updated_at = NOW()
         WHERE id = $3 AND status = 'SHIPPED_LOCAL' AND escrow_status = 'HELD'
         RETURNING id`,
        [next.nextStatus, next.nextEscrowStatus, orderId],
      );
      if (updated.rows.length === 0) {
        res.status(409).json({ error: 'Status pesanan baru saja berubah. Silakan muat ulang.' });
        return;
      }

      await db.query(
        `INSERT INTO order_disputes (order_id, opened_by_id, category, description, evidence_image_url)
         VALUES ($1, $2, $3, $4, $5)`,
        [orderId, req.user!.id, category, description, evidenceImageUrl],
      );
      await db.query(
        `INSERT INTO order_events (order_id, actor_role, event_type, note)
         VALUES ($1, 'client', 'DISPUTE_OPENED', $2)`,
        [orderId, `Komplain dibuka (${category}): ${description}. Pencairan dana Rekber dibekukan.`],
      );

      res.status(201).json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/:id/dispute/respond', requireRole('jastiper'), async (req: AuthedRequest, res) => {
    const orderId = Number(req.params.id);
    const row = await getOrderWithJoins(db, orderId);
    if (!row) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    if (Number(row.jastiper_id) !== req.user!.id) {
      res.status(403).json({ error: 'Pesanan ini bukan milik Anda.' });
      return;
    }
    if (row.status !== 'DISPUTED') {
      res.status(400).json({ error: 'Pesanan ini tidak sedang dalam status sengketa.' });
      return;
    }

    const action = req.body?.action === 'refund' ? 'refund' : 'respond';
    const message = String(req.body?.message || '').trim();

    if (action === 'refund') {
      try {
        const next = transitionOrder(toSnapshot(row), {
          type: 'RESOLVE_DISPUTE_REFUND',
          actorRole: 'jastiper',
        });
        const updated = await db.query<{ id: number }>(
          `UPDATE orders
           SET status = $1, escrow_status = $2, updated_at = NOW()
           WHERE id = $3 AND status = 'DISPUTED' AND escrow_status = $4
           RETURNING id`,
          [next.nextStatus, next.nextEscrowStatus, orderId, String(row.escrow_status)],
        );
        if (updated.rows.length === 0) {
          res.status(409).json({ error: 'Status sengketa baru saja berubah. Silakan muat ulang.' });
          return;
        }

        await releaseTripBaggageQuota(row);
        await restoreCatalogStockIfPaid(row);
        await db.query(
          `UPDATE order_disputes
           SET resolution = 'refunded', jastiper_response = $1, resolved_at = NOW()
           WHERE order_id = $2 AND resolution = 'open'`,
          [message || 'Jastiper menyetujui refund penuh.', orderId],
        );
        await db.query(
          `INSERT INTO order_events (order_id, actor_role, event_type, note)
           VALUES ($1, 'jastiper', 'DISPUTE_REFUNDED', 'Jastiper menyetujui refund penuh. Dana Rekber dikembalikan ke Penitip.')`,
          [orderId],
        );
        res.json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
      }
      return;
    }

    if (!message) {
      res.status(400).json({ error: 'Tanggapan atau solusi wajib diisi.' });
      return;
    }

    await db.query(
      `UPDATE order_disputes SET jastiper_response = $1 WHERE order_id = $2 AND resolution = 'open'`,
      [message, orderId],
    );
    await db.query(
      `INSERT INTO order_events (order_id, actor_role, event_type, note)
       VALUES ($1, 'jastiper', 'DISPUTE_RESPONSE', $2)`,
      [orderId, `Tanggapan Jastiper: ${message}`],
    );

    res.json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
  });

  router.post('/:id/dispute/resolve', requireRole('client'), async (req: AuthedRequest, res) => {
    const orderId = Number(req.params.id);
    const row = await getOrderWithJoins(db, orderId);
    if (!row) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    if (Number(row.client_id) !== req.user!.id) {
      res.status(403).json({ error: 'Hanya Penitip yang dapat menyelesaikan sengketa ini.' });
      return;
    }

    try {
      const next = transitionOrder(toSnapshot(row), {
        type: 'RESOLVE_DISPUTE_RELEASE',
        actorRole: 'client',
      });
      const updated = await db.query<{ id: number }>(
        `UPDATE orders
         SET status = $1, escrow_status = $2, updated_at = NOW()
         WHERE id = $3 AND status = 'DISPUTED' AND escrow_status = 'HELD'
         RETURNING id`,
        [next.nextStatus, next.nextEscrowStatus, orderId],
      );
      if (updated.rows.length === 0) {
        res.status(409).json({ error: 'Status sengketa baru saja berubah. Silakan muat ulang.' });
        return;
      }

      await db.query(
        `UPDATE order_disputes SET resolution = 'released', resolved_at = NOW() WHERE order_id = $1 AND resolution = 'open'`,
        [orderId],
      );
      if (next.creditJastiperIdr > 0) {
        await db.query(
          'UPDATE users SET wallet_balance_idr = wallet_balance_idr + $1, completed_trips = completed_trips + 1 WHERE id = $2',
          [next.creditJastiperIdr, Number(row.jastiper_id)],
        );
      }
      await db.query(
        `INSERT INTO order_events (order_id, actor_role, event_type, note)
         VALUES ($1, 'client', 'DISPUTE_RESOLVED', $2)`,
        [
          orderId,
          `Sengketa diselesaikan oleh Penitip. Dana Rekber Rp ${next.creditJastiperIdr.toLocaleString('id-ID')} dicairkan ke Jastiper.`,
        ],
      );

      res.json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Verified Post-Completion Reviews
  router.post('/:id/review', requireRole('client'), async (req: AuthedRequest, res) => {
    const orderId = Number(req.params.id);
    const row = await getOrderWithJoins(db, orderId);
    if (!row) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    if (Number(row.client_id) !== req.user!.id) {
      res.status(403).json({ error: 'Hanya Penitip yang dapat memberi ulasan.' });
      return;
    }
    if (row.status !== 'COMPLETED') {
      res.status(400).json({ error: 'Ulasan terverifikasi hanya dapat diberikan setelah pesanan selesai.' });
      return;
    }

    const existingReview = await db.query('SELECT id FROM reviews WHERE order_id = $1', [orderId]);
    if (existingReview.rows.length > 0) {
      res.status(409).json({ error: 'Anda sudah memberikan ulasan untuk pesanan ini.' });
      return;
    }

    const rating = Math.round(Number(req.body?.rating || 0));
    if (rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Rating harus antara 1 sampai 5 bintang.' });
      return;
    }
    const comment = String(req.body?.comment || '').trim();
    const tags = String(req.body?.tags || '').trim();

    await db.query(
      `INSERT INTO reviews (order_id, trip_id, client_id, jastiper_id, rating, comment, tags)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        orderId,
        row.trip_id ? Number(row.trip_id) : null,
        req.user!.id,
        Number(row.jastiper_id),
        rating,
        comment,
        tags,
      ],
    );

    await recalculateJastiperRating(Number(row.jastiper_id));
    await db.query(
      `INSERT INTO order_events (order_id, actor_role, event_type, note)
       VALUES ($1, 'client', 'REVIEW_SUBMITTED', $2)`,
      [orderId, `Penitip memberikan ulasan terverifikasi (${rating}/5 bintang).`],
    );

    res.status(201).json({ order: await serializeOrder(db, (await getOrderWithJoins(db, orderId))!) });
  });

  return router;
}
