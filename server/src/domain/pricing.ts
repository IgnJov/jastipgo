export type FulfillmentMode = 'po_handcarry' | 'ready_indo';

export type CurrencyCode =
  | 'IDR'
  | 'JPY'
  | 'KRW'
  | 'SGD'
  | 'THB'
  | 'EUR'
  | 'USD'
  | 'GBP';

export type FeeType = 'flat' | 'percent' | 'per_kg';

export interface CurrencyRate {
  code: CurrencyCode;
  name: string;
  symbol: string;
  country: string;
  referenceRateIdr: number;
  usdPerUnit: number;
}

export const REFERENCE_RATES: Record<CurrencyCode, CurrencyRate> = {
  IDR: {
    code: 'IDR',
    name: 'Rupiah Indonesia',
    symbol: 'Rp',
    country: 'Indonesia',
    referenceRateIdr: 1,
    usdPerUnit: 1 / 16000,
  },
  JPY: {
    code: 'JPY',
    name: 'Yen Jepang',
    symbol: '¥',
    country: 'Jepang',
    referenceRateIdr: 108,
    usdPerUnit: 1 / 150,
  },
  KRW: {
    code: 'KRW',
    name: 'Won Korea Selatan',
    symbol: '₩',
    country: 'Korea Selatan',
    referenceRateIdr: 12,
    usdPerUnit: 1 / 1380,
  },
  SGD: {
    code: 'SGD',
    name: 'Dolar Singapura',
    symbol: 'S$',
    country: 'Singapura',
    referenceRateIdr: 12100,
    usdPerUnit: 0.75,
  },
  THB: {
    code: 'THB',
    name: 'Baht Thailand',
    symbol: '฿',
    country: 'Thailand',
    referenceRateIdr: 470,
    usdPerUnit: 0.029,
  },
  EUR: {
    code: 'EUR',
    name: 'Euro Eropa',
    symbol: '€',
    country: 'Prancis',
    referenceRateIdr: 17400,
    usdPerUnit: 1.08,
  },
  USD: {
    code: 'USD',
    name: 'Dolar Amerika Serikat',
    symbol: '$',
    country: 'Amerika Serikat',
    referenceRateIdr: 16000,
    usdPerUnit: 1,
  },
  GBP: {
    code: 'GBP',
    name: 'Poundsterling Inggris',
    symbol: '£',
    country: 'Inggris',
    referenceRateIdr: 20400,
    usdPerUnit: 1.27,
  },
};

export interface CostEstimateInput {
  fulfillmentMode: FulfillmentMode;
  currencyCode: CurrencyCode;
  foreignPrice: number;
  quantity: number;
  weightKg: number;
  exchangeRateIdr: number;
  feeType: FeeType;
  feeValue: number;
  domesticShippingIdr: number;
  hasNpwp?: boolean;
}

export interface CostEstimateResult {
  fulfillmentMode: FulfillmentMode;
  currencyCode: CurrencyCode;
  effectiveExchangeRateIdr: number;
  itemSubtotalIdr: number;
  jastipFeeIdr: number;
  escrowFeeIdr: number;
  domesticShippingIdr: number;
  totalIdr: number;
  dp50AmountIdr: number;
  remainingAfterDpIdr: number;
  customsApplicable: boolean;
  estimatedValueUsd: number;
  customsThresholdUsd: number;
  exceedsCustomsThreshold: boolean;
  excessUsd: number;
  estimatedCustomsIdr: number;
  customsBreakdown: {
    beaMasukIdr: number;
    ppnIdr: number;
    pphIdr: number;
  };
}

const CUSTOMS_EXEMPTION_USD = 500;
const ESCROW_RATE = 0.025;
const ESCROW_MIN_IDR = 5000;
const ESCROW_MAX_IDR = 75000;

