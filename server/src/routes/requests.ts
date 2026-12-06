import { Router } from 'express';
import type { Db } from '../db/connection.js';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth.js';
import {
  calculateOrderEstimate,
  REFERENCE_RATES,
  type CurrencyCode,
  type FulfillmentMode,
} from '../domain/pricing.js';

async function generateOrderCode(db: Db): Promise<string> {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const countRes = await db.query<{ cnt: string | number }>('SELECT COUNT(*) AS cnt FROM orders');
  const seq = String(Number(countRes.rows[0]?.cnt ?? 0) + 1).padStart(4, '0');
  const suffix = Math.floor(10 + Math.random() * 89);
  return `JG-${ym}-${seq}${suffix}`;
}

async function serializeRequestsBatch(db: Db, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return [];

  const requestIds = Array.from(new Set(rows.map((r) => Number(r.id))));
  const reqPlaceholders = requestIds.map((_, i) => `$${i + 1}`).join(', ');
  const offersRes = await db.query(
    `SELECT o.*, u.name AS jastiper_name, u.verified AS jastiper_verified, u.rating AS jastiper_rating, u.city AS jastiper_city
     FROM request_offers o
     JOIN users u ON u.id = o.jastiper_id
     WHERE o.request_id IN (${reqPlaceholders})
     ORDER BY o.created_at DESC`,
    requestIds,
  );

  const offersByReq = new Map<number, Record<string, unknown>[]>();
  for (const oRow of offersRes.rows) {
    const rid = Number(oRow.request_id);
    const list = offersByReq.get(rid);
    if (list) list.push(oRow);
    else offersByReq.set(rid, [oRow]);
  }

  return rows.map((row) => {
    const requestId = Number(row.id);
    const offers = (offersByReq.get(requestId) ?? []).map((o) => ({
      id: Number(o.id),
      requestId: Number(o.request_id),
      jastiperId: Number(o.jastiper_id),
      jastiperName: String(o.jastiper_name),
      jastiperVerified: Boolean(o.jastiper_verified),
      jastiperRating: Number(o.jastiper_rating ?? 4.9),
      jastiperCity: String(o.jastiper_city || ''),
      tripId: o.trip_id ? Number(o.trip_id) : null,
      quotedRateIdr: Number(o.quoted_rate_idr),
      quotedFeeIdr: Number(o.quoted_fee_idr),
      estReturnDate: String(o.est_return_date),
      message: String(o.message || ''),
      status: String(o.status),
      createdAt: String(o.created_at),
    }));

    return {
      id: requestId,
      clientId: Number(row.client_id),
      clientName: String(row.client_name || ''),
      clientCity: String(row.client_city || ''),
      fulfillmentMode: row.fulfillment_mode as FulfillmentMode,
      title: String(row.title),
      targetCountry: String(row.target_country),
      currencyCode: row.currency_code as CurrencyCode,
      estForeignPrice: Number(row.est_foreign_price),
      offeredFeeIdr: Number(row.offered_fee_idr),
      quantity: Number(row.quantity),
      estWeightKg: Number(row.est_weight_kg),
      referenceUrl: String(row.reference_url || ''),
      notes: String(row.notes || ''),
      ikutTitipCount: Number(row.ikut_titip_count),
      status: String(row.status),
      createdAt: String(row.created_at),
      offers,
    };
  });
}

async function serializeRequest(db: Db, row: Record<string, unknown>) {
  const [serialized] = await serializeRequestsBatch(db, [row]);
  return serialized;
}

