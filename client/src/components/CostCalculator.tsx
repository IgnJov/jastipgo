import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Package,
  Plane,
  ShieldCheck,
} from 'lucide-react';
import type { CurrencyCode, FeeType, FulfillmentMode } from '../types';
import { useLookups } from '../hooks/useLookups';
import { CURRENCY_META, formatForeign, formatIDR } from '../utils/format';
import { computeLocalEstimate } from '../utils/pricing';

interface CostCalculatorProps {
  compact?: boolean;
}

const FOREIGN_CURRENCIES: CurrencyCode[] = ['JPY', 'KRW', 'SGD', 'THB', 'EUR', 'USD', 'GBP'];

export function CostCalculator({ compact = false }: CostCalculatorProps) {
  const { rates: liveRates, ratesSource } = useLookups();
  const [mode, setMode] = useState<FulfillmentMode>('po_handcarry');
  const [currency, setCurrency] = useState<CurrencyCode>('JPY');
  const [foreignPrice, setForeignPrice] = useState<number>(15000);
  const [exchangeRateIdr, setExchangeRateIdr] = useState<number>(CURRENCY_META.JPY.defaultRate);
  const [quantity, setQuantity] = useState<number>(1);
  const [weightKg, setWeightKg] = useState<number>(1.0);
  const [feeType, setFeeType] = useState<FeeType>('flat');
  const [feeValue, setFeeValue] = useState<number>(65000);
  const [domesticShippingIdr, setDomesticShippingIdr] = useState<number>(25000);
  const [hasNpwp, setHasNpwp] = useState<boolean>(true);
  const [rateEditedManually, setRateEditedManually] = useState<boolean>(false);

  useEffect(() => {
    if (
      !rateEditedManually &&
      mode === 'po_handcarry' &&
      ratesSource === 'live' &&
      liveRates[currency]
    ) {
      setExchangeRateIdr(liveRates[currency]);
    }
  }, [rateEditedManually, ratesSource, liveRates, currency, mode]);

  const handleModeChange = (nextMode: FulfillmentMode) => {
    setMode(nextMode);
    setRateEditedManually(false);
    if (nextMode === 'ready_indo') {
      setCurrency('IDR');
      setForeignPrice(185000);
      setExchangeRateIdr(1);
      setFeeType('flat');
      setFeeValue(0);
      setDomesticShippingIdr(22000);
    } else {
      setCurrency('JPY');
      setForeignPrice(15000);
      setExchangeRateIdr(liveRates.JPY ?? CURRENCY_META.JPY.defaultRate);
      setFeeType('flat');
      setFeeValue(65000);
      setDomesticShippingIdr(25000);
    }
  };

  const handleCurrencyChange = (nextCurrency: CurrencyCode) => {
    setCurrency(nextCurrency);
    setRateEditedManually(false);
    setExchangeRateIdr(liveRates[nextCurrency] ?? CURRENCY_META[nextCurrency].defaultRate);
  };

  const estimate = computeLocalEstimate({
    fulfillmentMode: mode,
    currencyCode: mode === 'ready_indo' ? 'IDR' : currency,
    foreignPrice,
    quantity,
    weightKg,
    exchangeRateIdr: mode === 'ready_indo' ? 1 : exchangeRateIdr,
    feeType,
    feeValue,
    domesticShippingIdr,
    hasNpwp,
  });

  return (
    <section className="surface-panel" aria-label="Kalkulator Jastip dan Bea Cukai">
      <h2 className="panel-heading">
        <Calculator size={20} color="var(--brand-teal)" />
        {compact ? 'Kalkulator Cepat & Rekber' : 'Kalkulator Kurs, Fee & Cek Bea Cukai'}
      </h2>

      <div
        className="segmented-control"
        role="tablist"
        aria-label="Mode kalkulator"
        style={{ width: '100%', marginBottom: 14 }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'po_handcarry'}
          className={`segmented-btn ${mode === 'po_handcarry' ? 'active' : ''}`}
          style={{ flex: 1, justifyContent: 'center' }}
          onClick={() => handleModeChange('po_handcarry')}
        >
          <Plane size={15} />
          PO Handcarry
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'ready_indo'}
          className={`segmented-btn ${mode === 'ready_indo' ? 'active' : ''}`}
          style={{ flex: 1, justifyContent: 'center' }}
          onClick={() => handleModeChange('ready_indo')}
        >
          <Package size={15} />
          Ready Indo
        </button>
      </div>

      <div className="form-grid" style={compact ? { gridTemplateColumns: '1fr', gap: 10 } : undefined}>
        {mode === 'po_handcarry' && (
          <div className="field">
            <label htmlFor="calc-currency">Mata Uang Negara Tujuan</label>
            <select
              id="calc-currency"
              value={currency}
              onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
            >
              {FOREIGN_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code} — {CURRENCY_META[code].country}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="field">
          <label htmlFor="calc-price">
            {mode === 'ready_indo' ? 'Harga Barang (IDR)' : `Harga Barang (${currency})`}
          </label>
          <input
            id="calc-price"
            type="number"
            min={0}
            value={foreignPrice}
            onChange={(e) => setForeignPrice(Number(e.target.value))}
          />
        </div>

        {mode === 'po_handcarry' && !compact && (
          <div className="field">
            <label htmlFor="calc-rate">
              Kurs Jastiper (Rp per 1 {currency}){' '}
              {ratesSource === 'live' && (
                <span className="badge badge-teal" style={{ marginLeft: 4 }}>
                  Kurs Live
                </span>
              )}
            </label>
            <input
              id="calc-rate"
              type="number"
              min={1}
              value={exchangeRateIdr}
              onChange={(e) => {
                setRateEditedManually(true);
                setExchangeRateIdr(Number(e.target.value));
              }}
            />
          </div>
        )}

        {!compact && (
          <>
            <div className="field">
              <label htmlFor="calc-qty">Jumlah (Qty)</label>
              <input
                id="calc-qty"
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
              />
            </div>

            <div className="field">
              <label htmlFor="calc-feetype">Skema Fee Jastiper</label>
              <select
                id="calc-feetype"
                value={feeType}
                onChange={(e) => setFeeType(e.target.value as FeeType)}
              >
                <option value="flat">Flat per Item (Rp)</option>
                <option value="percent">Persentase Harga (%)</option>
                <option value="per_kg">Per Kilogram Bagasi (Rp/kg)</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="calc-feeval">
                Nilai Fee ({feeType === 'percent' ? '%' : 'Rp'})
              </label>
              <input
                id="calc-feeval"
                type="number"
                min={0}
                value={feeValue}
                onChange={(e) => setFeeValue(Number(e.target.value))}
              />
            </div>

            {feeType === 'per_kg' && (
              <div className="field">
                <label htmlFor="calc-weight">Estimasi Berat per Item (kg)</label>
                <input
                  id="calc-weight"
                  type="number"
                  min={0.1}
                  step={0.1}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value))}
                />
              </div>
            )}

            <div className="field">
              <label htmlFor="calc-shipping">Estimasi Kurir Lokal (Rp)</label>
              <select
                id="calc-shipping"
                value={domesticShippingIdr}
                onChange={(e) => setDomesticShippingIdr(Number(e.target.value))}
              >
                <option value={18000}>JNE / J&amp;T Reguler — Rp 18.000</option>
                <option value={22000}>Paxel Same-Day — Rp 22.000</option>
                <option value={25000}>GoSend / GrabExpress — Rp 25.000</option>
                <option value={0}>Antar Manual / COD — Rp 0</option>
              </select>
            </div>

            {mode === 'po_handcarry' && (
              <div className="field" style={{ justifyContent: 'flex-end' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={hasNpwp}
                    onChange={(e) => setHasNpwp(e.target.checked)}
                    style={{ width: 18, height: 18, minHeight: 18 }}
                  />
                  Punya NPWP (PPh Impor 10% vs 20%)
                </label>
              </div>
            )}
          </>
        )}
      </div>

      {!compact && estimate.customsApplicable && estimate.exceedsCustomsThreshold && (
        <div className="customs-box warn" role="alert" style={{ marginTop: 14, marginBottom: 4 }}>
          <div className="customs-box-title">
            <AlertTriangle size={17} />
            Melebihi Batas USD 500 (~USD {estimate.estimatedValueUsd.toFixed(0)})
          </div>
          <span>
            Kelebihan USD {estimate.excessUsd.toFixed(0)} berpotensi terkena pajak penumpang (PMK
            203/2017): Estimasi Bea Masuk 10% ({formatIDR(estimate.beaMasukIdr)}), PPN 11% (
            {formatIDR(estimate.ppnIdr)}), PPh ({formatIDR(estimate.pphIdr)}) ={' '}
            <strong className="mono">{formatIDR(estimate.estimatedCustomsIdr)}</strong>.
          </span>
        </div>
      )}

      <div className="summary-rows">
        <div className="summary-row">
          <span>
            Harga Barang{' '}
            {mode === 'po_handcarry' ? `(${formatForeign(foreignPrice * quantity, currency)})` : ''}
            {compact && mode === 'po_handcarry' && (
              <span
                className="mono"
                style={{ display: 'block', fontSize: '0.75rem', color: 'var(--ink-muted)' }}
              >
                1 {currency} = {formatIDR(exchangeRateIdr)}
                {ratesSource === 'live' ? ' · Kurs Live' : ''}
              </span>
            )}
          </span>
          <span className="mono">{formatIDR(estimate.itemSubtotalIdr)}</span>
        </div>
        <div className="summary-row">
          <span>Fee Jastiper</span>
          <span className="mono">{formatIDR(estimate.jastipFeeIdr)}</span>
        </div>
        <div className="summary-row">
          <span>Proteksi Rekber (2.5%)</span>
          <span className="mono">{formatIDR(estimate.escrowFeeIdr)}</span>
        </div>
        <div className="summary-row">
          <span>Kurir Lokal</span>
          <span className="mono">{formatIDR(estimate.domesticShippingIdr)}</span>
        </div>
        <div className="summary-row total">
          <span>Total Estimasi</span>
          <span className="mono">{formatIDR(estimate.totalIdr)}</span>
        </div>

        {mode === 'po_handcarry' && (
          <div className="summary-row dp-highlight">
            <span>Opsi DP 50% Awal</span>
            <span className="mono">{formatIDR(estimate.dp50AmountIdr)}</span>
          </div>
        )}

        {estimate.totalIdr > 0 && (
          <div className="anatomy-wrap" aria-label="Proporsi komponen biaya">
            <div className="anatomy-bar">
              <div
                className="anatomy-seg item"
                style={{ width: `${((estimate.itemSubtotalIdr / estimate.totalIdr) * 100).toFixed(1)}%` }}
              />
              <div
                className="anatomy-seg fee"
                style={{
                  width: `${(((estimate.jastipFeeIdr + estimate.escrowFeeIdr) / estimate.totalIdr) * 100).toFixed(1)}%`,
                }}
              />
              <div
                className="anatomy-seg ship"
                style={{ width: `${((estimate.domesticShippingIdr / estimate.totalIdr) * 100).toFixed(1)}%` }}
              />
            </div>
            <div className="anatomy-legend">
              <span>
                <span className="anatomy-dot" style={{ background: 'var(--brand-teal)' }} />
                Barang
              </span>
              <span>
                <span className="anatomy-dot" style={{ background: 'var(--accent-stamp)' }} />
                Fee &amp; Rekber
              </span>
              <span>
                <span className="anatomy-dot" style={{ background: '#e9a84c' }} />
                Ongkir
              </span>
            </div>
          </div>
        )}
      </div>

      {!estimate.customsApplicable ? (
        <div className="customs-box safe">
          <div className="customs-box-title">
            <CheckCircle2 size={17} />
            Tanpa Penerbangan · Bebas Bea Cukai
          </div>
          <span>
            Barang Ready Indo sudah tersedia di Indonesia dan dikirim langsung via kurir lokal.
          </span>
        </div>
      ) : estimate.exceedsCustomsThreshold ? (
        compact ? (
          <div className="customs-box warn" role="alert">
            <div className="customs-box-title">
              <AlertTriangle size={17} />
              Melebihi Batas USD 500 (~USD {estimate.estimatedValueUsd.toFixed(0)})
            </div>
            <span>
              Kelebihan USD {estimate.excessUsd.toFixed(0)} berpotensi terkena pajak penumpang (PMK
              203/2017): Estimasi Bea Masuk 10% ({formatIDR(estimate.beaMasukIdr)}), PPN 11% (
              {formatIDR(estimate.ppnIdr)}), PPh ({formatIDR(estimate.pphIdr)}) ={' '}
              <strong className="mono">{formatIDR(estimate.estimatedCustomsIdr)}</strong>.
            </span>
          </div>
        ) : null
      ) : (
        <div className="customs-box safe">
          <div className="customs-box-title">
            <ShieldCheck size={17} />
            Bebas Bea Cukai (Di bawah USD 500)
          </div>
          <span>
            Perkiraan nilai USD {estimate.estimatedValueUsd.toFixed(0)} masih aman di dalam batas
            pembebasan barang bawaan penumpang USD 500.
          </span>
        </div>
      )}
    </section>
  );
}
