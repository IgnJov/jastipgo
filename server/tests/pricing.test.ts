import { describe, it, expect } from 'vitest';
import { calculateOrderEstimate } from '../src/domain/pricing.js';

describe('calculateOrderEstimate', () => {
  it('calculates PO Handcarry JPY order under USD 500 with flat fee and DP 50% split', () => {
    const result = calculateOrderEstimate({
      fulfillmentMode: 'po_handcarry',
      currencyCode: 'JPY',
      foreignPrice: 15000,
      quantity: 1,
      weightKg: 1.2,
      exchangeRateIdr: 110,
      feeType: 'flat',
      feeValue: 75000,
      domesticShippingIdr: 25000,
      hasNpwp: true,
    });

    // 15,000 * 110 = 1,650,000
    expect(result.itemSubtotalIdr).toBe(1650000);
    expect(result.jastipFeeIdr).toBe(75000);
    // 2.5% of 1,650,000 = 41,250
    expect(result.escrowFeeIdr).toBe(41250);
    expect(result.domesticShippingIdr).toBe(25000);
    expect(result.totalIdr).toBe(1791250);
    expect(result.dp50AmountIdr).toBe(895625);
    expect(result.remainingAfterDpIdr).toBe(895625);
    expect(result.customsApplicable).toBe(true);
    expect(result.exceedsCustomsThreshold).toBe(false);
    expect(result.estimatedCustomsIdr).toBe(0);
  });

  it('caps Rekber escrow fee at Rp 75.000 and floors at Rp 5.000', () => {
    const cheap = calculateOrderEstimate({
      fulfillmentMode: 'ready_indo',
      currencyCode: 'IDR',
      foreignPrice: 80000,
      quantity: 1,
      weightKg: 0.5,
      exchangeRateIdr: 1,
      feeType: 'flat',
      feeValue: 0,
      domesticShippingIdr: 18000,
    });
    expect(cheap.escrowFeeIdr).toBe(5000);

    const expensive = calculateOrderEstimate({
      fulfillmentMode: 'po_handcarry',
      currencyCode: 'USD',
      foreignPrice: 600,
      quantity: 1,
      weightKg: 1,
      exchangeRateIdr: 16200,
      feeType: 'percent',
      feeValue: 10,
      domesticShippingIdr: 30000,
    });
    // 2.5% of 9,720,000 = 243,000 -> capped at 75,000
    expect(expensive.escrowFeeIdr).toBe(75000);
    expect(expensive.jastipFeeIdr).toBe(972000);
  });

  it('computes per_kg jastip fee accurately', () => {
    const result = calculateOrderEstimate({
      fulfillmentMode: 'po_handcarry',
      currencyCode: 'KRW',
      foreignPrice: 50000,
      quantity: 2,
      weightKg: 0.8,
      exchangeRateIdr: 12,
      feeType: 'per_kg',
      feeValue: 150000,
      domesticShippingIdr: 20000,
    });

    // weight = 0.8 * 2 = 1.6 kg * 150,000 = 240,000
    expect(result.itemSubtotalIdr).toBe(1200000);
    expect(result.jastipFeeIdr).toBe(240000);
  });

  it('flags Bea Cukai duty when PO Handcarry exceeds USD 500 and reflects NPWP rate difference', () => {
    const withNpwp = calculateOrderEstimate({
      fulfillmentMode: 'po_handcarry',
      currencyCode: 'USD',
      foreignPrice: 700,
      quantity: 1,
      weightKg: 1.0,
      exchangeRateIdr: 16000,
      feeType: 'flat',
      feeValue: 200000,
      domesticShippingIdr: 30000,
      hasNpwp: true,
    });

    const withoutNpwp = calculateOrderEstimate({
      fulfillmentMode: 'po_handcarry',
      currencyCode: 'USD',
      foreignPrice: 700,
      quantity: 1,
      weightKg: 1.0,
      exchangeRateIdr: 16000,
      feeType: 'flat',
      feeValue: 200000,
      domesticShippingIdr: 30000,
      hasNpwp: false,
    });

    expect(withNpwp.customsApplicable).toBe(true);
    expect(withNpwp.exceedsCustomsThreshold).toBe(true);
    expect(withNpwp.excessUsd).toBe(200);
    // Excess = USD 200 * 16,000 = Rp 3,200,000
    // Bea Masuk 10% = 320,000; Nilai Impor = 3,520,000
    // PPN 11% = 387,200; PPh NPWP 10% = 352,000 => total = 1,059,200
    expect(withNpwp.estimatedCustomsIdr).toBe(1059200);
    // Without NPWP: PPh 20% = 704,000 => total = 1,411,200
    expect(withoutNpwp.estimatedCustomsIdr).toBe(1411200);
    expect(withoutNpwp.estimatedCustomsIdr).toBeGreaterThan(withNpwp.estimatedCustomsIdr);
  });

  it('bypasses Bea Cukai and forces 1:1 IDR pricing for Ready Indo mode even for expensive items', () => {
    const result = calculateOrderEstimate({
      fulfillmentMode: 'ready_indo',
      currencyCode: 'IDR',
      foreignPrice: 12000000,
      quantity: 1,
      weightKg: 1.5,
      exchangeRateIdr: 999, // should be ignored/normalized to 1 in ready_indo
      feeType: 'flat',
      feeValue: 0,
      domesticShippingIdr: 35000,
    });

    expect(result.effectiveExchangeRateIdr).toBe(1);
    expect(result.itemSubtotalIdr).toBe(12000000);
    expect(result.jastipFeeIdr).toBe(0);
    expect(result.customsApplicable).toBe(false);
    expect(result.exceedsCustomsThreshold).toBe(false);
    expect(result.estimatedCustomsIdr).toBe(0);
  });
});
