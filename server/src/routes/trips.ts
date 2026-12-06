import { Router } from 'express';
import type { Db } from '../db/connection.js';
import { requireRole, type AuthedRequest } from '../middleware/auth.js';
import { REFERENCE_RATES, type CurrencyCode, type FulfillmentMode } from '../domain/pricing.js';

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

export async function serializeTrip(db: Db, row: Record<string, unknown>) {
  const catalogRes = await db.query(
    'SELECT * FROM trip_catalog_items WHERE trip_id = $1 ORDER BY id ASC',
    [Number(row.id)],
  );

  const totalKg = Number(row.baggage_total_kg);
  const usedKg = Number(row.baggage_used_kg);

  return {
    id: Number(row.id),
    jastiperId: Number(row.jastiper_id),
    jastiperName: String(row.jastiper_name || ''),
    jastiperCity: String(row.jastiper_city || ''),
    jastiperVerified: Boolean(row.jastiper_verified),
    jastiperRating: Number(row.jastiper_rating ?? 4.9),
    jastiperCompletedTrips: Number(row.jastiper_completed_trips ?? 0),
    fulfillmentMode: row.fulfillment_mode as FulfillmentMode,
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
    status: String(row.status),
    createdAt: String(row.created_at),
    catalogItems: catalogRes.rows.map(mapCatalogRow),
  };
}

export function createTripsRouter(db: Db): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const { mode, country, search, status, mine } = req.query as Record<string, string | undefined>;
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

    let trips = await Promise.all(result.rows.map((row) => serializeTrip(db, row)));
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      trips = trips.filter(
        (t) =>
          t.destinationCity.toLowerCase().includes(q) ||
          t.destinationCountry.toLowerCase().includes(q) ||
          t.originCity.toLowerCase().includes(q) ||
          t.notes.toLowerCase().includes(q) ||
          t.acceptedCategories.toLowerCase().includes(q) ||
          t.jastiperName.toLowerCase().includes(q) ||
          t.catalogItems.some((c) => c.title.toLowerCase().includes(q)),
      );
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

    const inserted = await db.query<{ id: number }>(
      `INSERT INTO trips (
        jastiper_id, fulfillment_mode, origin_city, destination_country, destination_city,
        airport_code, departure_date, close_po_date, return_date, est_ship_date,
        currency_code, exchange_rate_idr, fee_type, fee_value,
        baggage_total_kg, baggage_used_kg, supported_couriers, accepted_categories, notes, cover_image
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,0,$16,$17,$18,$19)
      RETURNING id`,
      [
        user.id,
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

  router.patch('/:id', requireRole('jastiper'), async (req: AuthedRequest, res) => {
    const tripId = Number(req.params.id);
    const existingRes = await db.query('SELECT * FROM trips WHERE id = $1', [tripId]);
    const existing = existingRes.rows[0];
    if (!existing) {
      res.status(404).json({ error: 'Listing jastip tidak ditemukan.' });
      return;
    }
    if (Number(existing.jastiper_id) !== req.user!.id) {
      res.status(403).json({ error: 'Anda tidak memiliki izin mengubah listing ini.' });
      return;
    }

    const { status, baggageTotalKg } = req.body ?? {};
    const nextStatus = ['open', 'closed', 'in_transit', 'completed'].includes(status)
      ? status
      : existing.status;
    const nextQuota =
      baggageTotalKg !== undefined
        ? Math.max(Number(existing.baggage_used_kg), Number(baggageTotalKg))
        : Number(existing.baggage_total_kg);

    await db.query('UPDATE trips SET status = $1, baggage_total_kg = $2 WHERE id = $3', [
      String(nextStatus),
      nextQuota,
      tripId,
    ]);

    const updated = await db.query(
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

    res.json({ trip: await serializeTrip(db, updated.rows[0]) });
  });

  return router;
}
