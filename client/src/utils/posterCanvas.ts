import QRCode from 'qrcode';
import type { Trip } from '../types';
import { formatDateID, formatFeeLabel, formatIDR } from './format';

export type PosterFormat = 'story' | 'feed';
export type EditorialMood = 'sand' | 'lagoon' | 'terracotta' | 'sage';

export interface PosterRenderOptions {
  trip: Trip;
  format: PosterFormat;
  mood: EditorialMood;
  coverSrc: string;
  stampText: string;
  promoHook: string;
  ctaTitle: string;
  socialHandle: string;
  showMetrics: boolean;
  showSummary: boolean;
  showJastiper: boolean;
  shareUrl: string;
}

export const EDITORIAL_MOODS: Record<
  EditorialMood,
  {
    label: string;
    frame: string;
    dock: string;
    stamp: string;
    accent: string;
    eyebrow: string;
  }
> = {
  sand: {
    label: 'Warm Sand',
    frame: '#F1EDE4',
    dock: '#14212B',
    stamp: '#C33F1B',
    accent: '#0F4C5C',
    eyebrow: '#F5C487',
  },
  lagoon: {
    label: 'Deep Lagoon',
    frame: '#0F4C5C',
    dock: '#0B3844',
    stamp: '#C33F1B',
    accent: '#0F4C5C',
    eyebrow: '#F5C487',
  },
  terracotta: {
    label: 'Terracotta Pop',
    frame: '#C33F1B',
    dock: '#14212B',
    stamp: '#0F4C5C',
    accent: '#C33F1B',
    eyebrow: '#F5C487',
  },
  sage: {
    label: 'Sage Linen',
    frame: '#E3ECE6',
    dock: '#163E30',
    stamp: '#C33F1B',
    accent: '#163E30',
    eyebrow: '#F5C487',
  },
};

export const COVER_PRESETS: { id: string; label: string; src: string }[] = [
  { id: 'tokyo', label: 'Tokyo', src: '/images/tokyo-matcha.jpg' },
  { id: 'seoul', label: 'Seoul', src: '/images/seoul-skincare.jpg' },
  { id: 'sg', label: 'Singapore', src: '/images/singapore-popcorn.jpg' },
  { id: 'bandung', label: 'Bandung', src: '/images/bandung-bolen.jpg' },
];

export function buildTripShareUrl(tripId: number): string {
  if (typeof window === 'undefined') {
    return `https://jastipgo.vercel.app/?trip=${tripId}`;
  }
  const url = new URL(window.location.href);
  url.search = `?trip=${tripId}`;
  url.hash = '';
  return url.toString();
}

export function buildDefaultPromoHook(trip: Trip): string {
  if (trip.fulfillmentMode === 'ready_indo') {
    return `Stok siap kirim dari ${trip.originCity} · Bebas Bea Cukai & Rekber Aman`;
  }
  return `Titip ${trip.acceptedCategories.split(',')[0]?.trim() || 'produk favorit'} langsung dari ${trip.destinationCity}!`;
}

export function buildDefaultCtaTitle(trip: Trip): string {
  return trip.fulfillmentMode === 'ready_indo'
    ? `Cek Stok ${trip.destinationCity}`
    : `Buka Katalog ${trip.destinationCity}`;
}

