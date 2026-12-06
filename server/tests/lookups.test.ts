import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import { newDb } from 'pg-mem';
import { createApp } from '../src/app.js';
import type { Db } from '../src/db/connection.js';
import { initSchema } from '../src/db/schema.js';
import { resetLookupsCache } from '../src/routes/lookups.js';

async function makeApp() {
  const mem = newDb();
  const pgAdapter = mem.adapters.createPg();
  const db = new pgAdapter.Pool() as unknown as Db;
  await initSchema(db);
  return createApp(db);
}

describe('GET /api/lookups/*', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetLookupsCache();
  });

  it('returns canonical categories and couriers metadata with Edge cache headers', async () => {
    const app = await makeApp();
    const res = await request(app).get('/api/lookups/metadata');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('s-maxage=86400');
    expect(Array.isArray(res.body.categories)).toBe(true);
    expect(res.body.categories.length).toBeGreaterThanOrEqual(6);
    expect(Array.isArray(res.body.couriers)).toBe(true);
    expect(res.body.couriers).toContain('GoSend Instant');
    expect(res.body.couriers).toContain('JNE Regular');
  });

  it('searches curated international & domestic airport hubs by IATA, city, or country', async () => {
    const app = await makeApp();
    const res = await request(app).get('/api/lookups/airports?q=tokyo');
    expect(res.status).toBe(200);
    expect(res.body.airports.length).toBeGreaterThanOrEqual(2);
    expect(res.body.airports[0]).toMatchObject({
      iata: 'NRT',
      city: 'Tokyo',
      country: 'Jepang',
      currencyCode: 'JPY',
    });

    const iataRes = await request(app).get('/api/lookups/airports?q=ICN');
    expect(iataRes.status).toBe(200);
    expect(iataRes.body.airports[0].city).toBe('Seoul');
  });

  it('fetches live FX rates and gracefully falls back to REFERENCE_RATES on upstream failure', async () => {
    const app = await makeApp();

    // Mock live ExchangeRate-API response (IDR base -> 1 IDR = 0.009 JPY => 1 JPY = ~111 IDR)
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          result: 'success',
          rates: {
            IDR: 1,
            JPY: 1 / 111,
            KRW: 1 / 12,
            SGD: 1 / 12400,
            THB: 1 / 480,
            EUR: 1 / 17600,
            USD: 1 / 16100,
            GBP: 1 / 20500,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const liveRes = await request(app).get('/api/lookups/rates');
    expect(liveRes.status).toBe(200);
    expect(liveRes.body.source).toBe('live');
    expect(liveRes.body.rates.JPY).toBe(111);
    expect(liveRes.headers['cache-control']).toContain('s-maxage=3600');

    // Clear cache and simulate upstream network failure -> fallback
    resetLookupsCache();
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network down'));

    const fallbackRes = await request(app).get('/api/lookups/rates');
    expect(fallbackRes.status).toBe(200);
    expect(fallbackRes.body.source).toBe('fallback');
    expect(fallbackRes.body.rates.JPY).toBeGreaterThan(0);
  });

  it('aggregates all Indonesian regencies across provinces when parentCode is omitted', async () => {
    const app = await makeApp();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/provinces.json')) {
        return new Response(
          JSON.stringify({
            data: [
              { code: '31', name: 'DKI Jakarta' },
              { code: '32', name: 'Jawa Barat' },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/regencies/31.json')) {
        return new Response(
          JSON.stringify({ data: [{ code: '31.74', name: 'Kota Jakarta Selatan' }] }),
          { status: 200 },
        );
      }
      if (url.includes('/regencies/32.json')) {
        return new Response(
          JSON.stringify({ data: [{ code: '32.73', name: 'Kota Bandung' }] }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    });

    const res = await request(app).get('/api/lookups/regions?level=regencies');
    expect(res.status).toBe(200);
    expect(res.body.source).toBe('live');
    expect(res.body.regions).toHaveLength(2);
    expect(res.body.regions.map((r: { name: string }) => r.name)).toContain('Kota Bandung');
  });

  it('returns curated + live countries list with currency mapping on /api/lookups/countries', async () => {
    const app = await makeApp();
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Offline'));

    const res = await request(app).get('/api/lookups/countries?q=jepang');
    expect(res.status).toBe(200);
    expect(res.body.countries.length).toBeGreaterThanOrEqual(1);
    expect(res.body.countries[0]).toMatchObject({
      code: 'JP',
      name: 'Jepang',
      currencyCode: 'JPY',
    });
  });
});
