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
import { validateImageDataUrl } from '../utils/imageValidation.js';

async function generateOrderCode(db: Db): Promise<string> {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const countRes = await db.query<{ cnt: string | number }>('SELECT COUNT(*) AS cnt FROM orders');
  const seq = String(Number(countRes.rows[0]?.cnt ?? 0) + 1).padStart(4, '0');
  const suffix = Math.floor(10 + Math.random() * 89);
  return `JG-${ym}-${seq}${suffix}`;
}

async function serializeOrder(db: Db, row: Record<string, unknown>) {
  const eventsRes = await db.query(
    'SELECT * FROM order_events WHERE order_id = $1 ORDER BY id ASC',
    [Number(row.id)],
  );

  return {
    id: Number(row.id),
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
    events: eventsRes.rows.map((ev) => ({
      id: Number(ev.id),
      actorRole: String(ev.actor_role),
      eventType: String(ev.event_type),
      note: String(ev.note || ''),
      createdAt: String(ev.created_at),
    })),
  };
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

    const orders = await Promise.all(result.rows.map((row) => serializeOrder(db, row)));
    res.json({ orders });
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

    const itemTitle = String(body.itemTitle || '').trim();
    const quantity = Math.max(1, Math.floor(Number(body.quantity || 1)));
    const estWeightKg = Math.max(0.1, Number(body.estWeightKg || 0.5));
    const foreignPrice = Math.max(1, Number(body.foreignPrice || 0));
    const shippingAddress = String(body.shippingAddress || `${user.city || 'Jakarta'}, Indonesia`).trim();
    const domesticShippingIdr = Math.max(0, Math.round(Number(body.domesticShippingIdr ?? 22000)));

    if (!itemTitle || foreignPrice <= 0) {
      res.status(400).json({ error: 'Nama barang dan perkiraan harga wajib diisi.' });
      return;
    }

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
        if (currentStock !== null) {
          const nextStock = Math.max(0, currentStock - Number(row.quantity));
          await db.query(
            'UPDATE trip_catalog_items SET stock_qty = $1 WHERE id = $2',
            [nextStock, Number(row.catalog_item_id)],
          );
        }
      }

      await db.query(
        `UPDATE orders
         SET status = $1, escrow_status = $2, payment_plan = $3, paid_amount_idr = $4, remaining_amount_idr = $5,
             payment_method = $6, updated_at = NOW()
         WHERE id = $7`,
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

      await db.query(
        `UPDATE orders
         SET status = $1, receipt_image_url = $2, actual_foreign_price = $3, updated_at = NOW()
         WHERE id = $4`,
        [next.nextStatus, validatedDataUrl, actualPrice, orderId],
      );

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
      await db.query(
        `UPDATE orders SET status = $1, escrow_status = $2, updated_at = NOW() WHERE id = $3`,
        [next.nextStatus, next.nextEscrowStatus, orderId],
      );

      if (next.creditJastiperIdr > 0) {
        await db.query('UPDATE users SET wallet_balance_idr = wallet_balance_idr + $1 WHERE id = $2', [
          next.creditJastiperIdr,
          Number(row.jastiper_id),
        ]);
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
      if (next.quotaDelta === 'release' && row.trip_id) {
        const weightToRelease = Number((Number(row.est_weight_kg) * Number(row.quantity)).toFixed(2));
        await db.query(
          `UPDATE trips
           SET baggage_used_kg = CASE WHEN baggage_used_kg - $1 < 0 THEN 0 ELSE baggage_used_kg - $1 END
           WHERE id = $2`,
          [weightToRelease, Number(row.trip_id)],
        );
      }

      await db.query(
        `UPDATE orders SET status = $1, escrow_status = $2, updated_at = NOW() WHERE id = $3`,
        [next.nextStatus, next.nextEscrowStatus, orderId],
      );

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

  return router;
}
