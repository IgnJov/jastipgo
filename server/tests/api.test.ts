import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { newDb } from 'pg-mem';
import { createApp } from '../src/app.js';
import type { Db } from '../src/db/connection.js';
import { initSchema } from '../src/db/schema.js';

// Tiny valid 1x1 PNG base64 for receipt upload test
const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('JastipGo Full-Stack API Integration', () => {
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    const mem = newDb();
    const pgAdapter = mem.adapters.createPg();
    const db = new pgAdapter.Pool() as unknown as Db;
    await initSchema(db);
    app = createApp(db);
  });

  async function registerUser(payload: {
    name: string;
    email: string;
    password: string;
    role: 'client' | 'jastiper';
    city: string;
  }) {
    const res = await request(app).post('/api/auth/register').send(payload);
    return res;
  }

  it('registers, logs in, rejects duplicate emails & wrong passwords, and returns /api/auth/me', async () => {
    const reg = await registerUser({
      name: 'Rina Wijaya',
      email: 'rina@example.com',
      password: 'password123',
      role: 'client',
      city: 'Jakarta Selatan',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.token).toBeTruthy();
    expect(reg.body.user.role).toBe('client');

    const dup = await registerUser({
      name: 'Rina 2',
      email: 'rina@example.com',
      password: 'password123',
      role: 'client',
      city: 'Bandung',
    });
    expect(dup.status).toBe(409);

    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'rina@example.com', password: 'wrong' });
    expect(badLogin.status).toBe(401);

    const goodLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'rina@example.com', password: 'password123' });
    expect(goodLogin.status).toBe(200);

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${goodLogin.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('rina@example.com');
  });

  it('creates and filters both PO Handcarry and Ready Indo listings with Etalase items', async () => {
    const jastiper = await registerUser({
      name: 'Budi Traveler',
      email: 'budi@test.id',
      password: 'password123',
      role: 'jastiper',
      city: 'Jakarta',
    });
    const token = jastiper.body.token;

    const poRes = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fulfillmentMode: 'po_handcarry',
        originCity: 'Jakarta (CGK)',
        destinationCountry: 'Jepang',
        destinationCity: 'Tokyo',
        airportCode: 'NRT',
        departureDate: '2026-12-10',
        closePoDate: '2026-12-12',
        returnDate: '2026-12-16',
        estShipDate: '2026-12-18',
        currencyCode: 'JPY',
        exchangeRateIdr: 110,
        feeType: 'flat',
        feeValue: 65000,
        baggageTotalKg: 20,
        acceptedCategories: 'Snacks, Fashion, Skincare',
        notes: 'Belanja di Shinjuku & Don Quijote',
        catalogItems: [
          {
            title: 'Tokyo Banana Original 8pcs',
            category: 'Snacks',
            foreignPrice: 1300,
            estWeightKg: 0.5,
            stockQty: 10,
            description: 'Fresh dari Tokyo Station',
          },
        ],
      });
    expect(poRes.status).toBe(201);
    expect(poRes.body.trip.fulfillmentMode).toBe('po_handcarry');
    expect(poRes.body.trip.catalogItems).toHaveLength(1);

    const readyRes = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fulfillmentMode: 'ready_indo',
        originCity: 'Jakarta Selatan',
        destinationCountry: 'Indonesia',
        destinationCity: 'Jakarta Selatan',
        closePoDate: '2026-12-30',
        estShipDate: '2026-12-07',
        feeType: 'flat',
        feeValue: 0,
        baggageTotalKg: 15,
        supportedCouriers: 'GoSend Instant, Paxel Same-Day, JNE Regular',
        acceptedCategories: 'Oleh-Oleh Jepang Ready Stock',
        notes: 'Barang sudah di Jakarta, langsung kirim kurir lokal',
        catalogItems: [
          {
            title: 'Uji Matcha Tin Ceremonial 40g',
            category: 'Snacks',
            foreignPrice: 185000,
            estWeightKg: 0.3,
            stockQty: 5,
            description: 'Ready stock di Kemang Jakarta',
          },
        ],
      });
    expect(readyRes.status).toBe(201);
    expect(readyRes.body.trip.fulfillmentMode).toBe('ready_indo');
    expect(readyRes.body.trip.currencyCode).toBe('IDR');
    expect(readyRes.body.trip.exchangeRateIdr).toBe(1);

    const onlyReady = await request(app).get('/api/trips?mode=ready_indo');
    expect(onlyReady.status).toBe(200);
    expect(onlyReady.body.trips).toHaveLength(1);
    expect(onlyReady.body.trips[0].fulfillmentMode).toBe('ready_indo');

    const onlyPo = await request(app).get('/api/trips?mode=po_handcarry&country=Jepang');
    expect(onlyPo.status).toBe(200);
    expect(onlyPo.body.trips).toHaveLength(1);
    expect(onlyPo.body.trips[0].airportCode).toBe('NRT');
  });

  it('completes end-to-end PO Handcarry order with DP 50%, receipt upload, pelunasan gate, JNE ship, and escrow payout', async () => {
    const jastiper = await registerUser({
      name: 'Budi Jastip',
      email: 'budi-po@test.id',
      password: 'password123',
      role: 'jastiper',
      city: 'Jakarta',
    });
    const client = await registerUser({
      name: 'Siti Penitip',
      email: 'siti-po@test.id',
      password: 'password123',
      role: 'client',
      city: 'Jakarta Selatan',
    });

    const tripRes = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        fulfillmentMode: 'po_handcarry',
        originCity: 'Jakarta (CGK)',
        destinationCountry: 'Jepang',
        destinationCity: 'Tokyo',
        airportCode: 'NRT',
        departureDate: '2026-12-10',
        closePoDate: '2026-12-12',
        returnDate: '2026-12-16',
        estShipDate: '2026-12-18',
        currencyCode: 'JPY',
        exchangeRateIdr: 110,
        feeType: 'flat',
        feeValue: 100000,
        baggageTotalKg: 10,
        acceptedCategories: 'Fashion',
        notes: 'Tokyo trip',
      });
    const tripId = tripRes.body.trip.id;

    // 1. Client submits order
    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId,
        itemTitle: 'Onitsuka Tiger Mexico 66',
        itemNotes: 'Size 41 warna Birch/Green',
        quantity: 1,
        estWeightKg: 1.5,
        foreignPrice: 15000,
        domesticShippingIdr: 25000,
        shippingAddress: 'Jl. Kemang Raya No. 12, Jakarta Selatan',
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.order.id;
    expect(orderRes.body.order.status).toBe('PENDING_CONFIRMATION');

    // 2. Jastiper confirms -> reserves 1.5 kg
    const confirmRes = await request(app)
      .post(`/api/orders/${orderId}/confirm`)
      .set('Authorization', `Bearer ${jastiper.body.token}`);
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.order.status).toBe('AWAITING_PAYMENT');

    const updatedTrip = await request(app).get(`/api/trips/${tripId}`);
    expect(updatedTrip.body.trip.baggageUsedKg).toBe(1.5);

    // 3. Client pays DP 50% via QRIS
    const payRes = await request(app)
      .post(`/api/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ paymentMethod: 'QRIS', paymentPlan: 'dp_50' });
    expect(payRes.status).toBe(200);
    expect(payRes.body.order.status).toBe('PURCHASING');
    expect(payRes.body.order.escrowStatus).toBe('DP_HELD');
    expect(payRes.body.order.remainingAmountIdr).toBeGreaterThan(0);

    // 4. Jastiper uploads Struk Belanja -> advances to IN_TRANSIT
    const receiptRes = await request(app)
      .post(`/api/orders/${orderId}/receipt`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({ imageDataUrl: TINY_PNG_DATA_URL, actualForeignPrice: 15000, note: 'Dibeli di Ginza' });
    expect(receiptRes.status).toBe(200);
    expect(receiptRes.body.order.status).toBe('IN_TRANSIT');
    expect(receiptRes.body.order.receiptImageUrl).toMatch(/^data:image\/png;base64,/);

    // 5. Shipping MUST be blocked before Pelunasan 50%
    const blockedShip = await request(app)
      .post(`/api/orders/${orderId}/ship`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({ domesticCourier: 'JNE Regular', trackingNumber: 'JNE-9910293' });
    expect(blockedShip.status).toBe(400);
    expect(blockedShip.body.error).toMatch(/pelunasan/i);

    // 6. Client settles remaining 50%
    const settleRes = await request(app)
      .post(`/api/orders/${orderId}/settle`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ paymentMethod: 'VA_BCA' });
    expect(settleRes.status).toBe(200);
    expect(settleRes.body.order.escrowStatus).toBe('HELD');
    expect(settleRes.body.order.remainingAmountIdr).toBe(0);

    // 7. Jastiper ships via JNE Regular
    const shipRes = await request(app)
      .post(`/api/orders/${orderId}/ship`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({ domesticCourier: 'JNE Regular', trackingNumber: 'JNE-9910293' });
    expect(shipRes.status).toBe(200);
    expect(shipRes.body.order.status).toBe('SHIPPED_LOCAL');
    expect(shipRes.body.order.trackingNumber).toBe('JNE-9910293');

    // 8. Client confirms receipt -> escrow released to Jastiper wallet
    const completeRes = await request(app)
      .post(`/api/orders/${orderId}/complete`)
      .set('Authorization', `Bearer ${client.body.token}`);
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.order.status).toBe('COMPLETED');
    expect(completeRes.body.order.escrowStatus).toBe('RELEASED');

    const jastiperMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${jastiper.body.token}`);
    expect(jastiperMe.body.user.walletBalanceIdr).toBe(completeRes.body.order.totalIdr);
  });

  it('completes Ready Indo order directly via manual local courier without international flight step', async () => {
    const jastiper = await registerUser({
      name: 'Nadia Ready',
      email: 'nadia-ready@test.id',
      password: 'password123',
      role: 'jastiper',
      city: 'Bandung',
    });
    const client = await registerUser({
      name: 'Siti Client',
      email: 'siti-ready@test.id',
      password: 'password123',
      role: 'client',
      city: 'Jakarta',
    });

    const tripRes = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        fulfillmentMode: 'ready_indo',
        originCity: 'Bandung',
        destinationCountry: 'Indonesia',
        destinationCity: 'Bandung',
        closePoDate: '2026-12-28',
        estShipDate: '2026-12-07',
        feeType: 'flat',
        feeValue: 0,
        baggageTotalKg: 25,
        supportedCouriers: 'Paxel Same-Day, GoSend Instant',
        acceptedCategories: 'Kuliner & Oleh-Oleh',
        notes: 'Fresh dari Bandung',
      });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId: tripRes.body.trip.id,
        itemTitle: 'Kartika Sari Pisang Bolen Keju',
        itemNotes: '2 kotak fresh',
        quantity: 2,
        estWeightKg: 1,
        foreignPrice: 85000,
        domesticShippingIdr: 22000,
        shippingAddress: 'Jl. Tebet Barat No. 5, Jakarta Selatan',
      });
    const orderId = orderRes.body.order.id;

    await request(app)
      .post(`/api/orders/${orderId}/confirm`)
      .set('Authorization', `Bearer ${jastiper.body.token}`);

    await request(app)
      .post(`/api/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ paymentMethod: 'VA_MANDIRI', paymentPlan: 'full' });

    // Direct local courier dispatch right from PURCHASING (no flight / IN_TRANSIT needed!)
    const shipRes = await request(app)
      .post(`/api/orders/${orderId}/ship`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({ domesticCourier: 'Paxel Same-Day', trackingNumber: 'PXL-884120' });
    expect(shipRes.status).toBe(200);
    expect(shipRes.body.order.status).toBe('SHIPPED_LOCAL');
    expect(shipRes.body.order.fulfillmentMode).toBe('ready_indo');
  });

  it('supports Custom Request (Titip Barang), Ikut Titip, Jastiper Offer, and Offer Acceptance into Rekber Order', async () => {
    const client = await registerUser({
      name: 'Siti Req',
      email: 'siti-req@test.id',
      password: 'password123',
      role: 'client',
      city: 'Jakarta',
    });
    const jastiper = await registerUser({
      name: 'Budi Offer',
      email: 'budi-offer@test.id',
      password: 'password123',
      role: 'jastiper',
      city: 'Jakarta',
    });

    const reqRes = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        fulfillmentMode: 'po_handcarry',
        title: 'Torriden DIVE-IN Serum 50ml',
        targetCountry: 'Korea Selatan',
        currencyCode: 'KRW',
        estForeignPrice: 24000,
        offeredFeeIdr: 45000,
        quantity: 2,
        estWeightKg: 0.4,
        notes: 'Beli di Olive Young Myeongdong',
      });
    expect(reqRes.status).toBe(201);
    const requestId = reqRes.body.request.id;

    const ikut = await request(app)
      .post(`/api/requests/${requestId}/ikut-titip`)
      .set('Authorization', `Bearer ${jastiper.body.token}`);
    expect(ikut.status).toBe(200);
    expect(ikut.body.request.ikutTitipCount).toBe(2);

    const offer = await request(app)
      .post(`/api/requests/${requestId}/offers`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        quotedRateIdr: 12,
        quotedFeeIdr: 40000,
        estReturnDate: '2026-12-19',
        message: 'Siap beli di Olive Young, pulang 19 Des!',
      });
    expect(offer.status).toBe(201);
    const offerId = offer.body.offer.id;

    const accept = await request(app)
      .post(`/api/requests/${requestId}/offers/${offerId}/accept`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ shippingAddress: 'Jl. Senopati No. 18, Jakarta Selatan' });
    expect(accept.status).toBe(201);
    expect(accept.body.order.status).toBe('AWAITING_PAYMENT');
    expect(accept.body.order.itemTitle).toBe('Torriden DIVE-IN Serum 50ml');
  });

  it('supports full trip edit, catalog CRUD with image validation, payment-confirmed stock decrement, and delete guard', async () => {
    const owner = await registerUser({
      name: 'Budi Owner',
      email: 'budi-owner@test.id',
      password: 'password123',
      role: 'jastiper',
      city: 'Jakarta Selatan',
    });
    const otherJastiper = await registerUser({
      name: 'Rina Other',
      email: 'rina-other@test.id',
      password: 'password123',
      role: 'jastiper',
      city: 'Bandung',
    });
    const client = await registerUser({
      name: 'Siti Buyer',
      email: 'siti-buyer@test.id',
      password: 'password123',
      role: 'client',
      city: 'Jakarta Pusat',
    });

    const createRes = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${owner.body.token}`)
      .send({
        fulfillmentMode: 'po_handcarry',
        originCity: 'Jakarta Selatan',
        destinationCountry: 'Jepang',
        destinationCity: 'Tokyo',
        airportCode: 'NRT',
        closePoDate: '2026-12-20',
        returnDate: '2026-12-24',
        estShipDate: '2026-12-26',
        currencyCode: 'JPY',
        exchangeRateIdr: 110,
        feeType: 'flat',
        feeValue: 65000,
        baggageTotalKg: 20,
        notes: 'Initial note',
      });
    expect(createRes.status).toBe(201);
    const tripId = createRes.body.trip.id;

    // Non-owner cannot edit trip
    const forbiddenEdit = await request(app)
      .patch(`/api/trips/${tripId}`)
      .set('Authorization', `Bearer ${otherJastiper.body.token}`)
      .send({ notes: 'Hacked' });
    expect(forbiddenEdit.status).toBe(403);

    // Owner performs full edit
    const editRes = await request(app)
      .patch(`/api/trips/${tripId}`)
      .set('Authorization', `Bearer ${owner.body.token}`)
      .send({
        status: 'open',
        baggageTotalKg: 25,
        closePoDate: '2026-12-21',
        exchangeRateIdr: 115,
        feeValue: 75000,
        notes: 'Updated Tokyo Ginza route',
      });
    expect(editRes.status).toBe(200);
    expect(editRes.body.trip.baggageTotalKg).toBe(25);
    expect(editRes.body.trip.closePoDate).toBe('2026-12-21');
    expect(editRes.body.trip.exchangeRateIdr).toBe(115);
    expect(editRes.body.trip.feeValue).toBe(75000);
    expect(editRes.body.trip.notes).toBe('Updated Tokyo Ginza route');

    // Catalog CRUD: invalid image rejected
    const badImgRes = await request(app)
      .post(`/api/trips/${tripId}/catalog`)
      .set('Authorization', `Bearer ${owner.body.token}`)
      .send({
        title: 'Matcha Uji',
        foreignPrice: 2500,
        imageUrl: 'javascript:alert(1)',
      });
    expect(badImgRes.status).toBe(400);

    // Add catalog item with base64 PNG
    const addCatRes = await request(app)
      .post(`/api/trips/${tripId}/catalog`)
      .set('Authorization', `Bearer ${owner.body.token}`)
      .send({
        title: 'Uji Matcha Ceremonial',
        category: 'Snack & Tea',
        foreignPrice: 2400,
        estWeightKg: 0.4,
        stockQty: 5,
        imageUrl: TINY_PNG_DATA_URL,
        description: 'Langsung dari Kyoto',
      });
    expect(addCatRes.status).toBe(201);
    const itemId = addCatRes.body.item.id;
    expect(addCatRes.body.trip.catalogItems).toHaveLength(1);

    // Edit catalog item
    const editCatRes = await request(app)
      .patch(`/api/trips/${tripId}/catalog/${itemId}`)
      .set('Authorization', `Bearer ${owner.body.token}`)
      .send({ foreignPrice: 2600, stockQty: 4 });
    expect(editCatRes.status).toBe(200);
    expect(editCatRes.body.item.foreignPrice).toBe(2600);
    expect(editCatRes.body.item.stockQty).toBe(4);

    // Client ordering > stockQty is rejected
    const tooManyRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId,
        catalogItemId: itemId,
        itemTitle: 'Uji Matcha Ceremonial',
        quantity: 6,
        estWeightKg: 0.4,
        foreignPrice: 2600,
        shippingAddress: 'Jakarta',
      });
    expect(tooManyRes.status).toBe(400);

    // Client orders quantity 2 -> stock remains 4 until paid
    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId,
        catalogItemId: itemId,
        itemTitle: 'Uji Matcha Ceremonial',
        quantity: 2,
        estWeightKg: 0.4,
        foreignPrice: 2600,
        shippingAddress: 'Jakarta',
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.order.id;

    const tripBeforePay = await request(app).get(`/api/trips/${tripId}`);
    expect(tripBeforePay.body.trip.catalogItems[0].stockQty).toBe(4);

    // Delete trip blocked while active order exists (409)
    const blockedDelete = await request(app)
      .delete(`/api/trips/${tripId}`)
      .set('Authorization', `Bearer ${owner.body.token}`);
    expect(blockedDelete.status).toBe(409);

    // Confirm + Pay DP 50% -> decrements stock from 4 to 2
    await request(app)
      .post(`/api/orders/${orderId}/confirm`)
      .set('Authorization', `Bearer ${owner.body.token}`);
    const payRes = await request(app)
      .post(`/api/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ paymentMethod: 'QRIS', paymentPlan: 'dp_50' });
    expect(payRes.status).toBe(200);

    const tripAfterPay = await request(app).get(`/api/trips/${tripId}`);
    expect(tripAfterPay.body.trip.catalogItems[0].stockQty).toBe(2);

    // Settle remaining 50% -> does NOT decrement stock again
    const settleRes = await request(app)
      .post(`/api/orders/${orderId}/settle`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ paymentMethod: 'QRIS' });
    expect(settleRes.status).toBe(200);

    const tripAfterSettle = await request(app).get(`/api/trips/${tripId}`);
    expect(tripAfterSettle.body.trip.catalogItems[0].stockQty).toBe(2);

    // Delete catalog item works
    const delCatRes = await request(app)
      .delete(`/api/trips/${tripId}/catalog/${itemId}`)
      .set('Authorization', `Bearer ${owner.body.token}`);
    expect(delCatRes.status).toBe(200);
    expect(delCatRes.body.trip.catalogItems).toHaveLength(0);

    // Create another empty trip and delete it cleanly
    const tempTripRes = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${owner.body.token}`)
      .send({
        fulfillmentMode: 'ready_indo',
        originCity: 'Bandung',
        notes: 'Temp Ready Indo',
      });
    const tempTripId = tempTripRes.body.trip.id;
    const delTripRes = await request(app)
      .delete(`/api/trips/${tempTripId}`)
      .set('Authorization', `Bearer ${owner.body.token}`);
    expect(delTripRes.status).toBe(200);

    const missingTrip = await request(app).get(`/api/trips/${tempTripId}`);
    expect(missingTrip.status).toBe(404);
  });
});
