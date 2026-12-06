import { Router } from 'express';
import { REFERENCE_RATES, type CurrencyCode } from '../domain/pricing.js';
import {
  AIRPORT_HUBS,
  CANONICAL_CATEGORIES,
  CANONICAL_COURIERS,
  FALLBACK_COUNTRIES,
  FALLBACK_PROVINCES,
  FALLBACK_REGENCIES,
  type CountryLookup,
  type RegionItem,
} from '../data/lookups.js';

interface CachedEntry<T> {
  value: T;
  expiresAt: number;
}

const RATES_TTL_MS = 60 * 60 * 1000; // 1 hour
const REGIONS_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const UPSTREAM_TIMEOUT_MS = 4000;

let ratesCache: CachedEntry<{
  source: 'live' | 'fallback';
  rates: Record<CurrencyCode, number>;
  updatedAt: string;
}> | null = null;

let countriesCache: CachedEntry<CountryLookup[]> | null = null;
const regionsCache = new Map<string, CachedEntry<RegionItem[]>>();

export function resetLookupsCache(): void {
  ratesCache = null;
  countriesCache = null;
  regionsCache.clear();
}

const SUPPORTED_CURRENCIES = new Set<CurrencyCode>([
  'IDR',
  'JPY',
  'KRW',
  'SGD',
  'THB',
  'EUR',
  'USD',
  'GBP',
]);

async function fetchJsonWithTimeout<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function buildFallbackRates(): Record<CurrencyCode, number> {
  return {
    IDR: REFERENCE_RATES.IDR.referenceRateIdr,
    JPY: REFERENCE_RATES.JPY.referenceRateIdr,
    KRW: REFERENCE_RATES.KRW.referenceRateIdr,
    SGD: REFERENCE_RATES.SGD.referenceRateIdr,
    THB: REFERENCE_RATES.THB.referenceRateIdr,
    EUR: REFERENCE_RATES.EUR.referenceRateIdr,
    USD: REFERENCE_RATES.USD.referenceRateIdr,
    GBP: REFERENCE_RATES.GBP.referenceRateIdr,
  };
}

