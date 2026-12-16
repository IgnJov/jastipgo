import { Router } from 'express';
import type { Db } from '../db/connection.js';
import { requireRole, type AuthedRequest } from '../middleware/auth.js';
import { REFERENCE_RATES, type CurrencyCode, type FulfillmentMode } from '../domain/pricing.js';
import { validateOptionalImageUrl } from '../utils/imageValidation.js';

function mapCatalogRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    tripId: Number(row.trip_id),
    title: String(row.title),
    category: String(row.category),
    foreignPrice: Number(row.foreign_price),
    estWeightKg: Number(row.est_weight_kg),
    stockQty: Number(row.stock_qty),
    imageUrl: String(row.image_url || ''),
    description: String(row.description || ''),
  };
}

export async function serializeTripsBatch(db: Db, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return [];

  const tripIds = Array.from(new Set(rows.map((r) => Number(r.id))));
  const jastiperIds = Array.from(new Set(rows.map((r) => Number(r.jastiper_id))));
  const tripPlaceholders = tripIds.map((_, i) => `$${i + 1}`).join(', ');
  const jastiperPlaceholders = jastiperIds.map((_, i) => `$${i + 1}`).join(', ');

  const [catalogRes, reviewsRes] = await Promise.all([
    db.query(
      `SELECT * FROM trip_catalog_items WHERE trip_id IN (${tripPlaceholders}) ORDER BY id ASC`,
      tripIds,
    ),
    db.query(
      `SELECT r.*, u.name AS client_name
       FROM reviews r
       JOIN users u ON u.id = r.client_id
       WHERE r.jastiper_id IN (${jastiperPlaceholders})
       ORDER BY r.id DESC`,
      jastiperIds,
    ),
  ]);

  const catalogByTrip = new Map<number, ReturnType<typeof mapCatalogRow>[]>();
  for (const cRow of catalogRes.rows) {
    const tid = Number(cRow.trip_id);
    const list = catalogByTrip.get(tid);
    const mapped = mapCatalogRow(cRow);
    if (list) list.push(mapped);
    else catalogByTrip.set(tid, [mapped]);
  }

  const reviewsByJastiper = new Map<number, Record<string, unknown>[]>();
  for (const rRow of reviewsRes.rows) {
    const jid = Number(rRow.jastiper_id);
    const list = reviewsByJastiper.get(jid);
    if (list) list.push(rRow);
    else reviewsByJastiper.set(jid, [rRow]);
  }

  return rows.map((row) => {
    const tripId = Number(row.id);
    const jastiperId = Number(row.jastiper_id);
    const totalKg = Number(row.baggage_total_kg);
    const usedKg = Number(row.baggage_used_kg);

    const mode = row.fulfillment_mode as FulfillmentMode;
    const fallbackTitle =
      mode === 'ready_indo'
        ? `Ready Indo ${String(row.destination_city)}`
        : `PO Handcarry ${String(row.destination_city)}, ${String(row.destination_country)}`;

    const allJastiperReviews = reviewsByJastiper.get(jastiperId) ?? [];

    return {
      id: tripId,
      jastiperId,
      title: String(row.title || '').trim() || fallbackTitle,
      jastiperName: String(row.jastiper_name || ''),
      jastiperCity: String(row.jastiper_city || ''),
      jastiperVerified: Boolean(row.jastiper_verified),
      jastiperRating: Number(row.jastiper_rating ?? 4.9),
      jastiperCompletedTrips: Number(row.jastiper_completed_trips ?? 0),
      fulfillmentMode: mode,
      originCity: String(row.origin_city),
      destinationCountry: String(row.destination_country),
      destinationCity: String(row.destination_city),
      airportCode: String(row.airport_code || ''),
      departureDate: String(row.departure_date || ''),
      closePoDate: String(row.close_po_date),
      returnDate: String(row.return_date || ''),
      estShipDate: String(row.est_ship_date),
      currencyCode: row.currency_code as CurrencyCode,
      exchangeRateIdr: Number(row.exchange_rate_idr),
      feeType: row.fee_type as 'flat' | 'percent' | 'per_kg',
      feeValue: Number(row.fee_value),
      baggageTotalKg: totalKg,
      baggageUsedKg: usedKg,
      baggageRemainingKg: Number(Math.max(0, totalKg - usedKg).toFixed(2)),
      supportedCouriers: String(row.supported_couriers || ''),
      acceptedCategories: String(row.accepted_categories || ''),
      notes: String(row.notes || ''),
      coverImage: String(row.cover_image || ''),
      allowCustomItems:
        row.allow_custom_items === undefined || row.allow_custom_items === null
          ? true
          : Boolean(Number(row.allow_custom_items)),
      status: String(row.status),
      createdAt: String(row.created_at),
      catalogItems: catalogByTrip.get(tripId) ?? [],
      reviewCount: allJastiperReviews.length,
      recentReviews: allJastiperReviews.slice(0, 5).map((r) => ({
        id: Number(r.id),
        orderId: Number(r.order_id),
        clientName: String(r.client_name || 'Penitip'),
        rating: Number(r.rating),
        comment: String(r.comment || ''),
        tags: String(r.tags || ''),
        createdAt: String(r.created_at),
      })),
    };
  });
}

