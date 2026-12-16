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
        title: 'PO Handcarry Test',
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
        title: 'Ready Indo Test',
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
        title: 'PO Handcarry Test',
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
        title: 'Ready Indo Test',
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
        title: 'PO Handcarry Test',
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
        title: 'Ready Indo Test',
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

  it('handles store price-change/OOS proposals, restores catalog stock on cancel/OOS, freezes escrow on dispute, and updates live Jastiper rating via verified reviews', async () => {
    const jastiper = await registerUser({
      name: 'Budi Trust',
      email: 'budi-trust@test.id',
      password: 'password123',
      role: 'jastiper',
      city: 'Jakarta Selatan',
    });
    const client = await registerUser({
      name: 'Siti Trust',
      email: 'siti-trust@test.id',
      password: 'password123',
      role: 'client',
      city: 'Jakarta Pusat',
    });

    const tripRes = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        title: 'PO Handcarry Test',
        fulfillmentMode: 'po_handcarry',
        originCity: 'Jakarta',
        destinationCountry: 'Jepang',
        destinationCity: 'Tokyo',
        airportCode: 'NRT',
        closePoDate: '2026-12-20',
        returnDate: '2026-12-24',
        estShipDate: '2026-12-26',
        currencyCode: 'JPY',
        exchangeRateIdr: 110,
        feeType: 'flat',
        feeValue: 50000,
        baggageTotalKg: 20,
        catalogItems: [
          {
            title: 'Matcha Uji Tin',
            category: 'Snacks',
            foreignPrice: 2000,
            estWeightKg: 0.5,
            stockQty: 5,
          },
        ],
      });
    const tripId = tripRes.body.trip.id;
    const itemId = tripRes.body.trip.catalogItems[0].id;

    // Order 1: paid catalog order cancelled -> MUST restore stockQty back to 5
    const o1 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId,
        catalogItemId: itemId,
        itemTitle: 'Matcha Uji Tin',
        quantity: 2,
        estWeightKg: 0.5,
        foreignPrice: 2000,
        shippingAddress: 'Jakarta',
      });
    const o1Id = o1.body.order.id;
    await request(app).post(`/api/orders/${o1Id}/confirm`).set('Authorization', `Bearer ${jastiper.body.token}`);
    await request(app)
      .post(`/api/orders/${o1Id}/pay`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ paymentMethod: 'QRIS', paymentPlan: 'full' });

    let tripCheck = await request(app).get(`/api/trips/${tripId}`);
    expect(tripCheck.body.trip.catalogItems[0].stockQty).toBe(3);

    const cancelO1 = await request(app)
      .post(`/api/orders/${o1Id}/cancel`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({ reason: 'Barang habis di toko' });
    expect(cancelO1.status).toBe(200);

    tripCheck = await request(app).get(`/api/trips/${tripId}`);
    expect(tripCheck.body.trip.catalogItems[0].stockQty).toBe(5);

    // Order 2: paid full, then PRICE_CHANGE proposal increases price -> creates remainingAmountIdr top-up
    const o2 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId,
        catalogItemId: itemId,
        itemTitle: 'Matcha Uji Tin',
        quantity: 1,
        estWeightKg: 0.5,
        foreignPrice: 2000,
        shippingAddress: 'Jakarta',
      });
    const o2Id = o2.body.order.id;
    const initialTotal = o2.body.order.totalIdr;
    await request(app).post(`/api/orders/${o2Id}/confirm`).set('Authorization', `Bearer ${jastiper.body.token}`);
    await request(app)
      .post(`/api/orders/${o2Id}/pay`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ paymentMethod: 'QRIS', paymentPlan: 'full' });

    const propRes = await request(app)
      .post(`/api/orders/${o2Id}/proposals`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        proposalType: 'PRICE_CHANGE',
        proposedForeignPrice: 3000,
        reason: 'Harga naik di toko resmi Kyoto',
      });
    expect(propRes.status).toBe(201);
    const propId = propRes.body.proposal.id;

    const acceptProp = await request(app)
      .post(`/api/orders/${o2Id}/proposals/${propId}/respond`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ decision: 'accept' });
    expect(acceptProp.status).toBe(200);
    expect(acceptProp.body.order.totalIdr).toBeGreaterThan(initialTotal);
    expect(acceptProp.body.order.remainingAmountIdr).toBeGreaterThan(0);
    expect(acceptProp.body.order.escrowStatus).toBe('DP_HELD');

    // Settle top-up, upload receipt, ship locally
    await request(app)
      .post(`/api/orders/${o2Id}/settle`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ paymentMethod: 'QRIS' });
    await request(app)
      .post(`/api/orders/${o2Id}/receipt`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({ imageDataUrl: TINY_PNG_DATA_URL, actualForeignPrice: 3000 });
    await request(app)
      .post(`/api/orders/${o2Id}/ship`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({ domesticCourier: 'JNE Regular', trackingNumber: 'JNE-TRUST-1' });

    // Client opens DISPUTE with unboxing photo -> Jastiper responds -> Client resolves & releases
    const openDispute = await request(app)
      .post(`/api/orders/${o2Id}/dispute`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        category: 'DAMAGED',
        description: 'Kaleng penyok sedikit, minta konfirmasi ganti bubble wrap',
        evidenceImageUrl: TINY_PNG_DATA_URL,
      });
    expect(openDispute.status).toBe(201);
    expect(openDispute.body.order.status).toBe('DISPUTED');
    expect(openDispute.body.order.escrowStatus).toBe('HELD');

    const jastiperReply = await request(app)
      .post(`/api/orders/${o2Id}/dispute/respond`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({ action: 'respond', message: 'Siap kirim ulang atau beri voucher' });
    expect(jastiperReply.status).toBe(200);

    const resolveRelease = await request(app)
      .post(`/api/orders/${o2Id}/dispute/resolve`)
      .set('Authorization', `Bearer ${client.body.token}`);
    expect(resolveRelease.status).toBe(200);
    expect(resolveRelease.body.order.status).toBe('COMPLETED');
    expect(resolveRelease.body.order.escrowStatus).toBe('RELEASED');

    // Verified review updates Jastiper rating and appears on trip detail
    const reviewRes = await request(app)
      .post(`/api/orders/${o2Id}/review`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        rating: 4,
        tags: 'Komunikasi Cepat, Struk Jelas',
        comment: 'Respon cepat saat ada kendala kaleng.',
      });
    expect(reviewRes.status).toBe(201);
    expect(reviewRes.body.order.review.rating).toBe(4);

    // Duplicate review blocked (409)
    const dupReview = await request(app)
      .post(`/api/orders/${o2Id}/review`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ rating: 5, comment: 'Duplicate' });
    expect(dupReview.status).toBe(409);

    const tripWithReviews = await request(app).get(`/api/trips/${tripId}`);
    expect(tripWithReviews.body.trip.jastiperRating).toBe(4);
    expect(tripWithReviews.body.trip.recentReviews).toHaveLength(1);
    expect(tripWithReviews.body.trip.reviewCount).toBe(1);

    // Order 3: DP 50% order with price-decrease proposal -> remaining becomes 0 and escrowStatus transitions DP_HELD -> HELD
    const o3 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId,
        catalogItemId: itemId,
        itemTitle: 'Matcha Uji Tin',
        quantity: 2,
        estWeightKg: 0.5,
        foreignPrice: 2000,
        shippingAddress: 'Jakarta',
      });
    const o3Id = o3.body.order.id;
    await request(app).post(`/api/orders/${o3Id}/confirm`).set('Authorization', `Bearer ${jastiper.body.token}`);
    await request(app)
      .post(`/api/orders/${o3Id}/pay`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ paymentMethod: 'QRIS', paymentPlan: 'dp_50' });

    const dropProp = await request(app)
      .post(`/api/orders/${o3Id}/proposals`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        proposalType: 'PRICE_CHANGE',
        proposedForeignPrice: 500,
        reason: 'Promo diskon toko',
      });
    const dropPropId = dropProp.body.proposal.id;
    const acceptDrop = await request(app)
      .post(`/api/orders/${o3Id}/proposals/${dropPropId}/respond`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ decision: 'accept' });
    expect(acceptDrop.status).toBe(200);
    expect(acceptDrop.body.order.remainingAmountIdr).toBe(0);
    expect(acceptDrop.body.order.escrowStatus).toBe('HELD');

    // Receipt upload is locked while a proposal is pending; once withdrawn, client cannot accept the stale proposal
    const staleProp = await request(app)
      .post(`/api/orders/${o3Id}/proposals`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({ proposalType: 'OUT_OF_STOCK', reason: 'Test stale' });
    const stalePropId = staleProp.body.proposal.id;
    const lockedReceipt = await request(app)
      .post(`/api/orders/${o3Id}/receipt`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({ imageDataUrl: TINY_PNG_DATA_URL });
    expect(lockedReceipt.status).toBe(409);

    const withdrawStale = await request(app)
      .delete(`/api/orders/${o3Id}/proposals/${stalePropId}`)
      .set('Authorization', `Bearer ${jastiper.body.token}`);
    expect(withdrawStale.status).toBe(200);

    const acceptStale = await request(app)
      .post(`/api/orders/${o3Id}/proposals/${stalePropId}/respond`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ decision: 'accept' });
    expect(acceptStale.status).toBe(400);
  });

  it('requires PO title on creation, supports searching by title, and filters/sorts Jelajah and Titip Barang', async () => {
    const jastiper = await registerUser({
      name: 'Budi Filter',
      email: 'budi-filter@test.id',
      password: 'password123',
      role: 'jastiper',
      city: 'Jakarta Selatan',
    });
    const client = await registerUser({
      name: 'Siti Filter',
      email: 'siti-filter@test.id',
      password: 'password123',
      role: 'client',
      city: 'Bandung',
    });

    // Missing title MUST return 400
    const missingTitle = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        fulfillmentMode: 'po_handcarry',
        originCity: 'Jakarta',
        destinationCountry: 'Jepang',
        destinationCity: 'Tokyo',
      });
    expect(missingTitle.status).toBe(400);

    // Create two trips with distinct titles, categories, fees, and catalog presence
    const t1 = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        title: 'PO Sneakers & Matcha Ginza',
        fulfillmentMode: 'po_handcarry',
        originCity: 'Jakarta',
        destinationCountry: 'Jepang',
        destinationCity: 'Tokyo',
        airportCode: 'NRT',
        closePoDate: '2026-12-25',
        feeType: 'flat',
        feeValue: 90000,
        baggageTotalKg: 10,
        acceptedCategories: 'Fashion, Snacks',
        catalogItems: [{ title: 'Uji Matcha', category: 'Snacks', foreignPrice: 2000 }],
      });
    expect(t1.status).toBe(201);
    expect(t1.body.trip.title).toBe('PO Sneakers & Matcha Ginza');

    const t2 = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        title: 'PO Skincare Olive Young',
        fulfillmentMode: 'po_handcarry',
        originCity: 'Jakarta',
        destinationCountry: 'Korea Selatan',
        destinationCity: 'Seoul',
        airportCode: 'ICN',
        closePoDate: '2026-12-22',
        feeType: 'flat',
        feeValue: 40000,
        baggageTotalKg: 25,
        acceptedCategories: 'Skincare',
      });
    expect(t2.status).toBe(201);

    // Search by PO title
    const searchTitle = await request(app).get('/api/trips?search=Sneakers');
    expect(searchTitle.status).toBe(200);
    expect(searchTitle.body.trips).toHaveLength(1);
    expect(searchTitle.body.trips[0].title).toBe('PO Sneakers & Matcha Ginza');

    // Filter by category & hasCatalog & sort=lowest_fee
    const catRes = await request(app).get('/api/trips?category=Skincare');
    expect(catRes.body.trips).toHaveLength(1);
    expect(catRes.body.trips[0].id).toBe(t2.body.trip.id);

    const catalogOnly = await request(app).get('/api/trips?hasCatalog=true');
    expect(catalogOnly.body.trips).toHaveLength(1);
    expect(catalogOnly.body.trips[0].id).toBe(t1.body.trip.id);

    const sortLowestFee = await request(app).get('/api/trips?sort=lowest_fee');
    expect(sortLowestFee.body.trips[0].id).toBe(t2.body.trip.id);

    // Custom requests: create 2 requests and test search, country, offerFilter, sort
    const r1 = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        fulfillmentMode: 'po_handcarry',
        title: 'Sepatu Onitsuka Mexico',
        targetCountry: 'Jepang',
        currencyCode: 'JPY',
        estForeignPrice: 15000,
        offeredFeeIdr: 80000,
        notes: 'Size 42',
      });
    const r2 = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        fulfillmentMode: 'po_handcarry',
        title: 'Serum Torriden',
        targetCountry: 'Korea Selatan',
        currencyCode: 'KRW',
        estForeignPrice: 24000,
        offeredFeeIdr: 120000,
        notes: 'Olive Young',
      });

    // Jastiper sends offer on r1
    await request(app)
      .post(`/api/requests/${r1.body.request.id}/offers`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({ quotedRateIdr: 110, quotedFeeIdr: 80000, estReturnDate: '2026-12-24' });

    const reqSearch = await request(app).get('/api/requests?search=Torriden');
    expect(reqSearch.body.requests).toHaveLength(1);
    expect(reqSearch.body.requests[0].id).toBe(r2.body.request.id);

    const reqNoOffers = await request(app).get('/api/requests?offerFilter=no_offers');
    expect(reqNoOffers.body.requests).toHaveLength(1);
    expect(reqNoOffers.body.requests[0].id).toBe(r2.body.request.id);

    const reqHasOffers = await request(app).get('/api/requests?offerFilter=has_offers');
    expect(reqHasOffers.body.requests).toHaveLength(1);
    expect(reqHasOffers.body.requests[0].id).toBe(r1.body.request.id);

    const reqSortFee = await request(app).get('/api/requests?sort=highest_fee');
    expect(reqSortFee.body.requests[0].id).toBe(r2.body.request.id);
  });

  it('blocks duplicate pending store proposals (409), locks receipt upload while pending, and allows withdrawing pending proposal', async () => {
    const jastiper = await registerUser({
      name: 'Jastiper Lock Test',
      email: 'jastiper-lock@test.id',
      password: 'password123',
      role: 'jastiper',
      city: 'Jakarta',
    });
    const client = await registerUser({
      name: 'Client Lock Test',
      email: 'client-lock@test.id',
      password: 'password123',
      role: 'client',
      city: 'Bandung',
    });

    const tripRes = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        title: 'PO Tokyo Lock Test',
        fulfillmentMode: 'po_handcarry',
        originCity: 'Jakarta',
        destinationCountry: 'Jepang',
        destinationCity: 'Tokyo',
        airportCode: 'NRT',
        closePoDate: '2026-12-20',
        returnDate: '2026-12-24',
        estShipDate: '2026-12-26',
        currencyCode: 'JPY',
        exchangeRateIdr: 110,
        feeType: 'flat',
        feeValue: 50000,
        baggageTotalKg: 20,
      });
    expect(tripRes.status).toBe(201);

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId: tripRes.body.trip.id,
        itemTitle: 'Shiseido Sunscreen',
        quantity: 1,
        estWeightKg: 0.5,
        foreignPrice: 3000,
        shippingAddress: 'Jl. Dago No. 1, Bandung',
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.order.id;

    await request(app)
      .post(`/api/orders/${orderId}/confirm`)
      .set('Authorization', `Bearer ${jastiper.body.token}`);
    await request(app)
      .post(`/api/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ paymentMethod: 'QRIS', paymentPlan: 'full' });

    // 1. First store proposal succeeds
    const p1 = await request(app)
      .post(`/api/orders/${orderId}/proposals`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        proposalType: 'PRICE_CHANGE',
        proposedForeignPrice: 3500,
        reason: 'Harga naik di toko',
      });
    expect(p1.status).toBe(201);
    const proposalId = p1.body.proposal.id;

    // 2. Second store proposal while first is still pending -> 409 Conflict
    const p2 = await request(app)
      .post(`/api/orders/${orderId}/proposals`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        proposalType: 'PRICE_CHANGE',
        proposedForeignPrice: 3800,
        reason: 'Double update',
      });
    expect(p2.status).toBe(409);

    // 3. Receipt upload while proposal is pending -> 409 Conflict
    const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const receiptBlocked = await request(app)
      .post(`/api/orders/${orderId}/receipt`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({ imageDataUrl: tinyPng, actualForeignPrice: 3500 });
    expect(receiptBlocked.status).toBe(409);

    // 4. Jastiper withdraws pending proposal -> 200 & logs PROPOSAL_WITHDRAWN
    const withdrawRes = await request(app)
      .delete(`/api/orders/${orderId}/proposals/${proposalId}`)
      .set('Authorization', `Bearer ${jastiper.body.token}`);
    expect(withdrawRes.status).toBe(200);
    expect(withdrawRes.body.order.proposals[0].status).toBe('withdrawn');
    expect(
      withdrawRes.body.order.events.some((ev: { eventType: string }) => ev.eventType === 'PROPOSAL_WITHDRAWN'),
    ).toBe(true);

    // 5. After withdrawing, Jastiper can upload receipt normally
    const receiptOk = await request(app)
      .post(`/api/orders/${orderId}/receipt`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({ imageDataUrl: tinyPng, actualForeignPrice: 3000 });
    expect(receiptOk.status).toBe(200);
    expect(receiptOk.body.order.status).toBe('IN_TRANSIT');
  });

  it('batch-hydrates GET /api/trips, /api/requests, and /api/orders in constant query counts and sets Cache-Control', async () => {
    const mem = newDb();
    const pgAdapter = mem.adapters.createPg();
    const rawDb = new pgAdapter.Pool() as unknown as Db;
    await initSchema(rawDb);

    let queryCount = 0;
    const countingDb: Db = {
      query: ((text: string, params?: unknown[]) => {
        queryCount += 1;
        return rawDb.query(text, params);
      }) as Db['query'],
    };
    const countedApp = createApp(countingDb);

    const jastiper = await request(countedApp).post('/api/auth/register').send({
      name: 'Jastiper Batch',
      email: 'jastiper-batch@test.id',
      password: 'password123',
      role: 'jastiper',
      city: 'Jakarta',
    });
    const client = await request(countedApp).post('/api/auth/register').send({
      name: 'Client Batch',
      email: 'client-batch@test.id',
      password: 'password123',
      role: 'client',
      city: 'Bandung',
    });

    // Create 5 trips + 5 custom requests + 5 orders
    let firstTripId = 0;
    for (let i = 0; i < 5; i += 1) {
      const tRes = await request(countedApp)
        .post('/api/trips')
        .set('Authorization', `Bearer ${jastiper.body.token}`)
        .send({
          title: `PO Batch ${i}`,
          fulfillmentMode: 'po_handcarry',
          originCity: 'Jakarta',
          destinationCountry: 'Jepang',
          destinationCity: 'Tokyo',
          airportCode: 'NRT',
          closePoDate: '2026-12-20',
          returnDate: '2026-12-24',
          estShipDate: '2026-12-26',
          currencyCode: 'JPY',
          exchangeRateIdr: 110,
          feeType: 'flat',
          feeValue: 50000,
          baggageTotalKg: 20,
        });
      if (i === 0) firstTripId = tRes.body.trip.id;

      await request(countedApp)
        .post('/api/requests')
        .set('Authorization', `Bearer ${client.body.token}`)
        .send({
          fulfillmentMode: 'po_handcarry',
          title: `Req Batch ${i}`,
          targetCountry: 'Jepang',
          currencyCode: 'JPY',
          estForeignPrice: 2000,
          offeredFeeIdr: 50000,
        });

      await request(countedApp)
        .post('/api/orders')
        .set('Authorization', `Bearer ${client.body.token}`)
        .send({
          tripId: firstTripId,
          itemTitle: `Order Batch ${i}`,
          quantity: 1,
          estWeightKg: 0.3,
          foreignPrice: 2000,
          shippingAddress: 'Bandung',
        });
    }

    // 1. GET /api/trips (public) -> <= 4 queries (1 trips + 1 catalog + 1 reviews) + public Cache-Control
    queryCount = 0;
    const tripsRes = await request(countedApp).get('/api/trips');
    expect(tripsRes.status).toBe(200);
    expect(tripsRes.body.trips).toHaveLength(5);
    expect(queryCount).toBeLessThanOrEqual(4);
    expect(tripsRes.headers['cache-control']).toContain('s-maxage=15');

    // 2. GET /api/requests (public) -> <= 2 queries (1 requests + 1 offers) + public Cache-Control
    queryCount = 0;
    const reqsRes = await request(countedApp).get('/api/requests');
    expect(reqsRes.status).toBe(200);
    expect(reqsRes.body.requests).toHaveLength(5);
    expect(queryCount).toBeLessThanOrEqual(2);
    expect(reqsRes.headers['cache-control']).toContain('s-maxage=15');

    // 3. GET /api/orders (authenticated) -> <= 6 queries (1 session + 1 orders + 4 batch children)
    queryCount = 0;
    const ordersRes = await request(countedApp)
      .get('/api/orders')
      .set('Authorization', `Bearer ${jastiper.body.token}`);
    expect(ordersRes.status).toBe(200);
    expect(ordersRes.body.orders).toHaveLength(5);
    expect(queryCount).toBeLessThanOrEqual(6);
  });

  it('supports best-effort bulk-confirm and bulk-receipt while skipping locked or ineligible orders', async () => {
    const jastiper = await registerUser({
      name: 'Jastiper Bulk Ops',
      email: 'jastiper-bulk@test.id',
      password: 'password123',
      role: 'jastiper',
      city: 'Jakarta',
    });
    const client = await registerUser({
      name: 'Client Bulk Ops',
      email: 'client-bulk@test.id',
      password: 'password123',
      role: 'client',
      city: 'Bandung',
    });

    const tripRes = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        title: 'PO Tokyo Bulk Test',
        fulfillmentMode: 'po_handcarry',
        originCity: 'Jakarta',
        destinationCountry: 'Jepang',
        destinationCity: 'Tokyo',
        airportCode: 'NRT',
        closePoDate: '2026-12-20',
        returnDate: '2026-12-24',
        estShipDate: '2026-12-26',
        currencyCode: 'JPY',
        exchangeRateIdr: 110,
        feeType: 'flat',
        feeValue: 50000,
        baggageTotalKg: 20,
      });
    const tripId = tripRes.body.trip.id;

    const o1 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId,
        itemTitle: 'Matcha KitKat',
        quantity: 1,
        estWeightKg: 0.3,
        foreignPrice: 1400,
        shippingAddress: 'Bandung',
      });
    const o2 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId,
        itemTitle: 'Matcha KitKat',
        quantity: 2,
        estWeightKg: 0.6,
        foreignPrice: 1400,
        shippingAddress: 'Bandung',
      });
    const o3 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId,
        itemTitle: 'Matcha KitKat',
        quantity: 1,
        estWeightKg: 0.3,
        foreignPrice: 1400,
        shippingAddress: 'Bandung',
      });

    const id1 = o1.body.order.id;
    const id2 = o2.body.order.id;
    const id3 = o3.body.order.id;

    // Confirm o1 and o2 in bulk
    const confirmRes = await request(app)
      .post('/api/orders/bulk-confirm')
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({ orderIds: [id1, id2, 999999] });

    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.succeeded).toHaveLength(2);
    expect(confirmRes.body.succeeded.map((o: { status: string }) => o.status)).toEqual([
      'AWAITING_PAYMENT',
      'AWAITING_PAYMENT',
    ]);
    expect(confirmRes.body.skipped).toHaveLength(1);
    expect(confirmRes.body.skipped[0].orderId).toBe(999999);

    // Client pays o1 and o2 -> both enter PURCHASING
    await request(app)
      .post(`/api/orders/${id1}/pay`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ paymentPlan: 'dp_50' });
    await request(app)
      .post(`/api/orders/${id2}/pay`)
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({ paymentPlan: 'dp_50' });

    // Lock o2 with a pending store proposal
    await request(app)
      .post(`/api/orders/${id2}/proposals`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        proposalType: 'PRICE_CHANGE',
        proposedForeignPrice: 1600,
        reason: 'Harga naik',
      });

    // Bulk upload receipt for [id1 (ready), id2 (locked), id3 (still PENDING_CONFIRMATION)]
    const receiptRes = await request(app)
      .post('/api/orders/bulk-receipt')
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        orderIds: [id1, id2, id3],
        imageDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        note: 'Beli di Don Quijote',
      });

    expect(receiptRes.status).toBe(200);
    expect(receiptRes.body.succeeded).toHaveLength(1);
    expect(receiptRes.body.succeeded[0].id).toBe(id1);
    expect(receiptRes.body.succeeded[0].status).toBe('IN_TRANSIT');
    expect(receiptRes.body.skipped).toHaveLength(2);
    expect(receiptRes.body.skipped.map((s: { orderId: number }) => s.orderId).sort()).toEqual(
      [id2, id3].sort(),
    );
  });

  it('supports optional client sign-in via Guest Mode, placing orders/requests, blocking jastiper-only actions, and upgrading to permanent account', async () => {
    const jastiper = await registerUser({
      name: 'Budi Guest Host',
      email: 'budi-guest-host@test.id',
      password: 'password123',
      role: 'jastiper',
      city: 'Jakarta Selatan',
    });

    const tripRes = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        title: 'PO Guest Friendly Tokyo',
        fulfillmentMode: 'po_handcarry',
        originCity: 'Jakarta Selatan',
        destinationCountry: 'Jepang',
        destinationCity: 'Tokyo',
        airportCode: 'NRT',
        closePoDate: '2026-12-20',
        returnDate: '2026-12-24',
        estShipDate: '2026-12-26',
        currencyCode: 'JPY',
        exchangeRateIdr: 112,
        feeType: 'flat',
        feeValue: 60000,
        baggageTotalKg: 15,
      });
    expect(tripRes.status).toBe(201);
    const tripId = tripRes.body.trip.id;

    // 1. Provision Guest Client session without email/password
    const guestRes = await request(app)
      .post('/api/auth/guest')
      .send({ name: 'Rani Tamu', city: 'Bandung', phone: '08123456789' });
    expect(guestRes.status).toBe(201);
    expect(guestRes.body.token).toBeTruthy();
    expect(guestRes.body.user.role).toBe('client');
    expect(guestRes.body.user.isGuest).toBe(true);
    expect(guestRes.body.user.name).toBe('Rani Tamu');
    const guestToken = guestRes.body.token;
    const guestUserId = guestRes.body.user.id;

    // Guest cannot access Jastiper-only routes
    const forbiddenTrip = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ title: 'Blocked Guest Trip', destinationCountry: 'Jepang', destinationCity: 'Tokyo' });
    expect(forbiddenTrip.status).toBe(403);

    // 2. Guest can place an order directly
    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        tripId,
        itemTitle: 'Shiseido Fino Mask',
        quantity: 1,
        estWeightKg: 0.4,
        foreignPrice: 1200,
        shippingAddress: 'Bandung, Jawa Barat',
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.order.id;

    // Jastiper confirms, Guest pays DP 50%
    await request(app)
      .post(`/api/orders/${orderId}/confirm`)
      .set('Authorization', `Bearer ${jastiper.body.token}`);
    const payRes = await request(app)
      .post(`/api/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ paymentMethod: 'QRIS', paymentPlan: 'dp_50' });
    expect(payRes.status).toBe(200);
    expect(payRes.body.order.escrowStatus).toBe('DP_HELD');

    // 3. Guest can post a custom request
    const reqRes = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        fulfillmentMode: 'po_handcarry',
        title: 'Uji Matcha Gift Box',
        targetCountry: 'Jepang',
        currencyCode: 'JPY',
        estForeignPrice: 3200,
        offeredFeeIdr: 55000,
      });
    expect(reqRes.status).toBe(201);

    // 3b. Reject unauthenticated upgrade (401) and reserved guest email domain (400)
    const unauthUpgrade = await request(app)
      .post('/api/auth/upgrade-guest')
      .send({ name: 'X', email: 'x@test.id', password: 'password123', city: 'Bandung' });
    expect(unauthUpgrade.status).toBe(401);

    const reservedDomainUpgrade = await request(app)
      .post('/api/auth/upgrade-guest')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        name: 'Rani Tamu',
        email: 'spoof@guest.jastipgo.local',
        password: 'password123',
        city: 'Bandung',
      });
    expect(reservedDomainUpgrade.status).toBe(400);

    // 4. Reject upgrade to existing email
    const conflictUpgrade = await request(app)
      .post('/api/auth/upgrade-guest')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        name: 'Rani Tamu',
        email: 'budi-guest-host@test.id',
        password: 'password123',
        city: 'Bandung',
      });
    expect(conflictUpgrade.status).toBe(409);

    // 5. Upgrade guest into permanent Client account, preserving session & order history
    const upgradeRes = await request(app)
      .post('/api/auth/upgrade-guest')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        name: 'Rani Permanen',
        email: 'rani.permanen@test.id',
        password: 'password123',
        city: 'Bandung',
      });
    expect(upgradeRes.status).toBe(200);
    expect(upgradeRes.body.user.id).toBe(guestUserId);
    expect(upgradeRes.body.user.isGuest).toBe(false);
    expect(upgradeRes.body.user.name).toBe('Rani Permanen');

    // Calling upgrade-guest again as permanent account returns 400
    const repeatUpgrade = await request(app)
      .post('/api/auth/upgrade-guest')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        name: 'Rani Again',
        email: 'rani2@test.id',
        password: 'password123',
        city: 'Bandung',
      });
    expect(repeatUpgrade.status).toBe(400);

    // Existing token continues working immediately post-upgrade
    const sameTokenOrders = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${guestToken}`);
    expect(sameTokenOrders.status).toBe(200);
    expect(sameTokenOrders.body.orders.some((o: { id: number }) => o.id === orderId)).toBe(true);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'rani.permanen@test.id', password: 'password123' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.id).toBe(guestUserId);

    const listOrdersRes = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${loginRes.body.token}`);
    expect(listOrdersRes.status).toBe(200);
    expect(listOrdersRes.body.orders.some((o: { id: number }) => o.id === orderId)).toBe(true);
  });

  it('enforces Jastiper allowCustomItems toggle (catalog-only vs custom items allowed)', async () => {
    const jastiper = await registerUser({
      name: 'Budi Catalog Only',
      email: 'budi-catalog-only@test.id',
      password: 'password123',
      role: 'jastiper',
      city: 'Jakarta Selatan',
    });
    const client = await registerUser({
      name: 'Siti Catalog Buyer',
      email: 'siti-catalog-buyer@test.id',
      password: 'password123',
      role: 'client',
      city: 'Jakarta Pusat',
    });

    // 1. Create trip with allowCustomItems = false and 1 catalog item
    const createRes = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        title: 'PO Khusus Etalase Tokyo',
        fulfillmentMode: 'po_handcarry',
        originCity: 'Jakarta Selatan',
        destinationCountry: 'Jepang',
        destinationCity: 'Tokyo',
        airportCode: 'NRT',
        closePoDate: '2026-12-20',
        returnDate: '2026-12-24',
        estShipDate: '2026-12-26',
        currencyCode: 'JPY',
        exchangeRateIdr: 112,
        feeType: 'flat',
        feeValue: 60000,
        baggageTotalKg: 15,
        allowCustomItems: false,
        catalogItems: [
          {
            title: 'Uji Matcha Tin',
            category: 'Snacks',
            foreignPrice: 3000,
            estWeightKg: 0.3,
            stockQty: 5,
          },
        ],
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.trip.allowCustomItems).toBe(false);
    const tripId = createRes.body.trip.id;
    const catalogItemId = createRes.body.trip.catalogItems[0].id;

    // 2. Reject custom item order outside catalog
    const customBlocked = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId,
        itemTitle: 'Custom Unlisted Item',
        quantity: 1,
        estWeightKg: 0.5,
        foreignPrice: 2000,
        shippingAddress: 'Jakarta Pusat',
      });
    expect(customBlocked.status).toBe(400);

    // 3. Accept catalog item order and enforce DB title/price/weight against spoofing
    const catalogOrder = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId,
        catalogItemId,
        itemTitle: 'Spoofed Custom Title',
        quantity: 1,
        estWeightKg: 0.1,
        foreignPrice: 1,
        shippingAddress: 'Jakarta Pusat',
      });
    expect(catalogOrder.status).toBe(201);
    expect(catalogOrder.body.order.itemTitle).toBe('Uji Matcha Tin');
    expect(catalogOrder.body.order.foreignPrice).toBe(3000);
    expect(catalogOrder.body.order.estWeightKg).toBe(0.3);

    // 4. Toggle allowCustomItems to true via PATCH
    const patchRes = await request(app)
      .patch(`/api/trips/${tripId}`)
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({ allowCustomItems: true });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.trip.allowCustomItems).toBe(true);

    // 5. Custom item order now succeeds
    const customAllowed = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId,
        itemTitle: 'Custom Unlisted Item',
        quantity: 1,
        estWeightKg: 0.5,
        foreignPrice: 2000,
        shippingAddress: 'Jakarta Pusat',
      });
    expect(customAllowed.status).toBe(201);
  });

  it('supports grouped multi-item cart checkout via POST /api/orders/batch with 1x domestic shipping and combined baggage validation', async () => {
    const jastiper = await registerUser({
      name: 'Budi Batch Store',
      email: 'budi-batch@test.id',
      password: 'password123',
      role: 'jastiper',
      city: 'Jakarta Selatan',
    });
    const client = await registerUser({
      name: 'Siti Batch Buyer',
      email: 'siti-batch@test.id',
      password: 'password123',
      role: 'client',
      city: 'Jakarta Pusat',
    });

    const tripRes = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${jastiper.body.token}`)
      .send({
        title: 'PO Storefront Batch Tokyo',
        fulfillmentMode: 'po_handcarry',
        originCity: 'Jakarta Selatan',
        destinationCountry: 'Jepang',
        destinationCity: 'Tokyo',
        airportCode: 'NRT',
        closePoDate: '2026-12-20',
        returnDate: '2026-12-24',
        estShipDate: '2026-12-26',
        currencyCode: 'JPY',
        exchangeRateIdr: 114,
        feeType: 'flat',
        feeValue: 65000,
        baggageTotalKg: 2.0,
        allowCustomItems: true,
        catalogItems: [
          {
            title: 'Uji Matcha Tin',
            category: 'Snacks',
            foreignPrice: 3500,
            estWeightKg: 0.5,
            stockQty: 5,
          },
        ],
      });
    expect(tripRes.status).toBe(201);
    const tripId = tripRes.body.trip.id;
    const catalogItemId = tripRes.body.trip.catalogItems[0].id;

    // 1. Reject batch exceeding combined baggage quota (2.5 kg > 2.0 kg)
    const overweightRes = await request(app)
      .post('/api/orders/batch')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId,
        domesticShippingIdr: 25000,
        shippingAddress: 'Jl. Sudirman No. 1, Jakarta Pusat',
        items: [
          { catalogItemId, quantity: 3 }, // 1.5 kg
          { itemTitle: 'Heavy Custom Box', foreignPrice: 2000, quantity: 1, estWeightKg: 1.0 }, // 1.0 kg
        ],
      });
    expect(overweightRes.status).toBe(400);

    // 2. Valid multi-item batch (1 catalog + 1 custom) -> 1x domestic shipping on first order, 0 on sibling
    const batchRes = await request(app)
      .post('/api/orders/batch')
      .set('Authorization', `Bearer ${client.body.token}`)
      .send({
        tripId,
        domesticShippingIdr: 25000,
        shippingAddress: 'Jl. Sudirman No. 1, Jakarta Pusat',
        items: [
          { catalogItemId, quantity: 2, itemTitle: 'Spoofed', foreignPrice: 1, estWeightKg: 0.1 },
          { itemTitle: 'Porter Pouch Custom', foreignPrice: 8000, quantity: 1, estWeightKg: 0.4 },
        ],
      });
    expect(batchRes.status).toBe(201);
    expect(batchRes.body.checkoutGroupId).toBeTruthy();
    expect(batchRes.body.orders).toHaveLength(2);
    const [o1, o2] = batchRes.body.orders;
    expect(o1.checkoutGroupId).toBe(batchRes.body.checkoutGroupId);
    expect(o2.checkoutGroupId).toBe(batchRes.body.checkoutGroupId);
    // Anti-spoofing on catalog item
    expect(o1.itemTitle).toBe('Uji Matcha Tin');
    expect(o1.foreignPrice).toBe(3500);
    // Shared 1x domestic shipping
    expect(o1.domesticShippingIdr).toBe(25000);
    expect(o2.domesticShippingIdr).toBe(0);
  });
});



