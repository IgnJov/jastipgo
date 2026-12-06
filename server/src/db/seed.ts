import type { Db } from './connection.js';
import { hashPassword } from '../middleware/auth.js';

export async function seedDatabase(db: Db): Promise<void> {
  const existing = await db.query<{ cnt: string | number }>('SELECT COUNT(*) AS cnt FROM users');
  if (Number(existing.rows[0]?.cnt ?? 0) > 0) return;

  const demoPassword = await hashPassword('demo1234');

  const insertUser = async (
    name: string,
    email: string,
    role: 'client' | 'jastiper',
    city: string,
    phone: string,
    bio: string,
    verified: number,
    rating: number,
    completedTrips: number,
    walletBalanceIdr: number,
  ): Promise<number> => {
    const res = await db.query<{ id: number }>(
      `INSERT INTO users (name, email, password_hash, role, city, phone, bio, verified, rating, completed_trips, wallet_balance_idr)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id`,
      [name, email, demoPassword, role, city, phone, bio, verified, rating, completedTrips, walletBalanceIdr],
    );
    return Number(res.rows[0].id);
  };

  const sitiId = await insertUser(
    'Siti Rahma',
    'siti@jastipgo.id',
    'client',
    'Jakarta Selatan',
    '0812-8890-1122',
    'Pecinta skincare Korea & snack Jepang dari Jakarta.',
    1,
    5.0,
    0,
    0,
  );

  const budiId = await insertUser(
    'Budi Santoso',
    'budi@jastipgo.id',
    'jastiper',
    'Jakarta Selatan',
    '0813-7721-9044',
    'Frequent flyer CGK–NRT & CGK–SIN. Spesialis Uniqlo, Onitsuka Tiger, matcha Kyoto, plus koleksi Ready Indo di Kemang.',
    1,
    4.9,
    18,
    2450000,
  );

  const nadiaId = await insertUser(
    'Nadia Kusuma',
    'nadia@jastipgo.id',
    'jastiper',
    'Bandung',
    '0817-4412-5509',
    'Beauty hunter Olive Young Seoul & spesialis oleh-oleh fresh Bandung ke Jabodetabek via Paxel Same-Day.',
    1,
    4.9,
    14,
    1680000,
  );

  const rezaId = await insertUser(
    'Reza Pratama',
    'reza@jastipgo.id',
    'jastiper',
    'Surabaya',
    '0811-3309-8812',
    'Rutin terbang ke Singapura & Bangkok untuk fashion, snack viral, dan parfum duty-free.',
    1,
    4.8,
    11,
    980000,
  );

  const insertTrip = async (params: unknown[]): Promise<number> => {
    const res = await db.query<{ id: number }>(
      `INSERT INTO trips (
        jastiper_id, fulfillment_mode, origin_city, destination_country, destination_city,
        airport_code, departure_date, close_po_date, return_date, est_ship_date,
        currency_code, exchange_rate_idr, fee_type, fee_value,
        baggage_total_kg, baggage_used_kg, supported_couriers, accepted_categories, notes, cover_image, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, 'open')
      RETURNING id`,
      params,
    );
    return Number(res.rows[0].id);
  };

  const insertItem = async (params: unknown[]): Promise<void> => {
    await db.query(
      `INSERT INTO trip_catalog_items (trip_id, title, category, foreign_price, est_weight_kg, stock_qty, image_url, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      params,
    );
  };

  // 1. Tokyo PO Handcarry
  const tokyoTripId = await insertTrip([
    budiId, 'po_handcarry', 'Jakarta (CGK)', 'Jepang', 'Tokyo', 'NRT',
    '2026-12-10', '2026-12-13', '2026-12-17', '2026-12-19',
    'JPY', 110, 'flat', 65000, 20, 11.5,
    'JNE Regular, J&T Express, Paxel Same-Day, GoSend Instant',
    'Snacks, Fashion, Skincare, Sneakers',
    'Rute belanja: Shinjuku, Ginza, Shibuya Don Quijote, dan Uniqlo Flagship. Semua barang dapat foto struk asli toko.',
    '/images/tokyo-matcha.jpg',
  ]);

  await insertItem([tokyoTripId, 'Onitsuka Tiger Mexico 66 (Birch/Green)', 'Sneakers', 15400, 1.2, 4, '/images/tokyo-matcha.jpg', 'Dibeli langsung di store Ginza / Omotesando lengkap dengan box dan struk.']);
  await insertItem([tokyoTripId, 'Uji Ceremonial Matcha Tin + Tokyo Banana Set', 'Snacks', 3800, 0.7, 8, '/images/tokyo-matcha.jpg', 'Paket oleh-oleh fresh dari Tokyo Station & Uji tea house.']);
  await insertItem([tokyoTripId, 'Uniqlo Round Mini Shoulder Bag (Edisi Jepang)', 'Fashion', 1500, 0.3, 10, '/images/tokyo-matcha.jpg', 'Pilihan warna lengkap Uniqlo Ginza.']);

  // 2. Seoul PO Handcarry
  const seoulTripId = await insertTrip([
    nadiaId, 'po_handcarry', 'Jakarta (CGK)', 'Korea Selatan', 'Seoul', 'ICN',
    '2026-12-11', '2026-12-14', '2026-12-18', '2026-12-20',
    'KRW', 12, 'percent', 10, 18, 9.0,
    'Paxel Same-Day, JNE Regular, J&T Express, GoSend Instant',
    'Skincare, Kosmetik, Fashion, Merch K-Pop',
    'Fokus Olive Young Myeongdong & Seongsu pop-up stores. Tersedia promo bundling 1+1 resmi.',
    '/images/seoul-skincare.jpg',
  ]);
  await insertItem([seoulTripId, 'Olive Young Cica Soothing Toner + Serum Set', 'Skincare', 38000, 0.6, 10, '/images/seoul-skincare.jpg', 'Paket best-seller Olive Young Myeongdong (exp 2028).']);
  await insertItem([seoulTripId, 'Round Lab Birch Juice Moisturizing Serum 50ml', 'Skincare', 26000, 0.3, 12, '/images/seoul-skincare.jpg', 'Original Korea dengan stiker Olive Young Award.']);

  // 3. Singapore PO Handcarry
  const sgTripId = await insertTrip([
    rezaId, 'po_handcarry', 'Surabaya (SUB)', 'Singapura', 'Singapura', 'SIN',
    '2026-12-09', '2026-12-11', '2026-12-13', '2026-12-15',
    'SGD', 12300, 'flat', 45000, 15, 6.5,
    'JNE Regular, J&T Express, Paxel Same-Day',
    'Snacks, Fashion, Parfum, Oleh-Oleh',
    'Orchard Road, Bugis, Mustafa Centre & Jewel Changi Airport. Cepat 3 hari sampai!',
    '/images/singapore-popcorn.jpg',
  ]);
  await insertItem([sgTripId, 'Garrett Popcorn Chicago Mix (Medium Tin)', 'Snacks', 18, 0.8, 6, '/images/singapore-popcorn.jpg', 'Fresh dibuat di Jewel Changi sebelum penerbangan pulang.']);
  await insertItem([sgTripId, 'Charles & Keith Gabine Saddle Bag', 'Fashion', 95, 0.9, 3, '/images/singapore-popcorn.jpg', 'Koleksi terbaru ION Orchard lengkap dustbag.']);

  // 4. Bangkok PO Handcarry
  const bkkTripId = await insertTrip([
    rezaId, 'po_handcarry', 'Jakarta (CGK)', 'Thailand', 'Bangkok', 'BKK',
    '2026-12-14', '2026-12-17', '2026-12-21', '2026-12-23',
    'THB', 485, 'per_kg', 165000, 25, 8.0,
    'JNE Regular, J&T Express, Paxel Same-Day, GoSend Instant',
    'Fashion, Tas, Skincare, Snacks',
    'Platinum Fashion Mall, Siam Square, Gentle Woman & Big C Ratchadamri.',
    '/images/tokyo-matcha.jpg',
  ]);
  await insertItem([bkkTripId, 'Gentle Woman Canvas Tote Bag (Cream)', 'Fashion', 590, 0.5, 8, '/images/tokyo-matcha.jpg', 'Beli resmi di Siam Square Flagship Store.']);

  // 5. Ready Indo Jakarta Selatan
  const readyJktTripId = await insertTrip([
    budiId, 'ready_indo', 'Jakarta Selatan (Kemang)', 'Indonesia', 'Jakarta Selatan', 'READY-JKT',
    '', '2026-12-30', '', '2026-12-07',
    'IDR', 1, 'flat', 0, 30, 4.5,
    'GoSend Instant, GrabExpress, Paxel Same-Day, JNE Regular, Antar Manual',
    'Ready Stock Jepang, Matcha, Fashion',
    'Barang bawaan sendiri sudah READY di Jakarta Selatan (tanpa penerbangan internasional). Harga all-in Rp, langsung kirim hari yang sama lewat kurir lokal.',
    '/images/tokyo-matcha.jpg',
  ]);
  await insertItem([readyJktTripId, 'Uji Ceremonial Matcha Tin 40g (Ready Jakarta)', 'Snacks', 185000, 0.3, 6, '/images/tokyo-matcha.jpg', 'Stok pribadi baru pulang dari Kyoto, segel utuh, siap kirim GoSend / Paxel hari ini.']);
  await insertItem([readyJktTripId, 'Tokyo Banana Original Box 8pcs (Ready Jakarta)', 'Snacks', 215000, 0.6, 4, '/images/tokyo-matcha.jpg', 'Ready di Kemang, simpan suhu dingin, disarankan GoSend Instant / Paxel.']);

  // 6. Ready Indo Bandung
  const readyBdgTripId = await insertTrip([
    nadiaId, 'ready_indo', 'Bandung (Dago)', 'Indonesia', 'Bandung', 'READY-BDG',
    '', '2026-12-28', '', '2026-12-07',
    'IDR', 1, 'flat', 12000, 25, 5.0,
    'Paxel Same-Day, GoSend Instant, J&T Express, Antar Manual',
    'Kuliner Bandung, Pastry, Oleh-Oleh',
    'Belanja langsung pagi hari di Kartika Sari & Tiramisusu Bandung, lalu kirim ke Jabodetabek / Bandung via Paxel Same-Day atau GoSend.',
    '/images/bandung-bolen.jpg',
  ]);
  await insertItem([readyBdgTripId, 'Kartika Sari Pisang Bolen Keju Spesial (Isi 10)', 'Kuliner', 85000, 0.8, 12, '/images/bandung-bolen.jpg', 'Fresh from the oven Dago Bandung. Pengiriman same-day agar tetap renyah.']);
  await insertItem([readyBdgTripId, 'Tiramisusu by Chocomory Original Box', 'Kuliner', 92000, 0.7, 8, '/images/bandung-bolen.jpg', 'Termasuk thermal bag untuk pengiriman Paxel Same-Day.']);

  // 7. Ready Indo Jakarta Pusat
  const readySkincareTripId = await insertTrip([
    nadiaId, 'ready_indo', 'Jakarta Pusat (Menteng)', 'Indonesia', 'Jakarta Pusat', 'READY-JKT',
    '', '2026-12-29', '', '2026-12-07',
    'IDR', 1, 'flat', 0, 20, 3.0,
    'GoSend Instant, GrabExpress, JNE Regular, J&T Express',
    'Skincare Korea Ready Stock',
    'Stok Olive Young pilihan sudah ada di Indonesia, bebas tunggu PO dan bebas Bea Cukai. Bisa langsung checkout & kirim kurir lokal.',
    '/images/seoul-skincare.jpg',
  ]);
  await insertItem([readySkincareTripId, 'Beplain Cica Soothing Toner 200ml (Ready Indo)', 'Skincare', 245000, 0.4, 7, '/images/seoul-skincare.jpg', 'Ready stock 100% ori Olive Young Seoul. Langsung kirim hari ini.']);

  // Custom Requests + Offers
  const insertReq = async (params: unknown[]): Promise<number> => {
    const res = await db.query<{ id: number }>(
      `INSERT INTO custom_requests (
        client_id, fulfillment_mode, title, target_country, currency_code,
        est_foreign_price, offered_fee_idr, quantity, est_weight_kg, reference_url, notes, ikut_titip_count, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'open')
      RETURNING id`,
      params,
    );
    return Number(res.rows[0].id);
  };

  const req1Id = await insertReq([sitiId, 'po_handcarry', 'Onitsuka Tiger Mexico 66 Birch/Green (EU 39)', 'Jepang', 'JPY', 15400, 85000, 1, 1.2, 'https://www.onitsukatiger.com/jp', 'Minta dengan box asli dan struk toko resmi Ginza/Shibuya.', 7]);
  const req2Id = await insertReq([sitiId, 'po_handcarry', 'Torriden DIVE-IN Low Molecular Hyaluronic Serum 50ml (1+1)', 'Korea Selatan', 'KRW', 26000, 45000, 2, 0.5, 'https://global.oliveyoung.com', 'Cari paket promo 1+1 Olive Young Myeongdong.', 12]);
  await insertReq([sitiId, 'ready_indo', 'Kartika Sari Pisang Bolen Cokelat Keju (2 Box Fresh)', 'Indonesia', 'IDR', 85000, 15000, 2, 1.5, '', 'Butuh untuk acara keluarga besok sore, kirim Paxel Same-Day ke Kemang Jakarta Selatan.', 5]);
  await insertReq([sitiId, 'po_handcarry', 'Garrett Popcorn Chicago Mix Jumbo Tin', 'Singapura', 'SGD', 26, 55000, 1, 1.0, '', 'Beli di Changi tepat sebelum flight agar tetap renyah.', 4]);

  await db.query(
    `INSERT INTO request_offers (request_id, jastiper_id, trip_id, quoted_rate_idr, quoted_fee_idr, est_return_date, message, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')`,
    [req1Id, budiId, tokyoTripId, 110, 75000, '2026-12-17', 'Halo Kak Siti! Kebetulan aku ke Onitsuka Tiger Ginza tanggal 12 Des. Kurs Rp 110/JPY, fee Rp 75.000 saja termasuk box & struk asli.'],
  );
  await db.query(
    `INSERT INTO request_offers (request_id, jastiper_id, trip_id, quoted_rate_idr, quoted_fee_idr, est_return_date, message, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')`,
    [req2Id, nadiaId, seoulTripId, 12, 40000, '2026-12-18', 'Siap bantu borong di Olive Young Myeongdong Kak! Pulang 18 Des, kirim 20 Des.'],
  );

  // Sample Orders
  const insertOrder = async (params: unknown[]): Promise<number> => {
    const res = await db.query<{ id: number }>(
      `INSERT INTO orders (
        order_code, fulfillment_mode, client_id, jastiper_id, trip_id,
        item_title, item_notes, quantity, est_weight_kg, currency_code, foreign_price,
        exchange_rate_idr, item_subtotal_idr, jastip_fee_idr, escrow_fee_idr,
        domestic_shipping_idr, total_idr, payment_plan, paid_amount_idr, remaining_amount_idr,
        status, escrow_status, payment_method, receipt_image_url, domestic_courier, tracking_number, shipping_address
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27)
      RETURNING id`,
      params,
    );
    return Number(res.rows[0].id);
  };

  const insertEvent = async (orderId: number, role: string, type: string, note: string) => {
    await db.query(
      'INSERT INTO order_events (order_id, actor_role, event_type, note) VALUES ($1, $2, $3, $4)',
      [orderId, role, type, note],
    );
  };

  const ord1 = await insertOrder([
    'JG-202612-0041', 'po_handcarry', sitiId, budiId, tokyoTripId,
    'Uniqlo Round Mini Shoulder Bag (Olive & Cream)', '2 pcs: 1 warna Olive, 1 warna Natural Cream',
    2, 0.3, 'JPY', 1500, 110, 330000, 130000, 8250, 20000, 488250,
    'full', 0, 488250, 'AWAITING_PAYMENT', 'UNPAID', '', '', '', '', 'Jl. Kemang Raya No. 42, Jakarta Selatan',
  ]);
  await insertEvent(ord1, 'client', 'ORDER_CREATED', 'Titipan PO Handcarry Tokyo diajukan.');
  await insertEvent(ord1, 'jastiper', 'CONFIRMED', 'Slot bagasi 0.6 kg dikonfirmasi oleh Budi Santoso. Silakan pilih Bayar Lunas 100% atau DP 50% via Rekber.');

  const ord2 = await insertOrder([
    'JG-202612-0042', 'po_handcarry', sitiId, budiId, tokyoTripId,
    'Onitsuka Tiger Mexico 66 (Birch/Green EU 39)', 'Lengkap dengan box asli & struk Ginza',
    1, 1.2, 'JPY', 15400, 110, 1694000, 65000, 42350, 25000, 1826350,
    'dp_50', 913175, 913175, 'IN_TRANSIT', 'DP_HELD', 'QRIS', '/images/tokyo-matcha.jpg', '', '', 'Jl. Kemang Raya No. 42, Jakarta Selatan',
  ]);
  await insertEvent(ord2, 'client', 'ORDER_CREATED', 'Titipan PO Handcarry Tokyo diajukan.');
  await insertEvent(ord2, 'jastiper', 'CONFIRMED', 'Slot dikonfirmasi Jastiper.');
  await insertEvent(ord2, 'client', 'PAID_ESCROW', 'DP 50% sebesar Rp 913.175 ditahan aman di Rekber (QRIS).');
  await insertEvent(ord2, 'jastiper', 'RECEIPT_UPLOADED', 'Barang sudah dibeli di Onitsuka Tiger Ginza, foto barang & struk diunggah. Masuk tahap Dibawa Pulang (Handcarry).');

  const ord3 = await insertOrder([
    'JG-202612-0043', 'ready_indo', sitiId, budiId, readyJktTripId,
    'Uji Ceremonial Matcha Tin 40g (Ready Jakarta)', 'Kirim pakai GoSend Instant siang ini ya Kak',
    2, 0.3, 'IDR', 185000, 1, 370000, 0, 9250, 22000, 401250,
    'full', 401250, 0, 'PURCHASING', 'HELD', 'VA_BCA', '', '', '', 'Jl. Kemang Raya No. 42, Jakarta Selatan',
  ]);
  await insertEvent(ord3, 'client', 'ORDER_CREATED', 'Pesanan Ready Indo Jakarta Selatan dibuat (tanpa penerbangan).');
  await insertEvent(ord3, 'jastiper', 'CONFIRMED', 'Stok 2 kaleng dikonfirmasi tersedia di Kemang.');
  await insertEvent(ord3, 'client', 'PAID_ESCROW', 'Pembayaran Lunas Rp 401.250 ditahan aman di Rekber (VA BCA).');

  const ord4 = await insertOrder([
    'JG-202612-0044', 'ready_indo', sitiId, nadiaId, readyBdgTripId,
    'Kartika Sari Pisang Bolen Keju Spesial (Isi 10)', 'Packing aman pakai bubble wrap',
    2, 0.8, 'IDR', 85000, 1, 170000, 24000, 5000, 24000, 223000,
    'full', 223000, 0, 'SHIPPED_LOCAL', 'HELD', 'QRIS', '/images/bandung-bolen.jpg', 'Paxel Same-Day', 'PXL-BDG-8829104', 'Jl. Kemang Raya No. 42, Jakarta Selatan',
  ]);
  await insertEvent(ord4, 'client', 'ORDER_CREATED', 'Pesanan Ready Indo Bandung dibuat.');
  await insertEvent(ord4, 'jastiper', 'CONFIRMED', 'Stok fresh pagi dikonfirmasi Nadia Kusuma.');
  await insertEvent(ord4, 'client', 'PAID_ESCROW', 'Pembayaran Lunas Rp 223.000 ditahan aman di Rekber (QRIS).');
  await insertEvent(ord4, 'jastiper', 'SHIPPED_LOCAL', 'Dikirim via Paxel Same-Day · Resi/Info: PXL-BDG-8829104');
}
