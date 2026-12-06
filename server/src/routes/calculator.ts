import { Router } from 'express';
import {
  calculateOrderEstimate,
  REFERENCE_RATES,
  type CurrencyCode,
  type FeeType,
  type FulfillmentMode,
} from '../domain/pricing.js';

export function createCalculatorRouter(): Router {
  const router = Router();

  router.get('/rates', (_req, res) => {
    res.json({ rates: Object.values(REFERENCE_RATES) });
  });

  router.post('/estimate', (req, res) => {
    const body = req.body ?? {};
    const fulfillmentMode: FulfillmentMode =
      body.fulfillmentMode === 'ready_indo' ? 'ready_indo' : 'po_handcarry';
    const currencyCode: CurrencyCode =
      fulfillmentMode === 'ready_indo'
        ? 'IDR'
        : ((body.currencyCode as CurrencyCode) in REFERENCE_RATES
            ? (body.currencyCode as CurrencyCode)
            : 'JPY');
    const feeType: FeeType = ['flat', 'percent', 'per_kg'].includes(body.feeType)
      ? body.feeType
      : 'flat';

    const estimate = calculateOrderEstimate({
      fulfillmentMode,
      currencyCode,
      foreignPrice: Number(body.foreignPrice ?? 0),
      quantity: Number(body.quantity ?? 1),
      weightKg: Number(body.weightKg ?? 0.5),
      exchangeRateIdr: Number(
        body.exchangeRateIdr ?? REFERENCE_RATES[currencyCode].referenceRateIdr,
      ),
      feeType,
      feeValue: Number(body.feeValue ?? 0),
      domesticShippingIdr: Number(body.domesticShippingIdr ?? 22000),
      hasNpwp: body.hasNpwp !== false,
    });

    res.json({ estimate });
  });

  return router;
}
