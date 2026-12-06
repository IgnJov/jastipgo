import type { CurrencyCode, FeeType } from '../types';

export function formatIDR(amount: number): string {
  const safe = Math.round(Number(amount) || 0);
  return `Rp ${safe.toLocaleString('id-ID')}`;
}

export const CURRENCY_META: Record<
  CurrencyCode,
  { symbol: string; name: string; defaultRate: number; usdPerUnit: number; country: string }
> = {
  IDR: { symbol: 'Rp', name: 'Rupiah (IDR)', defaultRate: 1, usdPerUnit: 1 / 16000, country: 'Indonesia' },
  JPY: { symbol: '¥', name: 'Yen Jepang (JPY)', defaultRate: 110, usdPerUnit: 1 / 150, country: 'Jepang' },
  KRW: { symbol: '₩', name: 'Won Korea (KRW)', defaultRate: 12, usdPerUnit: 1 / 1380, country: 'Korea Selatan' },
  SGD: { symbol: 'S$', name: 'Dolar Singapura (SGD)', defaultRate: 12300, usdPerUnit: 0.75, country: 'Singapura' },
  THB: { symbol: '฿', name: 'Baht Thailand (THB)', defaultRate: 485, usdPerUnit: 0.029, country: 'Thailand' },
  EUR: { symbol: '€', name: 'Euro Eropa (EUR)', defaultRate: 17500, usdPerUnit: 1.08, country: 'Prancis' },
  USD: { symbol: '$', name: 'Dolar AS (USD)', defaultRate: 16200, usdPerUnit: 1, country: 'Amerika Serikat' },
  GBP: { symbol: '£', name: 'Pound Inggris (GBP)', defaultRate: 20600, usdPerUnit: 1.27, country: 'Inggris' },
};

export function formatForeign(amount: number, currency: CurrencyCode): string {
  if (currency === 'IDR') return formatIDR(amount);
  const sym = CURRENCY_META[currency]?.symbol || currency;
  return `${sym}${Number(amount || 0).toLocaleString('id-ID')}`;
}

export function formatFeeLabel(feeType: FeeType, feeValue: number): string {
  if (feeValue <= 0) return 'All-In (Fee Rp 0)';
  if (feeType === 'flat') return `${formatIDR(feeValue)} / item`;
  if (feeType === 'percent') return `${feeValue}% dari harga`;
  return `${formatIDR(feeValue)} / kg`;
}

export function formatDateID(dateStr: string): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}