export async function serializeTrip(db: Db, row: Record<string, unknown>) {
  const [serialized] = await serializeTripsBatch(db, [row]);
  return serialized;
}

export function createTripsRouter(db: Db): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const { mode, country, search, status, mine, category, verifiedOnly, hasCatalog, sort } =
      req.query as Record<string, string | undefined>;
    const authedReq = req as AuthedRequest;

    const conditions: string[] = [];
    const params: (string | number)[] = [];
    const addParam = (val: string | number) => {
      params.push(val);
      return `$${params.length}`;
    };

    if (mode && mode !== 'all') {
      conditions.push(`t.fulfillment_mode = ${addParam(mode)}`);
    }
    if (country && country !== 'all') {
      conditions.push(`LOWER(t.destination_country) = LOWER(${addParam(country)})`);
    }
    if (status && status !== 'all') {
      conditions.push(`t.status = ${addParam(status)}`);
    }
    if (mine === 'true' && authedReq.user) {
      conditions.push(`t.jastiper_id = ${addParam(authedReq.user.id)}`);
    }
    if (verifiedOnly === 'true') {
      conditions.push(`u.verified = 1`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await db.query(
      `SELECT t.*,
              u.name AS jastiper_name,
              u.city AS jastiper_city,
              u.verified AS jastiper_verified,
              u.rating AS jastiper_rating,
              u.completed_trips AS jastiper_completed_trips
       FROM trips t
       JOIN users u ON u.id = t.jastiper_id
       ${whereClause}
       ORDER BY CASE WHEN t.status = 'open' THEN 0 ELSE 1 END, t.close_po_date ASC, t.id DESC`,
      params,
    );

    let trips = await serializeTripsBatch(db, result.rows);
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      trips = trips.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.destinationCity.toLowerCase().includes(q) ||
          t.destinationCountry.toLowerCase().includes(q) ||
          t.originCity.toLowerCase().includes(q) ||
          t.notes.toLowerCase().includes(q) ||
          t.acceptedCategories.toLowerCase().includes(q) ||
          t.jastiperName.toLowerCase().includes(q) ||
          t.catalogItems.some((c) => c.title.toLowerCase().includes(q)),
      );
    }

    if (category && category !== 'all') {
      const cat = category.trim().toLowerCase();
      trips = trips.filter(
        (t) =>
          t.acceptedCategories.toLowerCase().includes(cat) ||
          t.catalogItems.some((c) => c.category.toLowerCase().includes(cat)),
      );
    }

    if (hasCatalog === 'true') {
      trips = trips.filter((t) => t.catalogItems.length > 0);
    }

    const openFirst = (a: { status: string }, b: { status: string }) =>
      (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1);

    if (sort === 'lowest_fee') {
      trips.sort((a, b) => openFirst(a, b) || a.feeValue - b.feeValue);
    } else if (sort === 'highest_rating') {
      trips.sort(
        (a, b) =>
          openFirst(a, b) ||
          b.jastiperRating - a.jastiperRating ||
          b.jastiperCompletedTrips - a.jastiperCompletedTrips,
      );
    } else if (sort === 'most_baggage') {
      trips.sort((a, b) => openFirst(a, b) || b.baggageRemainingKg - a.baggageRemainingKg);
    }

    res.setHeader('Vary', 'Authorization');
    if (mine === 'true' || req.headers.authorization) {
      res.setHeader('Cache-Control', 'private, no-store');
    } else {
      res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=30');
    }
    res.json({ trips });
  });

  router.get('/:id', async (req, res) => {
    const result = await db.query(
      `SELECT t.*,
              u.name AS jastiper_name,
              u.city AS jastiper_city,
              u.verified AS jastiper_verified,
              u.rating AS jastiper_rating,
              u.completed_trips AS jastiper_completed_trips
       FROM trips t
       JOIN users u ON u.id = t.jastiper_id
       WHERE t.id = $1`,
      [Number(req.params.id)],
    );

    const row = result.rows[0];
    if (!row) {
      res.status(404).json({ error: 'Listing jastip tidak ditemukan.' });
      return;
    }

    res.json({ trip: await serializeTrip(db, row) });
  });

  router.post('/', requireRole('jastiper'), async (req: AuthedRequest, res) => {
    const user = req.user!;
    const body = req.body ?? {};
    const fulfillmentMode: FulfillmentMode =
      body.fulfillmentMode === 'ready_indo' ? 'ready_indo' : 'po_handcarry';

    const title = String(body.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Judul PO / Etalase wajib diisi.' });
      return;
    }

    const originCity = String(body.originCity || user.city || 'Jakarta').trim();
    const destinationCountry =
      fulfillmentMode === 'ready_indo'
        ? 'Indonesia'
        : String(body.destinationCountry || '').trim();
    const destinationCity =
      fulfillmentMode === 'ready_indo'
        ? String(body.destinationCity || originCity).trim()
        : String(body.destinationCity || '').trim();

    if (!destinationCountry || !destinationCity) {
      res.status(400).json({ error: 'Negara dan kota tujuan wajib diisi.' });
      return;
    }

    const currencyCode: CurrencyCode =
      fulfillmentMode === 'ready_indo'
        ? 'IDR'
        : ((body.currencyCode as CurrencyCode) in REFERENCE_RATES
            ? (body.currencyCode as CurrencyCode)
            : 'JPY');
    const exchangeRateIdr =
      fulfillmentMode === 'ready_indo'
        ? 1
        : Math.max(1, Number(body.exchangeRateIdr) || REFERENCE_RATES[currencyCode].referenceRateIdr);

    const feeType = ['flat', 'percent', 'per_kg'].includes(body.feeType) ? body.feeType : 'flat';
    const feeValue = Math.max(0, Number(body.feeValue ?? 0));
    const baggageTotalKg = Math.max(1, Number(body.baggageTotalKg ?? 15));
    const airportCode =
      fulfillmentMode === 'ready_indo'
        ? String(body.airportCode || 'LOCAL').trim().toUpperCase()
        : String(body.airportCode || '').trim().toUpperCase();

    const closePoDate = String(body.closePoDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    const estShipDate = String(body.estShipDate || new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10));
    const supportedCouriers = String(
      body.supportedCouriers ||
        (fulfillmentMode === 'ready_indo'
          ? 'GoSend Instant, GrabExpress, Paxel Same-Day, JNE Regular, J&T Express, Antar Manual'
          : 'JNE Regular, J&T Express, Paxel Same-Day, GoSend Instant'),
    );

    const allowCustomItems = body.allowCustomItems === false ? 0 : 1;

    const inserted = await db.query<{ id: number }>(
      `INSERT INTO trips (
        jastiper_id, title, fulfillment_mode, origin_city, destination_country, destination_city,
        airport_code, departure_date, close_po_date, return_date, est_ship_date,
        currency_code, exchange_rate_idr, fee_type, fee_value,
        baggage_total_kg, baggage_used_kg, supported_couriers, accepted_categories, notes, cover_image,
        allow_custom_items
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,0,$17,$18,$19,$20,$21)
      RETURNING id`,
      [
        user.id,
        title,
        fulfillmentMode,
        originCity,
        destinationCountry,
        destinationCity,
        airportCode,
        fulfillmentMode === 'ready_indo' ? '' : String(body.departureDate || ''),
        closePoDate,
        fulfillmentMode === 'ready_indo' ? '' : String(body.returnDate || ''),
        estShipDate,
        currencyCode,
        exchangeRateIdr,
        feeType,
        feeValue,
        baggageTotalKg,
        supportedCouriers,
        String(body.acceptedCategories || 'Umum'),
        String(body.notes || ''),
        String(body.coverImage || ''),
        allowCustomItems,
      ],
    );

    const tripId = Number(inserted.rows[0].id);
    const catalogItems = Array.isArray(body.catalogItems) ? body.catalogItems : [];
    for (const item of catalogItems) {
      if (!item?.title) continue;
      await db.query(
        `INSERT INTO trip_catalog_items (trip_id, title, category, foreign_price, est_weight_kg, stock_qty, image_url, description)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          tripId,
          String(item.title).trim(),
          String(item.category || 'Umum'),
          Math.max(1, Number(item.foreignPrice || 1)),
          Math.max(0.1, Number(item.estWeightKg || 0.5)),
          Math.max(1, Number(item.stockQty || 5)),
          String(item.imageUrl || ''),
          String(item.description || ''),
        ],
      );
    }

    const created = await db.query(
      `SELECT t.*,
              u.name AS jastiper_name,
              u.city AS jastiper_city,
              u.verified AS jastiper_verified,
              u.rating AS jastiper_rating,
              u.completed_trips AS jastiper_completed_trips
       FROM trips t
       JOIN users u ON u.id = t.jastiper_id
       WHERE t.id = $1`,
      [tripId],
    );

    res.status(201).json({ trip: await serializeTrip(db, created.rows[0]) });
  });

  async function fetchSerializedTrip(tripId: number) {
    const res = await db.query(
      `SELECT t.*,
              u.name AS jastiper_name,
              u.city AS jastiper_city,
              u.verified AS jastiper_verified,
              u.rating AS jastiper_rating,
              u.completed_trips AS jastiper_completed_trips
       FROM trips t
       JOIN users u ON u.id = t.jastiper_id
       WHERE t.id = $1`,
      [tripId],
    );
    return res.rows[0] ? serializeTrip(db, res.rows[0]) : null;
  }

  async function getOwnedTrip(
    tripId: number,
    userId: number,
  ): Promise<
    | { ok: false; errorStatus: 404 | 403; errorMessage: string }
    | { ok: true; existing: Record<string, unknown> }
  > {
    const existingRes = await db.query('SELECT * FROM trips WHERE id = $1', [tripId]);
    const existing = existingRes.rows[0];
    if (!existing) {
      return { ok: false, errorStatus: 404, errorMessage: 'Listing jastip tidak ditemukan.' };
    }
    if (Number(existing.jastiper_id) !== userId) {
      return { ok: false, errorStatus: 403, errorMessage: 'Anda tidak memiliki izin mengubah listing ini.' };
    }
    return { ok: true, existing };
  }

  router.patch('/:id', requireRole('jastiper'), async (req: AuthedRequest, res) => {
    const tripId = Number(req.params.id);
    const owned = await getOwnedTrip(tripId, Number(req.user!.id));
    if (!owned.ok) {
      res.status(owned.errorStatus).json({ error: owned.errorMessage });
      return;
    }

    const existing = owned.existing;
    const body = req.body ?? {};
    const mode = existing.fulfillment_mode as FulfillmentMode;

    let coverImage = String(existing.cover_image || '');
    if (body.coverImage !== undefined) {
      try {
        coverImage = validateOptionalImageUrl(body.coverImage, 'cover listing');
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
        return;
      }
    }

    const nextTitle =
      body.title !== undefined ? String(body.title ?? '').trim() : String(existing.title || '');
    if (body.title !== undefined && !nextTitle) {
      res.status(400).json({ error: 'Judul PO / Etalase tidak boleh kosong.' });
      return;
    }

    const nextStatus = ['open', 'closed', 'in_transit', 'completed'].includes(body.status)
      ? String(body.status)
      : String(existing.status);
    const nextQuota =
      body.baggageTotalKg !== undefined
        ? Math.max(1, Number(existing.baggage_used_kg), Number(body.baggageTotalKg))
        : Number(existing.baggage_total_kg);

    const nextOriginCity =
      body.originCity !== undefined ? String(body.originCity).trim() : String(existing.origin_city);
    const nextDestinationCountry =
      mode === 'ready_indo'
        ? 'Indonesia'
        : body.destinationCountry !== undefined
          ? String(body.destinationCountry).trim()
          : String(existing.destination_country);
    const nextDestinationCity =
      body.destinationCity !== undefined
        ? String(body.destinationCity).trim()
        : String(existing.destination_city);

    if (!nextOriginCity || !nextDestinationCountry || !nextDestinationCity) {
      res.status(400).json({ error: 'Kota asal, negara tujuan, dan kota tujuan wajib diisi.' });
      return;
    }

    const nextAirportCode =
      mode === 'ready_indo'
        ? body.airportCode !== undefined
          ? String(body.airportCode).trim().toUpperCase()
          : String(existing.airport_code || 'READY-ID')
        : body.airportCode !== undefined
          ? String(body.airportCode).trim().toUpperCase()
          : String(existing.airport_code || '');

    const nextDepartureDate =
      mode === 'ready_indo'
        ? ''
        : body.departureDate !== undefined
          ? String(body.departureDate)
          : String(existing.departure_date || '');
    const nextClosePoDate =
      body.closePoDate !== undefined ? String(body.closePoDate) : String(existing.close_po_date);
    const nextReturnDate =
      mode === 'ready_indo'
        ? ''
        : body.returnDate !== undefined
          ? String(body.returnDate)
          : String(existing.return_date || '');
    const nextEstShipDate =
      body.estShipDate !== undefined ? String(body.estShipDate) : String(existing.est_ship_date);

    const nextCurrencyCode: CurrencyCode =
      mode === 'ready_indo'
        ? 'IDR'
        : body.currencyCode && (body.currencyCode as CurrencyCode) in REFERENCE_RATES
          ? (body.currencyCode as CurrencyCode)
          : (existing.currency_code as CurrencyCode);
    const nextExchangeRateIdr =
      mode === 'ready_indo'
        ? 1
        : body.exchangeRateIdr !== undefined
          ? Math.max(1, Number(body.exchangeRateIdr) || REFERENCE_RATES[nextCurrencyCode].referenceRateIdr)
          : Number(existing.exchange_rate_idr);

    const nextFeeType = ['flat', 'percent', 'per_kg'].includes(body.feeType)
      ? String(body.feeType)
      : String(existing.fee_type);
    const nextFeeValue =
      body.feeValue !== undefined ? Math.max(0, Number(body.feeValue)) : Number(existing.fee_value);

    const nextSupportedCouriers =
      body.supportedCouriers !== undefined
        ? String(body.supportedCouriers)
        : String(existing.supported_couriers || '');
    const nextAcceptedCategories =
      body.acceptedCategories !== undefined
        ? String(body.acceptedCategories)
        : String(existing.accepted_categories || '');
    const nextNotes = body.notes !== undefined ? String(body.notes) : String(existing.notes || '');

    const nextAllowCustomItems =
      body.allowCustomItems !== undefined
        ? body.allowCustomItems
          ? 1
          : 0
        : Number(existing.allow_custom_items ?? 1);

    await db.query(
      `UPDATE trips
       SET title = $1,
           status = $2,
           baggage_total_kg = $3,
           origin_city = $4,
           destination_country = $5,
           destination_city = $6,
           airport_code = $7,
           departure_date = $8,
           close_po_date = $9,
           return_date = $10,
           est_ship_date = $11,
           currency_code = $12,
           exchange_rate_idr = $13,
           fee_type = $14,
           fee_value = $15,
           supported_couriers = $16,
           accepted_categories = $17,
           notes = $18,
           cover_image = $19,
           allow_custom_items = $20
       WHERE id = $21`,
      [
        nextTitle,
        nextStatus,
        nextQuota,
        nextOriginCity,
        nextDestinationCountry,
        nextDestinationCity,
        nextAirportCode,
        nextDepartureDate,
        nextClosePoDate,
        nextReturnDate,
        nextEstShipDate,
        nextCurrencyCode,
        nextExchangeRateIdr,
        nextFeeType,
        nextFeeValue,
        nextSupportedCouriers,
        nextAcceptedCategories,
        nextNotes,
        coverImage,
        nextAllowCustomItems,
        tripId,
      ],
    );

    res.json({ trip: await fetchSerializedTrip(tripId) });
  });

  router.delete('/:id', requireRole('jastiper'), async (req: AuthedRequest, res) => {
    const tripId = Number(req.params.id);
    const owned = await getOwnedTrip(tripId, Number(req.user!.id));
    if (!owned.ok) {
      res.status(owned.errorStatus).json({ error: owned.errorMessage });
      return;
    }

    const activeOrdersRes = await db.query<{ active_count: number | string }>(
      `SELECT COUNT(*) AS active_count
       FROM orders
       WHERE trip_id = $1 AND status NOT IN ('COMPLETED', 'CANCELLED')`,
      [tripId],
    );
    const activeCount = Number(activeOrdersRes.rows[0]?.active_count ?? 0);
    if (activeCount > 0) {
      res.status(409).json({
        error: `Listing tidak dapat dihapus karena masih ada ${activeCount} pesanan aktif. Tutup PO terlebih dahulu.`,
      });
      return;
    }

    await db.query('DELETE FROM trips WHERE id = $1', [tripId]);
    res.json({ ok: true, deletedTripId: tripId });
  });

  router.post('/:id/catalog', requireRole('jastiper'), async (req: AuthedRequest, res) => {
    const tripId = Number(req.params.id);
    const owned = await getOwnedTrip(tripId, Number(req.user!.id));
    if (!owned.ok) {
      res.status(owned.errorStatus).json({ error: owned.errorMessage });
      return;
    }

    const body = req.body ?? {};
    const title = String(body.title || '').trim();
    const foreignPrice = Number(body.foreignPrice);
    if (!title || !Number.isFinite(foreignPrice) || foreignPrice < 1) {
      res.status(400).json({ error: 'Nama produk dan harga wajib diisi (minimal 1).' });
      return;
    }

    let imageUrl = '';
    try {
      imageUrl = validateOptionalImageUrl(body.imageUrl, 'foto produk');
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
      return;
    }

    const category = String(body.category || 'Umum').trim() || 'Umum';
    const estWeightKg = Math.max(0.1, Number(body.estWeightKg || 0.5));
    const stockQty = Math.max(0, Math.floor(Number(body.stockQty ?? 5)));
    const description = String(body.description || '').trim();

    const inserted = await db.query<Record<string, unknown>>(
      `INSERT INTO trip_catalog_items (trip_id, title, category, foreign_price, est_weight_kg, stock_qty, image_url, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [tripId, title, category, foreignPrice, estWeightKg, stockQty, imageUrl, description],
    );

    res.status(201).json({
      item: mapCatalogRow(inserted.rows[0]),
      trip: await fetchSerializedTrip(tripId),
    });
  });

  router.patch('/:id/catalog/:itemId', requireRole('jastiper'), async (req: AuthedRequest, res) => {
    const tripId = Number(req.params.id);
    const itemId = Number(req.params.itemId);
    const owned = await getOwnedTrip(tripId, Number(req.user!.id));
    if (!owned.ok) {
      res.status(owned.errorStatus).json({ error: owned.errorMessage });
      return;
    }

    const existingItemRes = await db.query(
      'SELECT * FROM trip_catalog_items WHERE id = $1 AND trip_id = $2',
      [itemId, tripId],
    );
    const existingItem = existingItemRes.rows[0];
    if (!existingItem) {
      res.status(404).json({ error: 'Item katalog tidak ditemukan pada listing ini.' });
      return;
    }

    const body = req.body ?? {};
    const nextTitle =
      body.title !== undefined ? String(body.title).trim() : String(existingItem.title);
    if (!nextTitle) {
      res.status(400).json({ error: 'Nama produk tidak boleh kosong.' });
      return;
    }

    const nextForeignPrice =
      body.foreignPrice !== undefined ? Number(body.foreignPrice) : Number(existingItem.foreign_price);
    if (!Number.isFinite(nextForeignPrice) || nextForeignPrice < 1) {
      res.status(400).json({ error: 'Harga produk minimal 1.' });
      return;
    }

    let nextImageUrl = String(existingItem.image_url || '');
    if (body.imageUrl !== undefined) {
      try {
        nextImageUrl = validateOptionalImageUrl(body.imageUrl, 'foto produk');
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
        return;
      }
    }

    const nextCategory =
      body.category !== undefined
        ? String(body.category).trim() || 'Umum'
        : String(existingItem.category || 'Umum');
    const nextWeight =
      body.estWeightKg !== undefined
        ? Math.max(0.1, Number(body.estWeightKg))
        : Number(existingItem.est_weight_kg);
    const nextStock =
      body.stockQty !== undefined
        ? Math.max(0, Math.floor(Number(body.stockQty)))
        : Number(existingItem.stock_qty);
    const nextDescription =
      body.description !== undefined
        ? String(body.description).trim()
        : String(existingItem.description || '');

    const updated = await db.query<Record<string, unknown>>(
      `UPDATE trip_catalog_items
       SET title = $1,
           category = $2,
           foreign_price = $3,
           est_weight_kg = $4,
           stock_qty = $5,
           image_url = $6,
           description = $7
       WHERE id = $8 AND trip_id = $9
       RETURNING *`,
      [
        nextTitle,
        nextCategory,
        nextForeignPrice,
        nextWeight,
        nextStock,
        nextImageUrl,
        nextDescription,
        itemId,
        tripId,
      ],
    );

    res.json({
      item: mapCatalogRow(updated.rows[0]),
      trip: await fetchSerializedTrip(tripId),
    });
  });

  router.delete('/:id/catalog/:itemId', requireRole('jastiper'), async (req: AuthedRequest, res) => {
    const tripId = Number(req.params.id);
    const itemId = Number(req.params.itemId);
    const owned = await getOwnedTrip(tripId, Number(req.user!.id));
    if (!owned.ok) {
      res.status(owned.errorStatus).json({ error: owned.errorMessage });
      return;
    }

    const deleted = await db.query(
      'DELETE FROM trip_catalog_items WHERE id = $1 AND trip_id = $2 RETURNING id',
      [itemId, tripId],
    );
    if (deleted.rows.length === 0) {
      res.status(404).json({ error: 'Item katalog tidak ditemukan pada listing ini.' });
      return;
    }

    res.json({
      ok: true,
      deletedItemId: itemId,
      trip: await fetchSerializedTrip(tripId),
    });
  });

  return router;
}