export function calculateOrderEstimate(input: CostEstimateInput): CostEstimateResult {
  const quantity = Math.max(1, Math.floor(input.quantity || 1));
  const foreignPrice = Math.max(0, Number(input.foreignPrice) || 0);
  const weightKg = Math.max(0, Number(input.weightKg) || 0);
  const feeValue = Math.max(0, Number(input.feeValue) || 0);
  const domesticShippingIdr = Math.max(0, Math.round(Number(input.domesticShippingIdr) || 0));

  const isReadyIndo = input.fulfillmentMode === 'ready_indo' || input.currencyCode === 'IDR';
  const effectiveExchangeRateIdr = isReadyIndo
    ? 1
    : Math.max(1, Number(input.exchangeRateIdr) || REFERENCE_RATES[input.currencyCode].referenceRateIdr);

  const itemSubtotalIdr = Math.round(foreignPrice * quantity * effectiveExchangeRateIdr);

  let jastipFeeIdr = 0;
  if (input.feeType === 'flat') {
    jastipFeeIdr = Math.round(feeValue * quantity);
  } else if (input.feeType === 'percent') {
    jastipFeeIdr = Math.round(itemSubtotalIdr * (feeValue / 100));
  } else if (input.feeType === 'per_kg') {
    jastipFeeIdr = Math.round(weightKg * quantity * feeValue);
  }

  const rawEscrow = Math.round(itemSubtotalIdr * ESCROW_RATE);
  const escrowFeeIdr =
    itemSubtotalIdr === 0 ? 0 : Math.min(ESCROW_MAX_IDR, Math.max(ESCROW_MIN_IDR, rawEscrow));

  const totalIdr = itemSubtotalIdr + jastipFeeIdr + escrowFeeIdr + domesticShippingIdr;
  const dp50AmountIdr = Math.ceil(totalIdr / 2);
  const remainingAfterDpIdr = totalIdr - dp50AmountIdr;

  if (isReadyIndo) {
    return {
      fulfillmentMode: input.fulfillmentMode,
      currencyCode: isReadyIndo ? 'IDR' : input.currencyCode,
      effectiveExchangeRateIdr,
      itemSubtotalIdr,
      jastipFeeIdr,
      escrowFeeIdr,
      domesticShippingIdr,
      totalIdr,
      dp50AmountIdr,
      remainingAfterDpIdr,
      customsApplicable: false,
      estimatedValueUsd: 0,
      customsThresholdUsd: CUSTOMS_EXEMPTION_USD,
      exceedsCustomsThreshold: false,
      excessUsd: 0,
      estimatedCustomsIdr: 0,
      customsBreakdown: { beaMasukIdr: 0, ppnIdr: 0, pphIdr: 0 },
    };
  }

  const rateMeta = REFERENCE_RATES[input.currencyCode];
  const estimatedValueUsd = Number((foreignPrice * quantity * rateMeta.usdPerUnit).toFixed(2));
  const exceedsCustomsThreshold = estimatedValueUsd > CUSTOMS_EXEMPTION_USD;
  const excessUsd = exceedsCustomsThreshold
    ? Number((estimatedValueUsd - CUSTOMS_EXEMPTION_USD).toFixed(2))
    : 0;

  let beaMasukIdr = 0;
  let ppnIdr = 0;
  let pphIdr = 0;

  if (exceedsCustomsThreshold) {
    const usdToIdr =
      input.currencyCode === 'USD'
        ? effectiveExchangeRateIdr
        : REFERENCE_RATES.USD.referenceRateIdr;
    const excessIdr = Math.round(excessUsd * usdToIdr);
    beaMasukIdr = Math.round(excessIdr * 0.1);
    const nilaiImpor = excessIdr + beaMasukIdr;
    ppnIdr = Math.round(nilaiImpor * 0.11);
    const pphRate = input.hasNpwp === false ? 0.2 : 0.1;
    pphIdr = Math.round(nilaiImpor * pphRate);
  }

  const estimatedCustomsIdr = beaMasukIdr + ppnIdr + pphIdr;

  return {
    fulfillmentMode: input.fulfillmentMode,
    currencyCode: input.currencyCode,
    effectiveExchangeRateIdr,
    itemSubtotalIdr,
    jastipFeeIdr,
    escrowFeeIdr,
    domesticShippingIdr,
    totalIdr,
    dp50AmountIdr,
    remainingAfterDpIdr,
    customsApplicable: true,
    estimatedValueUsd,
    customsThresholdUsd: CUSTOMS_EXEMPTION_USD,
    exceedsCustomsThreshold,
    excessUsd,
    estimatedCustomsIdr,
    customsBreakdown: { beaMasukIdr, ppnIdr, pphIdr },
  };
}
