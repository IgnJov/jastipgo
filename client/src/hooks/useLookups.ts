import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { AirportHub, CountryLookup, CurrencyCode, LiveRatesPayload, RegionItem } from '../types';
import { CURRENCY_META } from '../utils/format';

export const DEFAULT_CATEGORIES = [
  'Skincare & Beauty',
  'Snack & Makanan',
  'Fashion & Sepatu',
  'Elektronik & Gadget',
  'Mainan & Koleksi',
  'Obat & Vitamin',
  'Tas & Aksesoris',
  'Perlengkapan Bayi',
  'Oleh-Oleh Lokal',
];

export const DEFAULT_COURIERS = [
  'GoSend Instant',
  'GrabExpress Instant',
  'Paxel Same-Day',
  'JNE Regular',
  'JNE YES',
  'J&T Express',
  'SiCepat',
  'AnterAja',
  'Lalamove',
  'Antar Manual / COD',
];

export const DEFAULT_AIRPORTS: AirportHub[] = [
  { iata: 'NRT', airportName: 'Narita International', city: 'Tokyo', country: 'Jepang', currencyCode: 'JPY' },
  { iata: 'HND', airportName: 'Haneda International', city: 'Tokyo', country: 'Jepang', currencyCode: 'JPY' },
  { iata: 'KIX', airportName: 'Kansai International', city: 'Osaka', country: 'Jepang', currencyCode: 'JPY' },
  { iata: 'ICN', airportName: 'Incheon International', city: 'Seoul', country: 'Korea Selatan', currencyCode: 'KRW' },
  { iata: 'SIN', airportName: 'Changi International', city: 'Singapura', country: 'Singapura', currencyCode: 'SGD' },
  { iata: 'BKK', airportName: 'Suvarnabhumi Airport', city: 'Bangkok', country: 'Thailand', currencyCode: 'THB' },
  { iata: 'CDG', airportName: 'Charles de Gaulle', city: 'Paris', country: 'Prancis', currencyCode: 'EUR' },
  { iata: 'LAX', airportName: 'Los Angeles International', city: 'Los Angeles', country: 'Amerika Serikat', currencyCode: 'USD' },
  { iata: 'LHR', airportName: 'Heathrow Airport', city: 'London', country: 'Inggris', currencyCode: 'GBP' },
  { iata: 'CGK', airportName: 'Soekarno-Hatta International', city: 'Jakarta', country: 'Indonesia', currencyCode: 'IDR' },
  { iata: 'BDO', airportName: 'Husein Sastranegara', city: 'Bandung', country: 'Indonesia', currencyCode: 'IDR' },
  { iata: 'SUB', airportName: 'Juanda International', city: 'Surabaya', country: 'Indonesia', currencyCode: 'IDR' },
];

export const DEFAULT_COUNTRIES: CountryLookup[] = [
  { code: 'JP', name: 'Jepang', currencyCode: 'JPY' },
  { code: 'KR', name: 'Korea Selatan', currencyCode: 'KRW' },
  { code: 'SG', name: 'Singapura', currencyCode: 'SGD' },
  { code: 'TH', name: 'Thailand', currencyCode: 'THB' },
  { code: 'MY', name: 'Malaysia', currencyCode: 'SGD' },
  { code: 'FR', name: 'Prancis', currencyCode: 'EUR' },
  { code: 'NL', name: 'Belanda', currencyCode: 'EUR' },
  { code: 'IT', name: 'Italia', currencyCode: 'EUR' },
  { code: 'DE', name: 'Jerman', currencyCode: 'EUR' },
  { code: 'GB', name: 'Inggris', currencyCode: 'GBP' },
  { code: 'US', name: 'Amerika Serikat', currencyCode: 'USD' },
  { code: 'AU', name: 'Australia', currencyCode: 'USD' },
  { code: 'TW', name: 'Taiwan', currencyCode: 'USD' },
  { code: 'HK', name: 'Hong Kong', currencyCode: 'USD' },
  { code: 'ID', name: 'Indonesia', currencyCode: 'IDR' },
];

export const DEFAULT_CITIES: RegionItem[] = [
  { code: '31.74', name: 'Jakarta Selatan' },
  { code: '31.71', name: 'Jakarta Pusat' },
  { code: '31.73', name: 'Jakarta Barat' },
  { code: '31.75', name: 'Jakarta Timur' },
  { code: '31.72', name: 'Jakarta Utara' },
  { code: '32.73', name: 'Bandung' },
  { code: '32.75', name: 'Bekasi' },
  { code: '32.76', name: 'Depok' },
  { code: '32.71', name: 'Bogor' },
  { code: '36.74', name: 'Tangerang Selatan' },
  { code: '36.71', name: 'Tangerang' },
  { code: '33.74', name: 'Semarang' },
  { code: '34.71', name: 'Yogyakarta' },
  { code: '35.78', name: 'Surabaya' },
  { code: '51.71', name: 'Denpasar' },
  { code: '12.71', name: 'Medan' },
  { code: '73.71', name: 'Makassar' },
];