export function createRequestsRouter(db: Db): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const { mode, country, search, status, offerFilter, sort } = req.query as Record<
      string,
      string | undefined
    >;
    const conditions: string[] = [];
    const params: string[] = [];

    if (mode && mode !== 'all') {
      params.push(mode);
      conditions.push(`r.fulfillment_mode = $${params.length}`);
    }
    if (country && country !== 'all') {
      params.push(country);
      conditions.push(`LOWER(r.target_country) = LOWER($${params.length})`);
    }
    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`r.status = $${params.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await db.query(
      `SELECT r.*, u.name AS client_name, u.city AS client_city
       FROM custom_requests r
       JOIN users u ON u.id = r.client_id
       ${where}
       ORDER BY CASE WHEN r.status = 'open' THEN 0 ELSE 1 END, r.ikut_titip_count DESC, r.id DESC`,
      params,
    );

    let requests = await serializeRequestsBatch(db, result.rows);

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      requests = requests.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.targetCountry.toLowerCase().includes(q) ||
          r.notes.toLowerCase().includes(q) ||
          r.clientName.toLowerCase().includes(q),
      );
    }

    if (offerFilter === 'has_offers') {
      requests = requests.filter((r) => r.offers.length > 0);
    } else if (offerFilter === 'no_offers') {
      requests = requests.filter((r) => r.offers.length === 0);
    }

    const openFirst = (a: { status: string }, b: { status: string }) =>
      (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1);

    if (sort === 'highest_fee') {
      requests.sort((a, b) => openFirst(a, b) || b.offeredFeeIdr - a.offeredFeeIdr);
    } else if (sort === 'newest') {
      requests.sort((a, b) => openFirst(a, b) || b.id - a.id);
    }

    res.setHeader('Vary', 'Authorization');
    if (req.headers.authorization) {
      res.setHeader('Cache-Control', 'private, no-store');
    } else {
      res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=30');
    }
    res.json({ requests });
  });

  router.post('/', requireRole('client'), async (req: AuthedRequest, res) => {
    const user = req.user!;
    const body = req.body ?? {};
    const fulfillmentMode: FulfillmentMode =
      body.fulfillmentMode === 'ready_indo' ? 'ready_indo' : 'po_handcarry';
    const title = String(body.title || '').trim();
    const targetCountry =
      fulfillmentMode === 'ready_indo'
        ? String(body.targetCountry || 'Indonesia').trim()
        : String(body.targetCountry || '').trim();
    const currencyCode: CurrencyCode =
      fulfillmentMode === 'ready_indo'
        ? 'IDR'
        : ((body.currencyCode as CurrencyCode) in REFERENCE_RATES
            ? (body.currencyCode as CurrencyCode)
            : 'JPY');
    const estForeignPrice = Math.max(1, Number(body.estForeignPrice || 0));

    if (!title || !targetCountry || estForeignPrice <= 0) {
      res.status(400).json({ error: 'Nama barang, negara/kota tujuan, dan perkiraan harga wajib diisi.' });
      return;
    }

    const inserted = await db.query<{ id: number }>(
      `INSERT INTO custom_requests (
        client_id, fulfillment_mode, title, target_country, currency_code,
        est_foreign_price, offered_fee_idr, quantity, est_weight_kg, reference_url, notes
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      RETURNING id`,
      [
        user.id,
        fulfillmentMode,
        title,
        targetCountry,
        currencyCode,
        estForeignPrice,
        Math.max(0, Math.round(Number(body.offeredFeeIdr || 0))),
        Math.max(1, Math.floor(Number(body.quantity || 1))),
        Math.max(0.1, Number(body.estWeightKg || 0.5)),
        String(body.referenceUrl || ''),
        String(body.notes || ''),
      ],
    );

    const created = await db.query(
      `SELECT r.*, u.name AS client_name, u.city AS client_city
       FROM custom_requests r JOIN users u ON u.id = r.client_id
       WHERE r.id = $1`,
      [Number(inserted.rows[0].id)],
    );

    res.status(201).json({ request: await serializeRequest(db, created.rows[0]) });
  });

  router.post('/:id/ikut-titip', requireAuth, async (req, res) => {
    const requestId = Number(req.params.id);
    const existing = await db.query('SELECT id FROM custom_requests WHERE id = $1', [requestId]);
    if (existing.rows.length === 0) {
      res.status(404).json({ error: 'Permintaan Titip Barang tidak ditemukan.' });
      return;
    }

    await db.query(
      'UPDATE custom_requests SET ikut_titip_count = ikut_titip_count + 1 WHERE id = $1',
      [requestId],
    );

    const updated = await db.query(
      `SELECT r.*, u.name AS client_name, u.city AS client_city
       FROM custom_requests r JOIN users u ON u.id = r.client_id
       WHERE r.id = $1`,
      [requestId],
    );

    res.json({ request: await serializeRequest(db, updated.rows[0]) });
  });

  router.post('/:id/offers', requireRole('jastiper'), async (req: AuthedRequest, res) => {
    const requestId = Number(req.params.id);
    const reqRes = await db.query('SELECT * FROM custom_requests WHERE id = $1', [requestId]);
    const reqRow = reqRes.rows[0];
    if (!reqRow) {
      res.status(404).json({ error: 'Permintaan Titip Barang tidak ditemukan.' });
      return;
    }
    if (reqRow.status !== 'open') {
      res.status(400).json({ error: 'Permintaan ini sudah dipenuhi atau ditutup.' });
      return;
    }

    const { tripId, quotedRateIdr, quotedFeeIdr, estReturnDate, message } = req.body ?? {};
    const isReadyIndo = reqRow.fulfillment_mode === 'ready_indo';
    const rate = isReadyIndo
      ? 1
      : Math.max(
          1,
          Number(quotedRateIdr) ||
            REFERENCE_RATES[reqRow.currency_code as CurrencyCode]?.referenceRateIdr ||
            1,
        );
    const fee = Math.max(0, Math.round(Number(quotedFeeIdr ?? reqRow.offered_fee_idr ?? 0)));
    const returnDate = String(
      estReturnDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    );

    const inserted = await db.query<{ id: number }>(
      `INSERT INTO request_offers (request_id, jastiper_id, trip_id, quoted_rate_idr, quoted_fee_idr, est_return_date, message)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id`,
      [
        requestId,
        req.user!.id,
        tripId ? Number(tripId) : null,
        rate,
        fee,
        returnDate,
        String(message || ''),
      ],
    );

    const offerRes = await db.query(
      `SELECT o.*, u.name AS jastiper_name, u.verified AS jastiper_verified, u.rating AS jastiper_rating
       FROM request_offers o JOIN users u ON u.id = o.jastiper_id
       WHERE o.id = $1`,
      [Number(inserted.rows[0].id)],
    );
    const createdOffer = offerRes.rows[0];

    res.status(201).json({
      offer: {
        id: Number(createdOffer.id),
        requestId,
        jastiperId: Number(createdOffer.jastiper_id),
        jastiperName: String(createdOffer.jastiper_name),
        jastiperVerified: Boolean(createdOffer.jastiper_verified),
        jastiperRating: Number(createdOffer.jastiper_rating ?? 4.9),
        tripId: createdOffer.trip_id ? Number(createdOffer.trip_id) : null,
        quotedRateIdr: Number(createdOffer.quoted_rate_idr),
        quotedFeeIdr: Number(createdOffer.quoted_fee_idr),
        estReturnDate: String(createdOffer.est_return_date),
        message: String(createdOffer.message || ''),
        status: String(createdOffer.status),
      },
    });
  });

  router.post('/:id/offers/:offerId/accept', requireRole('client'), async (req: AuthedRequest, res) => {
    const requestId = Number(req.params.id);
    const offerId = Number(req.params.offerId);

    const reqRes = await db.query('SELECT * FROM custom_requests WHERE id = $1', [requestId]);
    const reqRow = reqRes.rows[0];
    if (!reqRow) {
      res.status(404).json({ error: 'Permintaan tidak ditemukan.' });
      return;
    }
    if (Number(reqRow.client_id) !== req.user!.id) {
      res.status(403).json({ error: 'Hanya pembuat permintaan yang dapat menerima penawaran.' });
      return;
    }
    if (reqRow.status !== 'open') {
      res.status(400).json({ error: 'Permintaan ini sudah dicocokkan sebelumnya.' });
      return;
    }

    const offerRes = await db.query(
      'SELECT * FROM request_offers WHERE id = $1 AND request_id = $2',
      [offerId, requestId],
    );
    const offerRow = offerRes.rows[0];
    if (!offerRow) {
      res.status(404).json({ error: 'Penawaran Jastiper tidak ditemukan.' });
      return;
    }

    const mode = reqRow.fulfillment_mode as FulfillmentMode;
    const domesticShippingIdr = Math.max(0, Math.round(Number(req.body?.domesticShippingIdr ?? 25000)));
    const estimate = calculateOrderEstimate({
      fulfillmentMode: mode,
      currencyCode: reqRow.currency_code as CurrencyCode,
      foreignPrice: Number(reqRow.est_foreign_price),
      quantity: Number(reqRow.quantity),
      weightKg: Number(reqRow.est_weight_kg),
      exchangeRateIdr: Number(offerRow.quoted_rate_idr),
      feeType: 'flat',
      feeValue: Number(offerRow.quoted_fee_idr),
      domesticShippingIdr,
    });

    const orderCode = await generateOrderCode(db);
    const shippingAddress = String(
      req.body?.shippingAddress || `${req.user!.city || 'Jakarta'}, Indonesia`,
    );

    await db.query("UPDATE custom_requests SET status = 'matched' WHERE id = $1", [requestId]);
    await db.query("UPDATE request_offers SET status = 'accepted' WHERE id = $1", [offerId]);
    await db.query(
      "UPDATE request_offers SET status = 'declined' WHERE request_id = $1 AND id != $2",
      [requestId, offerId],
    );

    const orderRes = await db.query(
      `INSERT INTO orders (
        order_code, fulfillment_mode, client_id, jastiper_id, trip_id, custom_request_id,
        item_title, item_notes, quantity, est_weight_kg, currency_code, foreign_price,
        exchange_rate_idr, item_subtotal_idr, jastip_fee_idr, escrow_fee_idr,
        domestic_shipping_idr, total_idr, payment_plan, paid_amount_idr, remaining_amount_idr,
        status, escrow_status, shipping_address
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,'full',0,$19,'AWAITING_PAYMENT','UNPAID',$20)
      RETURNING *`,
      [
        orderCode,
        mode,
        req.user!.id,
        Number(offerRow.jastiper_id),
        offerRow.trip_id ? Number(offerRow.trip_id) : null,
        requestId,
        String(reqRow.title),
        String(reqRow.notes || ''),
        Number(reqRow.quantity),
        Number(reqRow.est_weight_kg),
        estimate.currencyCode,
        Number(reqRow.est_foreign_price),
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

    const createdOrder = orderRes.rows[0];
    await db.query(
      `INSERT INTO order_events (order_id, actor_role, event_type, note)
       VALUES ($1, 'client', 'OFFER_ACCEPTED', $2)`,
      [
        Number(createdOrder.id),
        'Penawaran Jastiper diterima. Lanjutkan pembayaran ke Rekber JastipGo.',
      ],
    );

    res.status(201).json({
      order: {
        id: Number(createdOrder.id),
        orderCode: String(createdOrder.order_code),
        fulfillmentMode: createdOrder.fulfillment_mode,
        itemTitle: String(createdOrder.item_title),
        totalIdr: Number(createdOrder.total_idr),
        status: String(createdOrder.status),
        escrowStatus: String(createdOrder.escrow_status),
      },
    });
  });

  return router;
}