export function createLookupsRouter(): Router {
  const router = Router();

  router.get('/metadata', (_req, res) => {
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=86400');
    res.json({
      categories: CANONICAL_CATEGORIES,
      couriers: CANONICAL_COURIERS,
    });
  });

  router.get('/airports', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const filtered = q
      ? AIRPORT_HUBS.filter(
          (a) =>
            a.iata.toLowerCase().includes(q) ||
            a.city.toLowerCase().includes(q) ||
            a.country.toLowerCase().includes(q) ||
            a.airportName.toLowerCase().includes(q),
        )
      : AIRPORT_HUBS;

    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=86400');
    res.json({ airports: filtered });
  });

  router.get('/countries', async (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const now = Date.now();
    let list: CountryLookup[] | null = null;
    let source: 'live' | 'fallback' = 'live';

    if (countriesCache && countriesCache.expiresAt > now) {
      list = countriesCache.value;
    } else {
      try {
        const data = await fetchJsonWithTimeout<
          Array<{
            cca2?: string;
            name?: { common?: string };
            currencies?: Record<string, unknown>;
          }>
        >('https://restcountries.com/v3.1/all?fields=name,cca2,currencies');

        if (Array.isArray(data) && data.length > 0) {
          const byCode = new Map<string, CountryLookup>();
          for (const fc of FALLBACK_COUNTRIES) {
            byCode.set(fc.code, fc);
          }
          for (const item of data) {
            const code = String(item.cca2 || '').toUpperCase();
            const commonName = String(item.name?.common || '').trim();
            if (!code || !commonName || byCode.has(code)) continue;
            const currKeys = Object.keys(item.currencies ?? {});
            const matchedCurr = currKeys.find((c) =>
              SUPPORTED_CURRENCIES.has(c as CurrencyCode),
            ) as CurrencyCode | undefined;
            byCode.set(code, {
              code,
              name: commonName,
              currencyCode: matchedCurr ?? 'USD',
            });
          }
          list = Array.from(byCode.values());
          countriesCache = { value: list, expiresAt: now + REGIONS_TTL_MS };
        }
      } catch {
        list = null;
      }

      if (!list) {
        source = 'fallback';
        list = FALLBACK_COUNTRIES;
      }
    }

    const filtered = q
      ? list.filter((c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
      : list;

    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=86400');
    res.json({ source, countries: filtered });
  });

  router.get('/rates', async (_req, res) => {
    const now = Date.now();
    if (ratesCache && ratesCache.expiresAt > now) {
      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=3600');
      res.json(ratesCache.value);
      return;
    }

    try {
      const data = await fetchJsonWithTimeout<{
        result?: string;
        rates?: Record<string, number>;
      }>('https://open.er-api.com/v6/latest/IDR');

      if (data.result !== 'success' || !data.rates) {
        throw new Error('Invalid FX payload');
      }

      const raw = data.rates;
      const fallback = buildFallbackRates();
      const codes: CurrencyCode[] = ['IDR', 'JPY', 'KRW', 'SGD', 'THB', 'EUR', 'USD', 'GBP'];
      const computed = { ...fallback };
      let validCount = 0;

      for (const code of codes) {
        if (code === 'IDR') {
          computed.IDR = 1;
          continue;
        }
        const perIdr = Number(raw[code]);
        if (Number.isFinite(perIdr) && perIdr > 0) {
          computed[code] = Math.max(1, Math.round(1 / perIdr));
          validCount += 1;
        }
      }

      if (validCount === 0) {
        throw new Error('No valid FX rates in payload');
      }

      const payload = {
        source: 'live' as const,
        rates: computed,
        updatedAt: new Date().toISOString(),
      };
      ratesCache = { value: payload, expiresAt: now + RATES_TTL_MS };
      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=3600');
      res.json(payload);
    } catch {
      const payload = {
        source: 'fallback' as const,
        rates: buildFallbackRates(),
        updatedAt: new Date().toISOString(),
      };
      res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
      res.json(payload);
    }
  });

  router.get('/regions', async (req, res) => {
    const level = String(req.query.level || 'regencies');
    const parentCode = String(req.query.parentCode || '').trim();
    const q = String(req.query.q || '').trim().toLowerCase();

    if (!['provinces', 'regencies', 'districts'].includes(level)) {
      res.status(400).json({ error: 'Level wilayah tidak valid.' });
      return;
    }
    if (parentCode && !/^\d{2}(\.\d{2})?$/.test(parentCode)) {
      res.status(400).json({ error: 'Format kode wilayah tidak valid.' });
      return;
    }

    const cacheKey = `${level}:${parentCode}`;
    const now = Date.now();
    let items: RegionItem[] | null = null;
    let source: 'live' | 'fallback' = 'live';

    const cached = regionsCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      items = cached.value;
    } else {
      if (level === 'regencies' && !parentCode) {
        // Aggregate all Indonesian Kota/Kabupaten across all provinces
        try {
          const provRes = await fetchJsonWithTimeout<{ data?: RegionItem[] }>(
            'https://wilayah.id/api/provinces.json',
          );
          if (Array.isArray(provRes.data) && provRes.data.length > 0) {
            const regencyBatches = await Promise.allSettled(
              provRes.data.map((p) =>
                fetchJsonWithTimeout<{ data?: RegionItem[] }>(
                  `https://wilayah.id/api/regencies/${encodeURIComponent(p.code)}.json`,
                ),
              ),
            );
            const allRegencies: RegionItem[] = [];
            for (const batch of regencyBatches) {
              if (batch.status === 'fulfilled' && Array.isArray(batch.value.data)) {
                for (const r of batch.value.data) {
                  allRegencies.push({ code: String(r.code), name: String(r.name) });
                }
              }
            }
            if (allRegencies.length > 0) {
              items = allRegencies;
              regionsCache.set(cacheKey, { value: items, expiresAt: now + REGIONS_TTL_MS });
            }
          }
        } catch {
          items = null;
        }
      } else {
        let url: string | null = null;
        if (level === 'provinces') {
          url = 'https://wilayah.id/api/provinces.json';
        } else if (level === 'regencies' && parentCode) {
          url = `https://wilayah.id/api/regencies/${encodeURIComponent(parentCode)}.json`;
        } else if (level === 'districts' && parentCode) {
          url = `https://wilayah.id/api/districts/${encodeURIComponent(parentCode)}.json`;
        }

        if (url) {
          try {
            const data = await fetchJsonWithTimeout<{ data?: RegionItem[] }>(url);
            if (Array.isArray(data.data) && data.data.length > 0) {
              items = data.data.map((r) => ({ code: String(r.code), name: String(r.name) }));
              regionsCache.set(cacheKey, { value: items, expiresAt: now + REGIONS_TTL_MS });
            }
          } catch {
            items = null;
          }
        }
      }

      if (!items) {
        source = 'fallback';
        if (level === 'provinces') {
          items = FALLBACK_PROVINCES;
        } else if (level === 'regencies') {
          items = parentCode
            ? FALLBACK_REGENCIES.filter((r) => r.code.startsWith(`${parentCode}.`))
            : FALLBACK_REGENCIES;
        } else {
          items = [];
        }
      }
    }

    const filtered = q
      ? items.filter((r) => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q))
      : items;

    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=86400');
    res.json({ source, regions: filtered });
  });

  return router;
}
