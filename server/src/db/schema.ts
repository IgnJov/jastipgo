import type { Db } from './connection.js';

export async function initSchema(db: Db): Promise<void> {
  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('client', 'jastiper')),
      city TEXT NOT NULL DEFAULT 'Jakarta',
      phone TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      verified INTEGER NOT NULL DEFAULT 0,
      rating DOUBLE PRECISION NOT NULL DEFAULT 4.9,
      completed_trips INTEGER NOT NULL DEFAULT 0,
      wallet_balance_idr INTEGER NOT NULL DEFAULT 0,
      is_guest INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS is_guest INTEGER NOT NULL DEFAULT 0`,
    `CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS trips (
      id SERIAL PRIMARY KEY,
      jastiper_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL DEFAULT '',
      fulfillment_mode TEXT NOT NULL DEFAULT 'po_handcarry' CHECK (fulfillment_mode IN ('po_handcarry', 'ready_indo')),
      origin_city TEXT NOT NULL,
      destination_country TEXT NOT NULL,
      destination_city TEXT NOT NULL,
      airport_code TEXT NOT NULL DEFAULT '',
      departure_date TEXT NOT NULL DEFAULT '',
      close_po_date TEXT NOT NULL,
      return_date TEXT NOT NULL DEFAULT '',
      est_ship_date TEXT NOT NULL,
      currency_code TEXT NOT NULL DEFAULT 'JPY',
      exchange_rate_idr DOUBLE PRECISION NOT NULL DEFAULT 1,
      fee_type TEXT NOT NULL DEFAULT 'flat' CHECK (fee_type IN ('flat', 'percent', 'per_kg')),
      fee_value DOUBLE PRECISION NOT NULL DEFAULT 0,
      baggage_total_kg DOUBLE PRECISION NOT NULL DEFAULT 20,
      baggage_used_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
      supported_couriers TEXT NOT NULL DEFAULT 'JNE Regular, J&T Express, Paxel Same-Day, GoSend Instant',
      accepted_categories TEXT NOT NULL DEFAULT 'Umum',
      notes TEXT NOT NULL DEFAULT '',
      cover_image TEXT NOT NULL DEFAULT '',
      allow_custom_items INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'in_transit', 'completed')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `ALTER TABLE trips ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE trips ADD COLUMN IF NOT EXISTS allow_custom_items INTEGER NOT NULL DEFAULT 1`,
    `CREATE TABLE IF NOT EXISTS trip_catalog_items (
      id SERIAL PRIMARY KEY,
      trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Umum',
      foreign_price DOUBLE PRECISION NOT NULL,
      est_weight_kg DOUBLE PRECISION NOT NULL DEFAULT 0.5,
      stock_qty INTEGER NOT NULL DEFAULT 10,
      image_url TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE TABLE IF NOT EXISTS custom_requests (
      id SERIAL PRIMARY KEY,
      client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      fulfillment_mode TEXT NOT NULL DEFAULT 'po_handcarry' CHECK (fulfillment_mode IN ('po_handcarry', 'ready_indo')),
      title TEXT NOT NULL,
      target_country TEXT NOT NULL,
      currency_code TEXT NOT NULL DEFAULT 'JPY',
      est_foreign_price DOUBLE PRECISION NOT NULL,
      offered_fee_idr INTEGER NOT NULL DEFAULT 0,
      quantity INTEGER NOT NULL DEFAULT 1,
      est_weight_kg DOUBLE PRECISION NOT NULL DEFAULT 0.5,
      reference_url TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      ikut_titip_count INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'matched', 'cancelled')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS request_offers (
      id SERIAL PRIMARY KEY,
      request_id INTEGER NOT NULL REFERENCES custom_requests(id) ON DELETE CASCADE,
      jastiper_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      trip_id INTEGER REFERENCES trips(id) ON DELETE SET NULL,
      quoted_rate_idr DOUBLE PRECISION NOT NULL DEFAULT 1,
      quoted_fee_idr INTEGER NOT NULL DEFAULT 0,
      est_return_date TEXT NOT NULL,
      message TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      order_code TEXT NOT NULL UNIQUE,
      fulfillment_mode TEXT NOT NULL DEFAULT 'po_handcarry' CHECK (fulfillment_mode IN ('po_handcarry', 'ready_indo')),
      client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      jastiper_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      trip_id INTEGER REFERENCES trips(id) ON DELETE SET NULL,
      custom_request_id INTEGER REFERENCES custom_requests(id) ON DELETE SET NULL,
      catalog_item_id INTEGER REFERENCES trip_catalog_items(id) ON DELETE SET NULL,
      item_title TEXT NOT NULL,
      item_notes TEXT NOT NULL DEFAULT '',
      quantity INTEGER NOT NULL DEFAULT 1,
      est_weight_kg DOUBLE PRECISION NOT NULL DEFAULT 0.5,
      currency_code TEXT NOT NULL DEFAULT 'JPY',
      foreign_price DOUBLE PRECISION NOT NULL,
      exchange_rate_idr DOUBLE PRECISION NOT NULL DEFAULT 1,
      item_subtotal_idr INTEGER NOT NULL,
      jastip_fee_idr INTEGER NOT NULL,
      escrow_fee_idr INTEGER NOT NULL,
      domestic_shipping_idr INTEGER NOT NULL,
      total_idr INTEGER NOT NULL,
      payment_plan TEXT NOT NULL DEFAULT 'full' CHECK (payment_plan IN ('full', 'dp_50')),
      paid_amount_idr INTEGER NOT NULL DEFAULT 0,
      remaining_amount_idr INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_CONFIRMATION',
      escrow_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (escrow_status IN ('UNPAID', 'DP_HELD', 'HELD', 'RELEASED', 'REFUNDED')),
      payment_method TEXT NOT NULL DEFAULT '',
      receipt_image_url TEXT NOT NULL DEFAULT '',
      actual_foreign_price DOUBLE PRECISION,
      domestic_courier TEXT NOT NULL DEFAULT '',
      tracking_number TEXT NOT NULL DEFAULT '',
      shipping_address TEXT NOT NULL DEFAULT '',
      checkout_group_id TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `ALTER TABLE orders ADD COLUMN IF NOT EXISTS catalog_item_id INTEGER REFERENCES trip_catalog_items(id) ON DELETE SET NULL`,
    `ALTER TABLE orders ADD COLUMN IF NOT EXISTS checkout_group_id TEXT NOT NULL DEFAULT ''`,
    `CREATE TABLE IF NOT EXISTS order_events (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      actor_role TEXT NOT NULL,
      event_type TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS order_proposals (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      proposal_type TEXT NOT NULL CHECK (proposal_type IN ('PRICE_CHANGE', 'SUBSTITUTE_ITEM', 'OUT_OF_STOCK')),
      proposed_title TEXT NOT NULL DEFAULT '',
      proposed_foreign_price DOUBLE PRECISION,
      reason TEXT NOT NULL DEFAULT '',
      photo_url TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'withdrawn')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      resolved_at TIMESTAMPTZ
    )`,
    `CREATE TABLE IF NOT EXISTS order_disputes (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      opened_by_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK (category IN ('DAMAGED', 'WRONG_ITEM', 'COUNTERFEIT', 'NOT_RECEIVED', 'OTHER')),
      description TEXT NOT NULL,
      evidence_image_url TEXT NOT NULL DEFAULT '',
      jastiper_response TEXT NOT NULL DEFAULT '',
      resolution TEXT NOT NULL DEFAULT 'open' CHECK (resolution IN ('open', 'refunded', 'released')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      resolved_at TIMESTAMPTZ
    )`,
    `CREATE TABLE IF NOT EXISTS reviews (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      trip_id INTEGER REFERENCES trips(id) ON DELETE SET NULL,
      client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      jastiper_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_trip_catalog_items_trip_id ON trip_catalog_items (trip_id)`,
    `CREATE INDEX IF NOT EXISTS idx_request_offers_request_id ON request_offers (request_id)`,
    `CREATE INDEX IF NOT EXISTS idx_orders_jastiper_id ON orders (jastiper_id)`,
    `CREATE INDEX IF NOT EXISTS idx_orders_client_id ON orders (client_id)`,
    `CREATE INDEX IF NOT EXISTS idx_order_events_order_id ON order_events (order_id)`,
    `CREATE INDEX IF NOT EXISTS idx_order_proposals_order_id ON order_proposals (order_id)`,
    `CREATE INDEX IF NOT EXISTS idx_order_disputes_order_id ON order_disputes (order_id)`,
    `CREATE INDEX IF NOT EXISTS idx_reviews_jastiper_id ON reviews (jastiper_id)`,
    `CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions (user_id)`,
  ];

  for (const sql of statements) {
    await db.query(sql);
  }

  // Real PostgreSQL-only idempotent upgrades (pg-mem has a partial-index UPDATE bug)
  if (process.env.DATABASE_URL) {
    try {
      const constraintRes = await db.query<{ def: string }>(
        `SELECT pg_get_constraintdef(oid) AS def
         FROM pg_constraint
         WHERE conname = 'order_proposals_status_check'
         LIMIT 1`,
      );
      const def = constraintRes.rows[0]?.def || '';
      if (def && !def.includes('withdrawn')) {
        await db.query(`ALTER TABLE order_proposals DROP CONSTRAINT IF EXISTS order_proposals_status_check`);
        await db.query(
          `ALTER TABLE order_proposals ADD CONSTRAINT order_proposals_status_check CHECK (status IN ('pending', 'accepted', 'declined', 'withdrawn'))`,
        );
      }
      await db.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS order_proposals_one_pending_per_order ON order_proposals (order_id) WHERE status = 'pending'`,
      );
    } catch {
      // Ignore if database does not expose pg_constraint
    }
  }
}
