import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, QrCode, Share2, Sparkles, X } from 'lucide-react';
import type { Trip } from '../types';
import {
  buildDefaultPromoHook,
  buildSocialCaption,
  buildTripShareUrl,
  renderTripPosterToCanvas,
  type PosterFormat,
  type PosterTheme,
} from '../utils/posterCanvas';

interface ShareTripModalProps {
  trip: Trip;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

const THEMES: { id: PosterTheme; label: string }[] = [
  { id: 'boarding', label: 'Boarding Pass' },
  { id: 'editorial', label: 'Editorial Foto' },
  { id: 'vermilion', label: 'Passport Stamp' },
];

export function ShareTripModal({ trip, onClose, onNotify }: ShareTripModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [format, setFormat] = useState<PosterFormat>('story');
  const [theme, setTheme] = useState<PosterTheme>('boarding');
  const [promoHook, setPromoHook] = useState(() => buildDefaultPromoHook(trip));
  const [showCatalog, setShowCatalog] = useState(trip.catalogItems.length > 0);
  const [rendering, setRendering] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareUrl = useMemo(() => buildTripShareUrl(trip.id), [trip.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setRendering(true);
    renderTripPosterToCanvas(canvas, {
      trip,
      format,
      theme,
      promoHook,
      showCatalog,
      shareUrl,
    })
      .catch(() => {
        // canvas fallback already handled inside renderer
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });
    return () => {
      cancelled = true;
    };
  }, [trip, format, theme, promoHook, showCatalog, shareUrl]);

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
    link.download = `jastipgo-${format}-${trip.id}.png`;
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
          const file = new File([blob], `jastipgo-${format}-${trip.id}.png`, {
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
      <div className="modal-sheet" style={{ maxWidth: 860 }}>
        <div className="modal-header">
          <div>
            <h2 id="share-poster-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <QrCode size={20} color="var(--brand-teal)" />
              Bagikan Poster QR &amp; Tautan Jastip
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
              Unduh poster siap unggah ke Instagram Story / Feed lengkap dengan QR menuju listing ini.
            </p>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        <div className="share-poster-layout">
          {/* Left: Controls */}
          <div className="share-poster-controls">
            <div className="field">
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
                Format Poster
              </span>
              <div className="segmented-control" role="tablist" aria-label="Format poster" style={{ width: '100%' }}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={format === 'story'}
                  className={`segmented-btn ${format === 'story' ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setFormat('story')}
                >
                  IG Story (9:16)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={format === 'feed'}
                  className={`segmented-btn ${format === 'feed' ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setFormat('feed')}
                >
                  Feed (1:1)
                </button>
              </div>
            </div>

            <div className="field">
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
                Tema Visual
              </span>
              <div className="share-theme-pills" role="group" aria-label="Tema poster">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={theme === t.id}
                    className={`country-pill ${theme === t.id ? 'active' : ''}`}
                    onClick={() => setTheme(t.id)}
                  >
                    <Sparkles size={13} />
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="share-promo-hook">Promo Hook di Poster (Maks. 70 karakter)</label>
              <input
                id="share-promo-hook"
                maxLength={70}
                value={promoHook}
                onChange={(e) => setPromoHook(e.target.value)}
                placeholder="Contoh: Sisa 5 kg · Bisa DP 50% · Ready kirim cepat!"
              />
            </div>

            {trip.catalogItems.length > 0 && (
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: '0.88rem',
                  fontWeight: 600,
                  color: 'var(--ink-secondary)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={showCatalog}
                  onChange={(e) => setShowCatalog(e.target.checked)}
                  style={{ width: 20, height: 20, accentColor: 'var(--brand-teal)' }}
                />
                Tampilkan highlight Etalase di poster
              </label>
            )}

            <div className="summary-box" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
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
