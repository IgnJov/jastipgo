import { useEffect, useState, type FormEvent } from 'react';
import { Package, Plane, Save, X } from 'lucide-react';
import { api } from '../api/client';
import { useLookups } from '../hooks/useLookups';
import { SearchableSelect } from './SearchableSelect';
import { MultiChipSelect } from './MultiChipSelect';
import type { CountryLookup, CurrencyCode, FeeType, Trip, TripStatus } from '../types';
import { CURRENCY_META } from '../utils/format';

interface EditTripModalProps {
  trip: Trip;
  onClose: () => void;
  onSaved: (trip: Trip) => void;
}

export function EditTripModal({ trip, onClose, onSaved }: EditTripModalProps) {
  const {
    categories: canonicalCategories,
    couriers: canonicalCouriers,
    countries,
    cities,
    rates: liveRates,
  } = useLookups();
  const isReadyIndo = trip.fulfillmentMode === 'ready_indo';

  const [title, setTitle] = useState(trip.title);
  const [status, setStatus] = useState<TripStatus>(trip.status);
  const [originCity, setOriginCity] = useState(trip.originCity);
  const [destinationCountry, setDestinationCountry] = useState(trip.destinationCountry);
  const [destinationCity, setDestinationCity] = useState(trip.destinationCity);
  const [airportCode, setAirportCode] = useState(trip.airportCode);
  const [departureDate, setDepartureDate] = useState(trip.departureDate);
  const [closePoDate, setClosePoDate] = useState(trip.closePoDate);
  const [returnDate, setReturnDate] = useState(trip.returnDate);
  const [estShipDate, setEstShipDate] = useState(trip.estShipDate);
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>(trip.currencyCode);
  const [exchangeRateIdr, setExchangeRateIdr] = useState(trip.exchangeRateIdr);
  const [feeType, setFeeType] = useState<FeeType>(trip.feeType);
  const [feeValue, setFeeValue] = useState(trip.feeValue);
  const [baggageTotalKg, setBaggageTotalKg] = useState(trip.baggageTotalKg);
  const [supportedCouriers, setSupportedCouriers] = useState(trip.supportedCouriers);
  const [acceptedCategories, setAcceptedCategories] = useState(trip.acceptedCategories);
  const [notes, setNotes] = useState(trip.notes);
  const [allowCustomItems, setAllowCustomItems] = useState(trip.allowCustomItems !== false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const { trip: updated } = await api.updateTrip(trip.id, {
        title: title.trim(),
        status,
        originCity,
        destinationCountry: isReadyIndo ? 'Indonesia' : destinationCountry,
        destinationCity,
        airportCode,
        departureDate: isReadyIndo ? '' : departureDate,
        closePoDate,
        returnDate: isReadyIndo ? '' : returnDate,
        estShipDate,
        currencyCode: isReadyIndo ? 'IDR' : currencyCode,
        exchangeRateIdr: isReadyIndo ? 1 : exchangeRateIdr,
        feeType,
        feeValue,
        baggageTotalKg,
        supportedCouriers,
        acceptedCategories,
        notes,
        allowCustomItems,
      });
      onSaved(updated);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="edit-trip-title">
      <div className="modal-sheet">
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 id="edit-trip-title" style={{ fontSize: '1.3rem' }}>
                Edit Jastip
              </h2>
              <span className="badge badge-teal">
                {isReadyIndo ? <Package size={13} /> : <Plane size={13} />}
                {isReadyIndo ? 'Ready Indo' : 'PO Handcarry'}
              </span>
            </div>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginTop: 3 }}>
              Perubahan kurs atau fee jastip hanya berlaku untuk pesanan baru.
            </p>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div className="field field-full">
              <label htmlFor="edit-trip-title-input">Judul PO / Etalase</label>
              <input
                id="edit-trip-title-input"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: PO Tokyo Ginza & Matcha Uji"
              />
            </div>

            <div className="field">
              <label htmlFor="edit-trip-status">Status Listing</label>
              <select
                id="edit-trip-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TripStatus)}
              >
                <option value="open">Open (Menerima Titipan)</option>
                <option value="closed">Closed (PO Ditutup)</option>
                <option value="in_transit">In Transit (Dalam Perjalanan)</option>
                <option value="completed">Completed (Selesai)</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="edit-trip-origin">
                {isReadyIndo ? 'Kota Pengiriman Lokal' : 'Kota Kepulangan (Indonesia)'}
              </label>
              <SearchableSelect
                id="edit-trip-origin"
                required
                value={originCity}
                options={cities.map((c) => ({ value: c.name, label: c.name }))}
                onChange={(val) => setOriginCity(val)}
              />
            </div>

            {!isReadyIndo ? (
              <>
                <div className="field">
                  <label htmlFor="edit-trip-country">Negara Tujuan</label>
                  <SearchableSelect<CountryLookup>
                    id="edit-trip-country"
                    required
                    value={destinationCountry}
                    placeholder="Pilih atau ketik negara..."
                    options={countries.map((c) => ({
                      value: c.name,
                      label: c.name,
                      sublabel: `${c.code} · ${c.currencyCode}`,
                      data: c,
                    }))}
                    onChange={(val, opt) => {
                      setDestinationCountry(val);
                      if (opt?.data) {
                        const curr = opt.data.currencyCode;
                        setCurrencyCode(curr);
                        setExchangeRateIdr(liveRates[curr] ?? CURRENCY_META[curr].defaultRate);
                      }
                    }}
                  />
                </div>

                <div className="field">
                  <label htmlFor="edit-trip-city">Kota Belanja</label>
                  <input
                    id="edit-trip-city"
                    required
                    value={destinationCity}
                    onChange={(e) => setDestinationCity(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="edit-trip-airport">Kode Bandara (IATA)</label>
                  <input
                    id="edit-trip-airport"
                    value={airportCode}
                    onChange={(e) => setAirportCode(e.target.value.toUpperCase())}
                  />
                </div>

                <div className="field">
                  <label htmlFor="edit-trip-depart">Tanggal Berangkat</label>
                  <input
                    id="edit-trip-depart"
                    type="date"
                    value={departureDate}
                    onChange={(e) => setDepartureDate(e.target.value)}
                  />
                </div>
              </>
            ) : (
              <div className="field">
                <label htmlFor="edit-trip-city-indo">Kota Etalase</label>
                <input
                  id="edit-trip-city-indo"
                  required
                  value={destinationCity}
                  onChange={(e) => setDestinationCity(e.target.value)}
                />
              </div>
            )}

            <div className="field">
              <label htmlFor="edit-trip-close">{isReadyIndo ? 'Batas Promo / Ready' : 'Close PO'}</label>
              <input
                id="edit-trip-close"
                type="date"
                required
                value={closePoDate}
                onChange={(e) => setClosePoDate(e.target.value)}
              />
            </div>

            {!isReadyIndo && (
              <div className="field">
                <label htmlFor="edit-trip-return">Tanggal Pulang</label>
                <input
                  id="edit-trip-return"
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                />
                {closePoDate && returnDate && closePoDate > returnDate && (
                  <span style={{ fontSize: '0.76rem', color: 'var(--status-crimson)', fontWeight: 600 }}>
                    Close PO sebaiknya tidak melewati Tanggal Pulang.
                  </span>
                )}
              </div>
            )}

            <div className="field">
              <label htmlFor="edit-trip-ship">Estimasi Kirim Kurir Lokal</label>
              <input
                id="edit-trip-ship"
                type="date"
                required
                value={estShipDate}
                onChange={(e) => setEstShipDate(e.target.value)}
              />
              {!isReadyIndo && returnDate && estShipDate && returnDate > estShipDate && (
                <span style={{ fontSize: '0.76rem', color: 'var(--status-crimson)', fontWeight: 600 }}>
                  Estimasi Kirim Lokal sebaiknya setelah Tanggal Pulang.
                </span>
              )}
            </div>

            {!isReadyIndo && (
              <>
                <div className="field">
                  <label htmlFor="edit-trip-currency">Mata Uang</label>
                  <select
                    id="edit-trip-currency"
                    value={currencyCode}
                    onChange={(e) => {
                      const code = e.target.value as CurrencyCode;
                      setCurrencyCode(code);
                      setExchangeRateIdr(liveRates[code] ?? CURRENCY_META[code].defaultRate);
                    }}
                  >
                    <option value="JPY">JPY</option>
                    <option value="KRW">KRW</option>
                    <option value="SGD">SGD</option>
                    <option value="THB">THB</option>
                    <option value="EUR">EUR</option>
                    <option value="USD">USD</option>
                    <option value="GBP">GBP</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="edit-trip-rate">Kurs Jastiper (IDR per 1 {currencyCode})</label>
                  <input
                    id="edit-trip-rate"
                    type="number"
                    min={1}
                    step="0.5"
                    required
                    value={exchangeRateIdr}
                    onChange={(e) => setExchangeRateIdr(Number(e.target.value))}
                  />
                </div>
              </>
            )}

            <div className="field">
              <label htmlFor="edit-trip-feetype">Tipe Fee</label>
              <select
                id="edit-trip-feetype"
                value={feeType}
                onChange={(e) => setFeeType(e.target.value as FeeType)}
              >
                <option value="flat">Flat (IDR per transaksi)</option>
                <option value="percent">Persentase (%)</option>
                <option value="per_kg">Per Kg (IDR/kg)</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="edit-trip-feeval">Nilai Fee</label>
              <input
                id="edit-trip-feeval"
                type="number"
                min={0}
                required
                value={feeValue}
                onChange={(e) => setFeeValue(Number(e.target.value))}
              />
            </div>

            <div className="field">
              <label htmlFor="edit-trip-baggage">
                Kuota Bagasi / Kapasitas (kg · terpakai {trip.baggageUsedKg} kg)
              </label>
              <input
                id="edit-trip-baggage"
                type="number"
                min={Math.max(1, trip.baggageUsedKg)}
                step="0.5"
                required
                value={baggageTotalKg}
                onChange={(e) => setBaggageTotalKg(Number(e.target.value))}
              />
            </div>

            <div className="field field-full">
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
                Kategori Diterima
              </span>
              <MultiChipSelect
                options={canonicalCategories}
                value={acceptedCategories}
                onChange={setAcceptedCategories}
                ariaLabel="Kategori Diterima"
              />
            </div>

            <div className="field field-full">
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
                Kurir Lokal yang Didukung
              </span>
              <MultiChipSelect
                options={canonicalCouriers}
                value={supportedCouriers}
                onChange={setSupportedCouriers}
                ariaLabel="Kurir Lokal yang Didukung"
              />
            </div>

            <div className="field field-full">
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
                Mode Pilihan Barang untuk Penitip
              </span>
              <div className="segmented-control" role="group" aria-label="Mode pilihan barang" style={{ width: '100%' }}>
                <button
                  type="button"
                  aria-pressed={allowCustomItems}
                  className={`segmented-btn ${allowCustomItems ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setAllowCustomItems(true)}
                >
                  Terima Custom + Etalase
                </button>
                <button
                  type="button"
                  aria-pressed={!allowCustomItems}
                  className={`segmented-btn ${!allowCustomItems ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setAllowCustomItems(false)}
                >
                  Hanya Produk Etalase
                </button>
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                {allowCustomItems
                  ? 'Penitip dapat memilih dari Etalase Anda atau mengetik barang custom sendiri.'
                  : 'Penitip hanya dapat memesan produk yang tersedia di Etalase Anda.'}
              </span>
            </div>

            <div className="field field-full">
              <label htmlFor="edit-trip-notes">Catatan &amp; Rute Belanja</label>
              <textarea
                id="edit-trip-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <div className="modal-sticky-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={16} />
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
