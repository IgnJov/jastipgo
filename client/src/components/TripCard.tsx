import {
  ArrowRight,
  BadgeCheck,
  MapPin,
  Package,
  Plane,
  Share2,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react';
import type { Trip } from '../types';
import { formatDateID, formatFeeLabel, formatForeign, formatIDR, getInitials } from '../utils/format';

interface TripCardProps {
  trip: Trip;
  onSelect: (trip: Trip) => void;
  onShare?: (trip: Trip) => void;
}

export function TripCard({ trip, onSelect, onShare }: TripCardProps) {
  const isReadyIndo = trip.fulfillmentMode === 'ready_indo';
  const usedPct = Math.min(100, Math.round((trip.baggageUsedKg / Math.max(1, trip.baggageTotalKg)) * 100));
  const lowestCatalogPrice =
    trip.catalogItems.length > 0
      ? Math.min(...trip.catalogItems.map((i) => i.foreignPrice))
      : null;
  const locationLabel =
    isReadyIndo || trip.destinationCity === trip.destinationCountry
      ? trip.destinationCity
      : `${trip.destinationCity}, ${trip.destinationCountry}`;

  return (
    <article className="ticket-card">
      <div className="ticket-card-body">
        <div className="ticket-main">
          <div className="ticket-top-row">
            <div className="route-block">
              <div className="route-city-line">
                <h2 className="route-city-title">{trip.title || locationLabel}</h2>
                {isReadyIndo ? (
                  <span className="badge badge-teal">
                    <Package size={13} />
                    Ready Indo
                  </span>
                ) : (
                  <span className="badge badge-teal">
                    <Plane size={13} />
                    PO Handcarry
                  </span>
                )}
              </div>

              {isReadyIndo ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    color: 'var(--ink-secondary)',
                    fontSize: '0.9rem',
                    marginTop: 2,
                  }}
                >
                  <MapPin size={15} color="var(--brand-teal)" />
                  <span>
                    {locationLabel} · Kirim dari {trip.originCity} · Tanpa Penerbangan
                  </span>
                </div>
              ) : (
                <div className="route-codes" aria-label={`Rute penerbangan ${trip.airportCode} ke Indonesia`}>
                  <span style={{ fontWeight: 600, color: 'var(--ink-secondary)' }}>{locationLabel}</span>
                  <span style={{ color: 'var(--border-strong)' }}>·</span>
                  <span>{trip.airportCode || 'INTL'}</span>
                  <span className="route-plane-icon"><ArrowRight size={16} /></span>
                  <span>{trip.originCity.includes('SUB') ? 'SUB' : 'CGK'}</span>
                </div>
              )}
            </div>

            {trip.coverImage && (
              <img
                src={trip.coverImage}
                alt={`Foto etalase ${trip.title || trip.destinationCity}`}
                className="ticket-thumb"
                loading="lazy"
              />
            )}
          </div>

          {trip.catalogItems.length > 0 && (
            <div className="catalog-preview-strip" aria-label="Produk di etalase">
              <span className="catalog-preview-label">Etalase:</span>
              {trip.catalogItems.slice(0, 3).map((item) => (
                <span key={item.id} className="catalog-preview-pill">
                  <span>{item.title}</span>
                  <strong className="mono">{formatForeign(item.foreignPrice, trip.currencyCode)}</strong>
                </span>
              ))}
              {trip.catalogItems.length > 3 && (
                <span className="catalog-preview-more">+{trip.catalogItems.length - 3} lainnya</span>
              )}
            </div>
          )}

          {isReadyIndo ? (
            <div className="ticket-metrics-grid">
              <div>
                <span className="metric-cell-label">Pengiriman</span>
                <span className="metric-cell-value">Kurir Lokal</span>
              </div>
              <div>
                <span className="metric-cell-label">Fee Jastiper</span>
                <span className="metric-cell-value">{formatFeeLabel(trip.feeType, trip.feeValue)}</span>
              </div>
              <div>
                <span className="metric-cell-label">Etalase Ready</span>
                <span className="metric-cell-value mono">{trip.catalogItems.length} Produk</span>
              </div>
            </div>
          ) : (
            <div className="ticket-metrics-grid">
              <div>
                <span className="metric-cell-label">Close PO</span>
                <span className="metric-cell-value">{formatDateID(trip.closePoDate)}</span>
              </div>
              <div>
                <span className="metric-cell-label">Kurs Jastiper</span>
                <span className="metric-cell-value mono">
                  1 {trip.currencyCode} = {formatIDR(trip.exchangeRateIdr)}
                </span>
              </div>
              <div>
                <span className="metric-cell-label">Fee Jastiper</span>
                <span className="metric-cell-value">{formatFeeLabel(trip.feeType, trip.feeValue)}</span>
              </div>
            </div>
          )}

          {!isReadyIndo ? (
            <div className="baggage-meter">
              <div className="baggage-meter-top">
                <span>
                  Sisa Bagasi:{' '}
                  <strong
                    className="mono"
                    style={{
                      color:
                        trip.baggageRemainingKg <= 2 ? 'var(--status-amber)' : 'var(--ink-primary)',
                    }}
                  >
                    {trip.baggageRemainingKg} / {trip.baggageTotalKg} kg
                  </strong>
                  {trip.baggageRemainingKg <= 2 && trip.baggageRemainingKg > 0 && (
                    <span
                      style={{
                        marginLeft: 6,
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        color: 'var(--status-amber)',
                      }}
                    >
                      · Hampir Penuh
                    </span>
                  )}
                </span>
                <span>Tiba ID: {formatDateID(trip.returnDate)}</span>
              </div>
              <div className="baggage-bar-track" aria-hidden="true">
                <div className="baggage-bar-fill" style={{ width: `${usedPct}%` }} />
              </div>
            </div>
          ) : (
            <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>{trip.notes}</p>
          )}

          <div className="ticket-tag-row">
            {isReadyIndo ? (
              <>
                <span className="badge badge-neutral">
                  <Truck size={13} />
                  {trip.supportedCouriers.split(',').slice(0, 3).join(' · ')}
                </span>
                <span className="badge badge-emerald">
                  <ShieldCheck size={13} />
                  Bebas Bea Cukai
                </span>
              </>
            ) : (
              <>
                <span className="badge badge-emerald">
                  <ShieldCheck size={13} />
                  Rekber Aman · Bisa DP 50%
                </span>
                {(() => {
                  const cats = trip.acceptedCategories
                    .split(',')
                    .map((c) => c.trim())
                    .filter(Boolean);
                  const visible = cats.slice(0, 2);
                  const extra = cats.length - visible.length;
                  return (
                    <>
                      {visible.map((cat) => (
                        <span key={cat} className="badge badge-neutral">
                          {cat}
                        </span>
                      ))}
                      {extra > 0 && <span className="badge badge-neutral">+{extra} kategori</span>}
                    </>
                  );
                })()}
              </>
            )}
          </div>
        </div>

        {/* Perforated Ticket Stub */}
        <div className="ticket-stub">
          <div className="jastiper-mini">
            <span className="jastiper-avatar">{getInitials(trip.jastiperName)}</span>
            <div>
              <div className="jastiper-name-row">
                <span>{trip.jastiperName}</span>
                {trip.jastiperVerified && <BadgeCheck size={16} color="var(--brand-teal)" />}
              </div>
              <div className="jastiper-meta">
                <Star size={13} fill="var(--accent-gold)" color="var(--accent-gold)" />
                <span className="mono">{trip.jastiperRating.toFixed(1)}</span>
                <span>· {trip.jastiperCompletedTrips} trip</span>
              </div>
            </div>
          </div>

          {isReadyIndo && lowestCatalogPrice !== null && (
            <div className="ready-price-callout">
              <span className="ready-price-sub">Mulai dari</span>
              <span className="ready-price-value">{formatIDR(lowestCatalogPrice)}</span>
              <span className="ready-price-sub">
                {trip.feeValue === 0 ? 'All-in (Fee Rp 0)' : '+ Fee lokal'}
              </span>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button type="button" className="btn btn-primary" onClick={() => onSelect(trip)}>
              {isReadyIndo ? 'Pesan Ready Indo' : 'Titip Sekarang'}
            </button>
            {onShare && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => onShare(trip)}
              >
                <Share2 size={14} />
                Bagikan QR
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
