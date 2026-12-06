import type { CurrencyCode, FeeType, FulfillmentMode } from '../types';
import { CURRENCY_META } from './format';

export interface LocalEstimateInput {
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

export interface LocalEstimateResult {
  itemSubtotalIdr: number;
  jastipFeeIdr: number;
  escrowFeeIdr: number;
  domesticShippingIdr: number;
  totalIdr: number;
  dp50AmountIdr: number;
  remainingAfterDpIdr: number;
  customsApplicable: boolean;
  estimatedValueUsd: number;
  exceedsCustomsThreshold: boolean;
  excessUsd: number;
  estimatedCustomsIdr: number;
  beaMasukIdr: number;
  ppnIdr: number;
  pphIdr: number;
}

export function computeLocalEstimate(input: LocalEstimateInput): LocalEstimateResult {
  const qty = Math.max(1, Math.floor(input.quantity || 1));
  const price = Math.max(0, Number(input.foreignPrice) || 0);
  const weight = Math.max(0, Number(input.weightKg) || 0);
  const feeVal = Math.max(0, Number(input.feeValue) || 0);
  const shipping = Math.max(0, Math.round(Number(input.domesticShippingIdr) || 0));

  const isReady = input.fulfillmentMode === 'ready_indo' || input.currencyCode === 'IDR';
  const rate = isReady ? 1 : Math.max(1, Number(input.exchangeRateIdr) || 1);

  const itemSubtotalIdr = Math.round(price * qty * rate);

  let jastipFeeIdr = 0;
  if (input.feeType === 'flat') jastipFeeIdr = Math.round(feeVal * qty);
  else if (input.feeType === 'percent') jastipFeeIdr = Math.round(itemSubtotalIdr * (feeVal / 100));
  else if (input.feeType === 'per_kg') jastipFeeIdr = Math.round(weight * qty * feeVal);

  const rawEscrow = Math.round(itemSubtotalIdr * 0.025);
  const escrowFeeIdr = itemSubtotalIdr === 0 ? 0 : Math.min(75000, Math.max(5000, rawEscrow));
  const totalIdr = itemSubtotalIdr + jastipFeeIdr + escrowFeeIdr + shipping;
  const dp50AmountIdr = Math.ceil(totalIdr / 2);
  const remainingAfterDpIdr = totalIdr - dp50AmountIdr;

  if (isReady) {
    return {
      itemSubtotalIdr,
      jastipFeeIdr,
      escrowFeeIdr,
      domesticShippingIdr: shipping,
      totalIdr,
      dp50AmountIdr,
      remainingAfterDpIdr,
      customsApplicable: false,
      estimatedValueUsd: 0,
      exceedsCustomsThreshold: false,
      excessUsd: 0,
      estimatedCustomsIdr: 0,
      beaMasukIdr: 0,
      ppnIdr: 0,
      pphIdr: 0,
    };
  }

  const meta = CURRENCY_META[input.currencyCode];
  const estimatedValueUsd = Number((price * qty * meta.usdPerUnit).toFixed(2));
  const exceedsCustomsThreshold = estimatedValueUsd > 500;
  const excessUsd = exceedsCustomsThreshold ? Number((estimatedValueUsd - 500).toFixed(2)) : 0;

  let beaMasukIdr = 0;
  let ppnIdr = 0;
  let pphIdr = 0;

  if (exceedsCustomsThreshold) {
    const usdRate = input.currencyCode === 'USD' ? rate : 16000;
    const excessIdr = Math.round(excessUsd * usdRate);
    beaMasukIdr = Math.round(excessIdr * 0.1);
    const nilaiImpor = excessIdr + beaMasukIdr;
    ppnIdr = Math.round(nilaiImpor * 0.11);
    pphIdr = Math.round(nilaiImpor * (input.hasNpwp === false ? 0.2 : 0.1));
  }

  return {
    itemSubtotalIdr,
    jastipFeeIdr,
    escrowFeeIdr,
    domesticShippingIdr: shipping,
    totalIdr,
    dp50AmountIdr,
    remainingAfterDpIdr,
    customsApplicable: true,
    estimatedValueUsd,
    exceedsCustomsThreshold,
    excessUsd,
    estimatedCustomsIdr: beaMasukIdr + ppnIdr + pphIdr,
    beaMasukIdr,
    ppnIdr,
    pphIdr,
  };
}
