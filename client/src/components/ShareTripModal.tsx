import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, ImagePlus, QrCode, RotateCcw, Share2, X } from 'lucide-react';
import type { Trip } from '../types';
import {
  buildDefaultCtaTitle,
  buildDefaultPromoHook,
  buildSocialCaption,
  buildTripShareUrl,
  COVER_PRESETS,
  EDITORIAL_MOODS,
  renderTripPosterToCanvas,
  type EditorialMood,
  type PosterFormat,
} from '../utils/posterCanvas';

interface ShareTripModalProps {
  trip: Trip;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

const STAMP_PRESETS = [
  { label: 'BISA DP 50%', value: 'BISA DP 50%' },
  { label: 'SLOT TERBATAS', value: 'SLOT TERBATAS' },
  { label: 'CUSTOM OK', value: 'CUSTOM OK' },
  { label: 'FLASH PO', value: 'FLASH PO' },
  { label: 'Tanpa Stempel', value: '' },
];

export function ShareTripModal({ trip, onClose, onNotify }: ShareTripModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const uploadedUrlRef = useRef<string | null>(null);

  const defaultCover = useMemo(
    () => trip.coverImage || trip.catalogItems.find((i) => i.imageUrl)?.imageUrl || COVER_PRESETS[0].src,
    [trip],
  );

  const [format, setFormat] = useState<PosterFormat>('story');
  const [mood, setMood] = useState<EditorialMood>('sand');
  const [coverSrc, setCoverSrc] = useState<string>(defaultCover);
  const [stampText, setStampText] = useState<string>(
    trip.fulfillmentMode === 'ready_indo' ? 'READY INDO' : 'BISA DP 50%',
  );
  const [promoHook, setPromoHook] = useState<string>(() => buildDefaultPromoHook(trip));
  const [ctaTitle, setCtaTitle] = useState<string>(() => buildDefaultCtaTitle(trip));
  const [socialHandle, setSocialHandle] = useState<string>('');
  const [showMetrics, setShowMetrics] = useState<boolean>(true);
  const [showSummary, setShowSummary] = useState<boolean>(true);
  const [showJastiper, setShowJastiper] = useState<boolean>(true);

  const [rendering, setRendering] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const shareUrl = useMemo(() => buildTripShareUrl(trip.id), [trip.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (uploadedUrlRef.current) {
        URL.revokeObjectURL(uploadedUrlRef.current);
      }
    };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setRendering(true);
    renderTripPosterToCanvas(canvas, {
      trip,
      format,
      mood,
      coverSrc,
      stampText,
      promoHook,
      ctaTitle,
      socialHandle,
      showMetrics,
      showSummary,
      showJastiper,
      shareUrl,
    })
      .catch(() => {
        // canvas fallback handled inside renderer
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    trip,
    format,
    mood,
    coverSrc,
    stampText,
    promoHook,
    ctaTitle,
    socialHandle,
    showMetrics,
    showSummary,
    showJastiper,
    shareUrl,
  ]);

  const handleUploadCover = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (uploadedUrlRef.current) {
      URL.revokeObjectURL(uploadedUrlRef.current);
    }
    const objectUrl = URL.createObjectURL(file);
    uploadedUrlRef.current = objectUrl;
    setCoverSrc(objectUrl);
  };

  const handleReset = () => {
    setFormat('story');
    setMood('sand');
    setCoverSrc(defaultCover);
    setStampText(trip.fulfillmentMode === 'ready_indo' ? 'READY INDO' : 'BISA DP 50%');
    setPromoHook(buildDefaultPromoHook(trip));
    setCtaTitle(buildDefaultCtaTitle(trip));
    setSocialHandle('');
    setShowMetrics(true);
    setShowSummary(true);
    setShowJastiper(true);
  };

  const getPosterBlob = (): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const canvas = canvasRef.current;
      if (!canvas) return resolve(null);
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    });
  };

  const handleDownload = async () => {
    const blob = await getPosterBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jastipgo-editorial-${format}-${trip.id}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onNotify?.(`Poster ${format === 'story' ? 'IG Story (9:16)' : 'Feed (1:1)'} berhasil diunduh!`);
  };

  const handleCopyCaption = async () => {
    const caption = buildSocialCaption(trip, shareUrl, promoHook);
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
      onNotify?.('Tautan & caption IG disalin ke clipboard!');
    } catch {
      onNotify?.(`Tautan siap dibagikan: ${shareUrl}`);
    }
  };

  const handleNativeShare = async () => {
    const caption = buildSocialCaption(trip, shareUrl, promoHook);
    const blob = await getPosterBlob();
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        if (blob && 'canShare' in navigator) {
          const file = new File([blob], `jastipgo-editorial-${format}-${trip.id}.png`, {
            type: 'image/png',
          });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: trip.title || 'JastipGo Open PO',
              text: caption,
            });
            return;
          }
        }
        await navigator.share({
          title: trip.title || 'JastipGo Open PO',
          text: caption,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
      }
    }
    await handleDownload();
    await handleCopyCaption();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-poster-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet" style={{ maxWidth: 940 }}>
        <div className="modal-header">
          <div>
            <h2 id="share-poster-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <QrCode size={20} color="var(--brand-teal)" />
              Bagikan Poster Editorial QR
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
              Kustomisasi warna, foto sampul, stempel, dan teks promo untuk Instagram Story atau Feed.
            </p>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        <div className="share-poster-layout">
          {/* Left: Customizer Controls */}
          <div className="share-poster-controls">
            <div className="share-controls-head">
              <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                Kustomisasi Kartu
              </span>
              <button type="button" className="share-reset-btn" onClick={handleReset}>
                <RotateCcw size={13} />
                Reset Default
              </button>
            </div>

            {/* Format */}
            <div className="field">
              <span className="share-field-label">Format Poster</span>
              <div className="segmented-control" role="tablist" aria-label="Format poster" style={{ width: '100%' }}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={format === 'story'}
                  className={`segmented-btn ${format === 'story' ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center', minHeight: 44 }}
                  onClick={() => setFormat('story')}
                >
                  IG Story (9:16)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={format === 'feed'}
                  className={`segmented-btn ${format === 'feed' ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center', minHeight: 44 }}
                  onClick={() => setFormat('feed')}
                >
                  Feed (1:1)
                </button>
              </div>
            </div>

            {/* Editorial Color Moods */}
            <div className="field">
              <span className="share-field-label">Mood Warna Editorial</span>
              <div className="share-mood-grid" role="group" aria-label="Mood warna editorial">
                {(Object.keys(EDITORIAL_MOODS) as EditorialMood[]).map((key) => {
                  const m = EDITORIAL_MOODS[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={mood === key}
                      className={`share-mood-pill ${mood === key ? 'active' : ''}`}
                      onClick={() => setMood(key)}
                    >
                      <span className="share-swatch-dots" aria-hidden="true">
                        <span className="share-swatch-dot" style={{ background: m.frame }} />
                        <span className="share-swatch-dot" style={{ background: m.dock }} />
                        <span className="share-swatch-dot" style={{ background: m.stamp }} />
                      </span>
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hero Cover Photo */}
            <div className="field">
              <span className="share-field-label">Foto Sampul Hero</span>
              <div className="share-cover-strip" role="group" aria-label="Foto sampul hero">
                {COVER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={coverSrc === preset.src}
                    className={`share-cover-chip ${coverSrc === preset.src ? 'active' : ''}`}
                    onClick={() => setCoverSrc(preset.src)}
                  >
                    <img className="share-cover-thumb" src={preset.src} alt="" loading="lazy" />
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={coverSrc === ''}
                  className={`share-cover-chip ${coverSrc === '' ? 'active' : ''}`}
                  onClick={() => setCoverSrc('')}
                >
                  <span className="share-cover-thumb is-gradient" aria-hidden="true" />
                  Gradien
                </button>
                <label className="share-cover-chip is-upload">
                  <ImagePlus size={15} />
                  Unggah Foto
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleUploadCover}
                  />
                </label>
              </div>
            </div>

            {/* Tilted Stamp Seal */}
            <div className="field">
              <label htmlFor="share-stamp-input">Stempel Miring (Maks. 18 karakter)</label>
              <div className="share-stamp-chips" role="group" aria-label="Preset stempel">
                {STAMP_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    aria-pressed={stampText === preset.value}
                    className={`share-mini-chip ${stampText === preset.value ? 'active' : ''}`}
                    onClick={() => setStampText(preset.value)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <input
                id="share-stamp-input"
                maxLength={18}
                value={stampText}
                onChange={(e) => setStampText(e.target.value)}
                placeholder="Kosongkan untuk tanpa stempel"
              />
            </div>

            {/* Promo Quote */}
            <div className="field">
              <label htmlFor="share-promo-hook">Promo Quote di Kartu (Maks. 80 karakter)</label>
              <input
                id="share-promo-hook"
                maxLength={80}
                value={promoHook}
                onChange={(e) => setPromoHook(e.target.value)}
                placeholder="Contoh: Titip skincare & matcha langsung dari Ginza!"
              />
            </div>

            {/* CTA & Social Handle */}
            <div className="share-two-col">
              <div className="field">
                <label htmlFor="share-cta-title">Judul CTA QR</label>
                <input
                  id="share-cta-title"
                  maxLength={32}
                  value={ctaTitle}
                  onChange={(e) => setCtaTitle(e.target.value)}
                  placeholder="Buka Katalog Tokyo"
                />
              </div>
              <div className="field">
                <label htmlFor="share-social-handle">Handle Sosmed</label>
                <input
                  id="share-social-handle"
                  maxLength={28}
                  value={socialHandle}
                  onChange={(e) => setSocialHandle(e.target.value)}
                  placeholder="@akun_jastip"
                />
              </div>
            </div>

            {/* Visibility Toggles */}
            <div className="field">
              <span className="share-field-label">Tampilkan di Kartu</span>
              <div className="share-toggle-row">
                <label className="share-toggle-pill">
                  <input
                    type="checkbox"
                    checked={showMetrics}
                    onChange={(e) => setShowMetrics(e.target.checked)}
                  />
                  Kurs, Fee &amp; Bagasi
                </label>
                <label
                  className={`share-toggle-pill ${format === 'feed' ? 'is-disabled' : ''}`}
                  title={format === 'feed' ? 'Hanya tampil pada format IG Story (9:16)' : undefined}
                >
                  <input
                    type="checkbox"
                    checked={showSummary}
                    disabled={format === 'feed'}
                    onChange={(e) => setShowSummary(e.target.checked)}
                  />
                  Kategori &amp; Katalog {format === 'feed' ? '(Story)' : ''}
                </label>
                <label className="share-toggle-pill">
                  <input
                    type="checkbox"
                    checked={showJastiper}
                    onChange={(e) => setShowJastiper(e.target.checked)}
                  />
                  Profil Jastiper
                </label>
              </div>
            </div>

            {/* Share URL */}
            <div className="summary-box" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                TAUTAN QR LANGSUNG
              </span>
              <code
                className="mono"
                style={{
                  fontSize: '0.8rem',
                  color: 'var(--brand-teal)',
                  wordBreak: 'break-all',
                }}
              >
                {shareUrl}
              </code>
            </div>
          </div>

          {/* Right: Live Canvas Preview */}
          <div className="share-poster-preview-stage">
            <div className="share-preview-meta">
              <span>{format === 'story' ? 'IG Story (9:16) · 1080×1920' : 'Feed (1:1) · 1080×1080'}</span>
              <span>Live Preview</span>
            </div>
            <div
              className={`share-poster-frame ${format === 'story' ? 'is-story' : 'is-feed'}`}
              aria-busy={rendering}
            >
              <canvas
                ref={canvasRef}
                aria-label={`Pratinjau poster ${format === 'story' ? 'IG Story' : 'Feed'} untuk ${trip.title}`}
              />
            </div>
          </div>
        </div>

        <div className="modal-sticky-footer" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline" onClick={handleCopyCaption}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? 'Tersalin!' : 'Salin Tautan + Caption IG'}
          </button>
          <button type="button" className="btn btn-teal" onClick={handleDownload}>
            <Download size={16} />
            Unduh PNG ({format === 'story' ? '1080×1920' : '1080×1080'})
          </button>
          <button type="button" className="btn btn-primary" onClick={handleNativeShare}>
            <Share2 size={16} />
            Bagikan ke Sosmed
          </button>
        </div>
      </div>
    </div>
  );
}