function buildDefaultRates(): Record<CurrencyCode, number> {
  return {
    IDR: CURRENCY_META.IDR.defaultRate,
    JPY: CURRENCY_META.JPY.defaultRate,
    KRW: CURRENCY_META.KRW.defaultRate,
    SGD: CURRENCY_META.SGD.defaultRate,
    THB: CURRENCY_META.THB.defaultRate,
    EUR: CURRENCY_META.EUR.defaultRate,
    USD: CURRENCY_META.USD.defaultRate,
    GBP: CURRENCY_META.GBP.defaultRate,
  };
}

let cachedLookups: {
  categories: string[];
  couriers: string[];
  airports: AirportHub[];
  countries: CountryLookup[];
  cities: RegionItem[];
  ratesPayload: LiveRatesPayload;
} | null = null;

export function useLookups() {
  const [categories, setCategories] = useState<string[]>(
    cachedLookups?.categories ?? DEFAULT_CATEGORIES,
  );
  const [couriers, setCouriers] = useState<string[]>(
    cachedLookups?.couriers ?? DEFAULT_COURIERS,
  );
  const [airports, setAirports] = useState<AirportHub[]>(
    cachedLookups?.airports ?? DEFAULT_AIRPORTS,
  );
  const [countries, setCountries] = useState<CountryLookup[]>(
    cachedLookups?.countries ?? DEFAULT_COUNTRIES,
  );
  const [cities, setCities] = useState<RegionItem[]>(
    cachedLookups?.cities ?? DEFAULT_CITIES,
  );
  const [ratesPayload, setRatesPayload] = useState<LiveRatesPayload>(
    cachedLookups?.ratesPayload ?? {
      source: 'fallback',
      rates: buildDefaultRates(),
      updatedAt: '',
    },
  );

  useEffect(() => {
    if (cachedLookups) return;
    let active = true;

    async function loadAll() {
      const [metaRes, airportRes, countryRes, ratesRes, regionRes] = await Promise.allSettled([
        typeof api.getLookupsMetadata === 'function' ? api.getLookupsMetadata() : Promise.reject(),
        typeof api.getAirports === 'function' ? api.getAirports() : Promise.reject(),
        typeof api.getCountries === 'function' ? api.getCountries() : Promise.reject(),
        typeof api.getLiveRates === 'function' ? api.getLiveRates() : Promise.reject(),
        typeof api.getRegions === 'function'
          ? api.getRegions('regencies')
          : Promise.reject(),
      ]);

      if (!active) return;

      const nextCategories =
        metaRes.status === 'fulfilled' && metaRes.value.categories.length > 0
          ? metaRes.value.categories
          : DEFAULT_CATEGORIES;
      const nextCouriers =
        metaRes.status === 'fulfilled' && metaRes.value.couriers.length > 0
          ? metaRes.value.couriers
          : DEFAULT_COURIERS;
      const nextAirports =
        airportRes.status === 'fulfilled' && airportRes.value.airports.length > 0
          ? airportRes.value.airports
          : DEFAULT_AIRPORTS;
      const nextCountries =
        countryRes.status === 'fulfilled' && countryRes.value.countries.length > 0
          ? countryRes.value.countries
          : DEFAULT_COUNTRIES;
      const nextRates =
        ratesRes.status === 'fulfilled' && ratesRes.value.rates
          ? ratesRes.value
          : {
              source: 'fallback' as const,
              rates: buildDefaultRates(),
              updatedAt: '',
            };
      const nextCities =
        regionRes.status === 'fulfilled' && regionRes.value.regions.length > 0
          ? regionRes.value.regions
          : DEFAULT_CITIES;

      cachedLookups = {
        categories: nextCategories,
        couriers: nextCouriers,
        airports: nextAirports,
        countries: nextCountries,
        cities: nextCities,
        ratesPayload: nextRates,
      };

      setCategories(nextCategories);
      setCouriers(nextCouriers);
      setAirports(nextAirports);
      setCountries(nextCountries);
      setRatesPayload(nextRates);
      setCities(nextCities);
    }

    void loadAll();
    return () => {
      active = false;
    };
  }, []);

  return {
    categories,
    couriers,
    airports,
    countries,
    cities,
    rates: ratesPayload.rates,
    ratesSource: ratesPayload.source,
  };
}