export function buildSocialCaption(trip: Trip, shareUrl: string, promoHook: string): string {
  const isReady = trip.fulfillmentMode === 'ready_indo';
  const title =
    trip.title ||
    (isReady
      ? `Ready Indo ${trip.destinationCity}`
      : `PO Handcarry ${trip.destinationCity} (${trip.airportCode} -> CGK)`);
  const rateLine = isReady
    ? `Pengiriman lokal: ${trip.supportedCouriers.split(',').slice(0, 2).join(' / ')}`
    : `Kurs transparan: 1 ${trip.currencyCode} = ${formatIDR(trip.exchangeRateIdr)} · Fee ${formatFeeLabel(trip.feeType, trip.feeValue)}`;
  const categoryLine = trip.acceptedCategories
    ? `\nKategori titipan: ${trip.acceptedCategories}`
    : '';
  const catalogCountLine =
    trip.catalogItems.length > 0
      ? ` (${trip.catalogItems.length}+ produk siap titip di link)`
      : '';

  return [
    `${isReady ? '[READY INDO]' : '[OPEN PO]'} ${title}`,
    promoHook.trim(),
    rateLine + categoryLine + catalogCountLine,
    `Titip aman pakai Rekber JastipGo (bisa DP 50%): ${shareUrl}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        for (let j = i + 1; j < words.length; j++) {
          const next = `${current} ${words[j]}`;
          if (ctx.measureText(`${next}…`).width <= maxWidth) {
            current = next;
          } else {
            current = `${current}…`;
            break;
          }
        }
        lines.push(current);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

function loadImageOptional(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 2500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

export async function renderTripPosterToCanvas(
  canvas: HTMLCanvasElement,
  options: PosterRenderOptions,
): Promise<void> {
  const {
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
  } = options;

  const W = 1080;
  const H = format === 'story' ? 1920 : 1080;
  canvas.width = W;
  canvas.height = H;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // fallback fonts
    }
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const palette = EDITORIAL_MOODS[mood] || EDITORIAL_MOODS.sand;
  const isStory = format === 'story';
  const isReady = trip.fulfillmentMode === 'ready_indo';

  // 1. Frame Background + Subtle Passport Rings
  ctx.fillStyle = palette.frame;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  const isDarkFrame = mood === 'lagoon' || mood === 'terracotta';
  ctx.strokeStyle = isDarkFrame ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 76, 92, 0.07)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(W - 90, 140, 260, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W - 90, 140, 210, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(110, H - 120, 220, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 2. Outer Card Geometry (Respects IG Story top/bottom safe zones)
  const cardX = isStory ? 64 : 44;
  const cardY = isStory ? 168 : 44;
  const cardW = W - cardX * 2;
  const cardH = isStory ? H - 368 : H - 88;
  const dockH = isStory ? 350 : 238;
  const dockY = cardY + cardH - dockH;

  // Card drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(20, 33, 43, 0.22)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  // Clip card contents
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.clip();

  const padX = cardX + (isStory ? 48 : 40);
  const innerW = cardW - (isStory ? 96 : 80);

  // 3. Editorial Hero Photo Banner
  const heroH = Math.round(cardH * (isStory ? 0.36 : 0.35));
  const heroImg = await loadImageOptional(coverSrc);

  if (heroImg) {
    const scale = Math.max(cardW / heroImg.width, heroH / heroImg.height);
    const dw = heroImg.width * scale;
    const dh = heroImg.height * scale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cardX, cardY, cardW, heroH);
    ctx.clip();
    ctx.drawImage(heroImg, cardX + (cardW - dw) / 2, cardY + (heroH - dh) / 2, dw, dh);
    const scrim = ctx.createLinearGradient(0, cardY, 0, cardY + heroH);
    scrim.addColorStop(0, 'rgba(20, 33, 43, 0.3)');
    scrim.addColorStop(1, 'rgba(20, 33, 43, 0.82)');
    ctx.fillStyle = scrim;
    ctx.fillRect(cardX, cardY, cardW, heroH);
    ctx.restore();
  } else {
    const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + heroH);
    grad.addColorStop(0, '#0B3844');
    grad.addColorStop(0.6, '#0F4C5C');
    grad.addColorStop(1, '#19687B');
    ctx.fillStyle = grad;
    ctx.fillRect(cardX, cardY, cardW, heroH);
  }

  // Hero Top Row: Brand & Route
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${isStory ? 28 : 24}px "Bricolage Grotesque", system-ui, sans-serif`;
  ctx.fillText('JastipGo · Rekber Aman', padX, cardY + (isStory ? 54 : 44));

  const routeTag = isReady
    ? `${trip.originCity.toUpperCase()} · READY`
    : `${trip.airportCode || trip.destinationCity.slice(0, 3).toUpperCase()} → CGK`;
  ctx.font = `700 ${isStory ? 24 : 20}px "JetBrains Mono", monospace`;
  ctx.fillStyle = palette.eyebrow;
  const routeW = ctx.measureText(routeTag).width;
  ctx.fillText(routeTag, padX + innerW - routeW, cardY + (isStory ? 54 : 44));

  // Hero Bottom-Left: Schedule & Trip Title
  const heroTitle =
    trip.title ||
    (isReady
      ? `Ready Indo ${trip.destinationCity}`
      : `${trip.destinationCity}, ${trip.destinationCountry}`);
  const titleFontSize = isStory ? 46 : 34;
  ctx.font = `800 ${titleFontSize}px "Bricolage Grotesque", system-ui, sans-serif`;
  const titleLines = wrapText(ctx, heroTitle, innerW - 40, 2);
  const titleBlockH = titleLines.length * titleFontSize * 1.12;

  const schedText = isReady
    ? `Kirim Lokal · ${trip.supportedCouriers.split(',')[0]?.trim() || 'Kurir Instan'}`
    : `Pulang ${formatDateID(trip.returnDate)} · Kirim ${formatDateID(trip.estShipDate)}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.font = `600 ${isStory ? 24 : 19}px "Source Sans 3", system-ui, sans-serif`;
  ctx.fillText(schedText, padX, cardY + heroH - titleBlockH - (isStory ? 34 : 26));

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${titleFontSize}px "Bricolage Grotesque", system-ui, sans-serif`;
  let ty = cardY + heroH - titleBlockH + titleFontSize * 0.82 - (isStory ? 22 : 16);
  for (const tl of titleLines) {
    ctx.fillText(tl, padX, ty);
    ty += titleFontSize * 1.12;
  }

  // 4. Body Section
  let cursorY = cardY + heroH + (isStory ? 48 : 34);

  // Promo Quote Bubble
  const cleanHook = (promoHook || buildDefaultPromoHook(trip)).trim();
  if (cleanHook) {
    const quoteFont = isStory ? 28 : 22;
    ctx.font = `600 ${quoteFont}px "Source Sans 3", system-ui, sans-serif`;
    const quoteLines = wrapText(ctx, `"${cleanHook}"`, innerW - 44, 2);
    const boxH = quoteLines.length * (isStory ? 38 : 28) + (isStory ? 30 : 22);
    drawRoundedRect(ctx, padX, cursorY, innerW, boxH, 18);
    ctx.fillStyle = '#F8F6F1';
    ctx.fill();
    ctx.fillStyle = '#14212B';
    let qy = cursorY + (isStory ? 42 : 30);
    for (const ql of quoteLines) {
      ctx.fillText(ql, padX + 22, qy);
      qy += isStory ? 38 : 28;
    }
    cursorY += boxH + (isStory ? 26 : 18);
  }

  // 3-Column Metrics
  if (showMetrics) {
    const metricsH = isStory ? 132 : 96;
    drawRoundedRect(ctx, padX, cursorY, innerW, metricsH, 20);
    ctx.fillStyle = '#F8F6F1';
    ctx.fill();

    const colW = innerW / 3;
    const metrics = isReady
      ? [
          { label: 'EST. KIRIM', val: formatDateID(trip.estShipDate) },
          { label: 'FEE', val: formatFeeLabel(trip.feeType, trip.feeValue) },
          { label: 'PROTEKSI', val: 'Rekber Aman' },
        ]
      : [
          { label: 'KURS LIVE', val: `Rp ${formatIDR(trip.exchangeRateIdr).replace(/^Rp\s*/, '')}/${trip.currencyCode === 'JPY' ? '¥' : trip.currencyCode}` },
          { label: 'FEE', val: formatFeeLabel(trip.feeType, trip.feeValue) },
          { label: 'SISA', val: `${trip.baggageRemainingKg} kg` },
        ];

    metrics.forEach((m, idx) => {
      const mx = padX + idx * colW + 24;
      ctx.fillStyle = '#556472';
      ctx.font = `700 ${isStory ? 18 : 15}px "Source Sans 3", system-ui, sans-serif`;
      ctx.fillText(m.label, mx, cursorY + (isStory ? 42 : 32));

      ctx.fillStyle = '#14212B';
      let valSize = isStory ? 24 : 20;
      while (valSize > 16) {
        ctx.font = `700 ${valSize}px "JetBrains Mono", monospace`;
        if (ctx.measureText(m.val).width <= colW - 28) break;
        valSize -= 1;
      }
      ctx.fillText(m.val, mx, cursorY + (isStory ? 90 : 70));
    });
    cursorY += metricsH + (isStory ? 24 : 16);
  }

  // Trip-Level Category Pills & Catalog Summary (Story only, NEVER individual items)
  if (isStory && showSummary && cursorY + 145 < dockY - 84) {
    const rawCats = trip.acceptedCategories
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3);
    const categories = rawCats.length > 0 ? rawCats : ['Handcarry', 'Custom Request'];

    let pillX = padX;
    const pillH = 44;
    ctx.font = '700 20px "Source Sans 3", system-ui, sans-serif';
    for (const cat of categories) {
      const tw = ctx.measureText(cat).width;
      const pw = tw + 32;
      if (pillX + pw > padX + innerW) break;
      drawRoundedRect(ctx, pillX, cursorY, pw, pillH, 22);
      ctx.fillStyle = '#F8F6F1';
      ctx.fill();
      ctx.strokeStyle = '#DFD7C8';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#465664';
      ctx.fillText(cat, pillX + 16, cursorY + 29);
      pillX += pw + 10;
    }
    cursorY += pillH + 14;

    // Catalog Count / Custom Strip
    const stripH = 62;
    drawRoundedRect(ctx, padX, cursorY, innerW, stripH, 16);
    ctx.fillStyle = '#F8F6F1';
    ctx.fill();
    ctx.strokeStyle = '#EAE3D5';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#465664';
    ctx.font = '600 21px "Source Sans 3", system-ui, sans-serif';
    ctx.fillText('Etalase Lengkap', padX + 20, cursorY + 39);

    const allowCustom = trip.allowCustomItems !== false;
    const summaryText =
      trip.catalogItems.length > 0
        ? `${trip.catalogItems.length}+ Produk · ${allowCustom ? 'Custom OK' : 'Khusus Etalase'}`
        : allowCustom
          ? 'Custom Request OK'
          : 'Khusus Etalase';
    ctx.fillStyle = palette.accent;
    ctx.font = '700 21px "JetBrains Mono", monospace';
    const sw = ctx.measureText(summaryText).width;
    ctx.fillText(summaryText, padX + innerW - sw - 20, cursorY + 39);
  }

  // Jastiper Identity Strip above Dock
  if (showJastiper) {
    const jRowY = dockY - (isStory ? 84 : 62);
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.arc(padX + 24, jRowY + 20, 24, 0, Math.PI * 2);
    ctx.fill();

    const initials = trip.jastiperName
      .split(' ')
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 20px "Bricolage Grotesque", system-ui, sans-serif';
    const iw = ctx.measureText(initials).width;
    ctx.fillText(initials, padX + 24 - iw / 2, jRowY + 27);

    const handlePart = socialHandle.trim()
      ? ` · ${socialHandle.trim()}`
      : ` · ${trip.jastiperCompletedTrips} trip`;
    ctx.fillStyle = '#14212B';
    ctx.font = `700 ${isStory ? 24 : 20}px "Source Sans 3", system-ui, sans-serif`;
    const nameStr = `${trip.jastiperName}${trip.jastiperVerified ? ' ✓' : ''}`;
    ctx.fillText(nameStr, padX + 62, jRowY + 27);
    const nw = ctx.measureText(nameStr).width;

    ctx.fillStyle = '#465664';
    ctx.font = `600 ${isStory ? 22 : 18}px "Source Sans 3", system-ui, sans-serif`;
    ctx.fillText(` · ★ ${trip.jastiperRating.toFixed(1)}${handlePart}`, padX + 62 + nw, jRowY + 27);
  }

  // 5. High-Contrast Dark QR Dock
  ctx.fillStyle = palette.dock;
  ctx.fillRect(cardX, dockY, cardW, dockH);

  const qrSize = isStory ? 220 : 154;
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, shareUrl, {
    width: qrSize,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#14212B',
      light: '#FFFFFF',
    },
  });

  const qrBoxSize = qrSize + 24;
  const qrBoxX = padX + innerW - qrBoxSize;
  const qrBoxY = dockY + (dockH - qrBoxSize) / 2;
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.drawImage(qrCanvas, qrBoxX + 12, qrBoxY + 12, qrSize, qrSize);

  const textMaxW = innerW - qrBoxSize - 28;
  const textStartY = dockY + (isStory ? 96 : 64);

  ctx.fillStyle = palette.eyebrow;
  ctx.font = `700 ${isStory ? 20 : 17}px "JetBrains Mono", monospace`;
  ctx.fillText('SCAN & TITIP LANGSUNG', padX, textStartY);

  const cleanCta = (ctaTitle || buildDefaultCtaTitle(trip)).trim();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${isStory ? 38 : 28}px "Bricolage Grotesque", system-ui, sans-serif`;
  const ctaLines = wrapText(ctx, cleanCta, textMaxW, 2);
  let cy = textStartY + (isStory ? 48 : 36);
  for (const cl of ctaLines) {
    ctx.fillText(cl, padX, cy);
    cy += isStory ? 44 : 32;
  }

  ctx.fillStyle = '#B5D2D8';
  ctx.font = `600 ${isStory ? 22 : 17}px "Source Sans 3", system-ui, sans-serif`;
  ctx.fillText('Dana aman di Rekber JastipGo', padX, cy + 6);

  // 6. Tilted -4deg Stamp Seal overlapping Hero bottom-right
  const cleanStamp = stampText.trim();
  if (cleanStamp) {
    ctx.save();
    ctx.font = `700 ${isStory ? 22 : 18}px "JetBrains Mono", monospace`;
    const stW = ctx.measureText(cleanStamp).width + 36;
    const stH = isStory ? 50 : 42;
    const stCenterX = cardX + cardW - 44 - stW / 2;
    const stCenterY = cardY + heroH - 4;
    ctx.translate(stCenterX, stCenterY);
    ctx.rotate((-4 * Math.PI) / 180);
    ctx.shadowColor = 'rgba(20, 33, 43, 0.3)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 8;
    drawRoundedRect(ctx, -stW / 2, -stH / 2, stW, stH, 14);
    ctx.fillStyle = palette.stamp;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(cleanStamp, -stW / 2 + 18, isStory ? 7 : 6);
    ctx.restore();
  }

  ctx.restore(); // end card clip
}
