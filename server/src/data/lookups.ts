import type { CurrencyCode } from '../domain/pricing.js';

export interface AirportHub {
  iata: string;
  airportName: string;
  city: string;
  country: string;
  currencyCode: CurrencyCode;
}

export interface RegionItem {
  code: string;
  name: string;
}

export const CANONICAL_CATEGORIES: string[] = [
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

export const CANONICAL_COURIERS: string[] = [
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

export const AIRPORT_HUBS: AirportHub[] = [
  // Jepang
  { iata: 'NRT', airportName: 'Narita International', city: 'Tokyo', country: 'Jepang', currencyCode: 'JPY' },
  { iata: 'HND', airportName: 'Haneda International', city: 'Tokyo', country: 'Jepang', currencyCode: 'JPY' },
  { iata: 'KIX', airportName: 'Kansai International', city: 'Osaka', country: 'Jepang', currencyCode: 'JPY' },
  { iata: 'FUK', airportName: 'Fukuoka Airport', city: 'Fukuoka', country: 'Jepang', currencyCode: 'JPY' },
  { iata: 'CTS', airportName: 'New Chitose Airport', city: 'Sapporo', country: 'Jepang', currencyCode: 'JPY' },
  // Korea Selatan
  { iata: 'ICN', airportName: 'Incheon International', city: 'Seoul', country: 'Korea Selatan', currencyCode: 'KRW' },
  { iata: 'GMP', airportName: 'Gimpo International', city: 'Seoul', country: 'Korea Selatan', currencyCode: 'KRW' },
  { iata: 'PUS', airportName: 'Gimhae International', city: 'Busan', country: 'Korea Selatan', currencyCode: 'KRW' },
  // Singapura & Asia Tenggara
  { iata: 'SIN', airportName: 'Changi International', city: 'Singapura', country: 'Singapura', currencyCode: 'SGD' },
  { iata: 'BKK', airportName: 'Suvarnabhumi Airport', city: 'Bangkok', country: 'Thailand', currencyCode: 'THB' },
  { iata: 'DMK', airportName: 'Don Mueang International', city: 'Bangkok', country: 'Thailand', currencyCode: 'THB' },
  { iata: 'KUL', airportName: 'Kuala Lumpur International', city: 'Kuala Lumpur', country: 'Malaysia', currencyCode: 'SGD' },
  // Eropa & Inggris
  { iata: 'CDG', airportName: 'Charles de Gaulle', city: 'Paris', country: 'Prancis', currencyCode: 'EUR' },
  { iata: 'AMS', airportName: 'Amsterdam Schiphol', city: 'Amsterdam', country: 'Belanda', currencyCode: 'EUR' },
  { iata: 'FCO', airportName: 'Leonardo da Vinci–Fiumicino', city: 'Roma', country: 'Italia', currencyCode: 'EUR' },
  { iata: 'FRA', airportName: 'Frankfurt Airport', city: 'Frankfurt', country: 'Jerman', currencyCode: 'EUR' },
  { iata: 'LHR', airportName: 'Heathrow Airport', city: 'London', country: 'Inggris', currencyCode: 'GBP' },
  // Amerika & Australia
  { iata: 'LAX', airportName: 'Los Angeles International', city: 'Los Angeles', country: 'Amerika Serikat', currencyCode: 'USD' },
  { iata: 'JFK', airportName: 'John F. Kennedy International', city: 'New York', country: 'Amerika Serikat', currencyCode: 'USD' },
  { iata: 'SFO', airportName: 'San Francisco International', city: 'San Francisco', country: 'Amerika Serikat', currencyCode: 'USD' },
  { iata: 'SYD', airportName: 'Sydney Kingsford Smith', city: 'Sydney', country: 'Australia', currencyCode: 'USD' },
  { iata: 'MEL', airportName: 'Melbourne Tullamarine', city: 'Melbourne', country: 'Australia', currencyCode: 'USD' },
  // Indonesia (Domestik / Ready Indo)
  { iata: 'CGK', airportName: 'Soekarno-Hatta International', city: 'Jakarta', country: 'Indonesia', currencyCode: 'IDR' },
  { iata: 'BDO', airportName: 'Husein Sastranegara', city: 'Bandung', country: 'Indonesia', currencyCode: 'IDR' },
  { iata: 'SUB', airportName: 'Juanda International', city: 'Surabaya', country: 'Indonesia', currencyCode: 'IDR' },
  { iata: 'DPS', airportName: 'Ngurah Rai International', city: 'Denpasar', country: 'Indonesia', currencyCode: 'IDR' },
  { iata: 'YIA', airportName: 'Yogyakarta International', city: 'Yogyakarta', country: 'Indonesia', currencyCode: 'IDR' },
  { iata: 'KNO', airportName: 'Kualanamu International', city: 'Medan', country: 'Indonesia', currencyCode: 'IDR' },
  { iata: 'UPG', airportName: 'Sultan Hasanuddin', city: 'Makassar', country: 'Indonesia', currencyCode: 'IDR' },
];

export const FALLBACK_PROVINCES: RegionItem[] = [
  { code: '31', name: 'DKI Jakarta' },
  { code: '32', name: 'Jawa Barat' },
  { code: '36', name: 'Banten' },
  { code: '33', name: 'Jawa Tengah' },
  { code: '34', name: 'DI Yogyakarta' },
  { code: '35', name: 'Jawa Timur' },
  { code: '51', name: 'Bali' },
  { code: '12', name: 'Sumatera Utara' },
  { code: '13', name: 'Sumatera Barat' },
  { code: '14', name: 'Riau' },
  { code: '16', name: 'Sumatera Selatan' },
  { code: '21', name: 'Kepulauan Riau' },
  { code: '61', name: 'Kalimantan Barat' },
  { code: '64', name: 'Kalimantan Timur' },
  { code: '73', name: 'Sulawesi Selatan' },
];

export const FALLBACK_REGENCIES: RegionItem[] = [
  { code: '31.74', name: 'Kota Jakarta Selatan' },
  { code: '31.71', name: 'Kota Jakarta Pusat' },
  { code: '31.73', name: 'Kota Jakarta Barat' },
  { code: '31.75', name: 'Kota Jakarta Timur' },
  { code: '31.72', name: 'Kota Jakarta Utara' },
  { code: '32.73', name: 'Kota Bandung' },
  { code: '32.75', name: 'Kota Bekasi' },
  { code: '32.76', name: 'Kota Depok' },
  { code: '32.71', name: 'Kota Bogor' },
  { code: '32.04', name: 'Kabupaten Bandung' },
  { code: '32.77', name: 'Kota Cimahi' },
  { code: '36.74', name: 'Kota Tangerang Selatan' },
  { code: '36.71', name: 'Kota Tangerang' },
  { code: '36.03', name: 'Kabupaten Tangerang' },
  { code: '33.74', name: 'Kota Semarang' },
  { code: '33.72', name: 'Kota Surakarta (Solo)' },
  { code: '34.71', name: 'Kota Yogyakarta' },
  { code: '34.04', name: 'Kabupaten Sleman' },
  { code: '35.78', name: 'Kota Surabaya' },
  { code: '35.73', name: 'Kota Malang' },
  { code: '35.15', name: 'Kabupaten Sidoarjo' },
  { code: '51.71', name: 'Kota Denpasar' },
  { code: '51.03', name: 'Kabupaten Badung' },
  { code: '12.71', name: 'Kota Medan' },
  { code: '13.71', name: 'Kota Padang' },
  { code: '14.71', name: 'Kota Pekanbaru' },
  { code: '16.71', name: 'Kota Palembang' },
  { code: '21.71', name: 'Kota Batam' },
  { code: '61.71', name: 'Kota Pontianak' },
  { code: '64.71', name: 'Kota Balikpapan' },
  { code: '73.71', name: 'Kota Makassar' },
];

export interface CountryLookup {
  code: string;
  name: string;
  currencyCode: CurrencyCode;
}

export const FALLBACK_COUNTRIES: CountryLookup[] = [
  { code: 'JP', name: 'Jepang', currencyCode: 'JPY' },
  { code: 'KR', name: 'Korea Selatan', currencyCode: 'KRW' },
  { code: 'SG', name: 'Singapura', currencyCode: 'SGD' },
  { code: 'TH', name: 'Thailand', currencyCode: 'THB' },
  { code: 'MY', name: 'Malaysia', currencyCode: 'SGD' },
  { code: 'FR', name: 'Prancis', currencyCode: 'EUR' },
  { code: 'NL', name: 'Belanda', currencyCode: 'EUR' },
  { code: 'IT', name: 'Italia', currencyCode: 'EUR' },
  { code: 'DE', name: 'Jerman', currencyCode: 'EUR' },
  { code: 'ES', name: 'Spanyol', currencyCode: 'EUR' },
  { code: 'GB', name: 'Inggris', currencyCode: 'GBP' },
  { code: 'US', name: 'Amerika Serikat', currencyCode: 'USD' },
  { code: 'AU', name: 'Australia', currencyCode: 'USD' },
  { code: 'TW', name: 'Taiwan', currencyCode: 'USD' },
  { code: 'HK', name: 'Hong Kong', currencyCode: 'USD' },
  { code: 'CN', name: 'Tiongkok', currencyCode: 'USD' },
  { code: 'VN', name: 'Vietnam', currencyCode: 'USD' },
  { code: 'PH', name: 'Filipina', currencyCode: 'USD' },
  { code: 'CH', name: 'Swiss', currencyCode: 'EUR' },
  { code: 'TR', name: 'Turki', currencyCode: 'USD' },
  { code: 'AE', name: 'Uni Emirat Arab', currencyCode: 'USD' },
  { code: 'SA', name: 'Arab Saudi', currencyCode: 'USD' },
  { code: 'CA', name: 'Kanada', currencyCode: 'USD' },
  { code: 'NZ', name: 'Selandia Baru', currencyCode: 'USD' },
  { code: 'ID', name: 'Indonesia', currencyCode: 'IDR' },
];
