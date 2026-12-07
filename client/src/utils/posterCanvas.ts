import QRCode from 'qrcode';
import type { Trip } from '../types';
import { formatDateID, formatFeeLabel, formatForeign, formatIDR } from './format';

export type PosterFormat = 'story' | 'feed';
export type PosterTheme = 'boarding' | 'editorial' | 'vermilion';

export interface PosterRenderOptions {
  trip: Trip;
  format: PosterFormat;
  theme: PosterTheme;
  promoHook: string;
  showCatalog: boolean;
  shareUrl: string;
}

const THEME_PALETTES: Record<
  PosterTheme,
  {
    bg: string;
    bgAccent: string;
    card: string;
    stubBg: string;
    ink: string;
    inkMuted: string;
    accent: string;
    badgeBg: string;
    badgeInk: string;
    divider: string;
    qrBg: string;
  }
> = {
  boarding: {
    bg: '#0F4C5C',
    bgAccent: '#0B3844',
    card: '#F8F6F1',
    stubBg: '#FFFFFF',
    ink: '#14212B',
    inkMuted: '#465664',
    accent: '#C33F1B',
    badgeBg: '#E5F0F2',
    badgeInk: '#0B3844',
    divider: '#C9C0AF',
    qrBg: '#FFFFFF',
  },
  editorial: {
    bg: '#F1EDE4',
    bgAccent: '#E4DDD0',
    card: '#FFFFFF',
    stubBg: '#14212B',
    ink: '#14212B',
    inkMuted: '#465664',
    accent: '#0F4C5C',
    badgeBg: '#E6F5EC',
    badgeInk: '#16653E',
    divider: '#DDD7C9',
    qrBg: '#FFFFFF',
  },
  vermilion: {
    bg: '#C33F1B',
    bgAccent: '#A93312',
    card: '#FFFFFF',
    stubBg: '#F8F6F1',
    ink: '#14212B',
    inkMuted: '#465664',
    accent: '#0F4C5C',
    badgeBg: '#FDEEE9',
    badgeInk: '#A93312',
    divider: '#DDD7C9',
    qrBg: '#FFFFFF',
  },
};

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
  return `Sisa bagasi ${trip.baggageRemainingKg} kg · Close PO ${formatDateID(trip.closePoDate)} · Bisa DP 50%`;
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
  const catalogLine =
    trip.catalogItems.length > 0
      ? `\nEtalase unggulan: ${trip.catalogItems
          .slice(0, 2)
          .map((c) => `${c.title} (${formatForeign(c.foreignPrice, trip.currencyCode)})`)
          .join(', ')}`
      : '';

  return [
    `${isReady ? '[READY INDO]' : '[OPEN PO]'} ${title}`,
    promoHook.trim(),
    rateLine + catalogLine,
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
        // Clamp final line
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
  const { trip, format, theme, promoHook, showCatalog, shareUrl } = options;
  const W = 1080;
  const H = format === 'story' ? 1920 : 1080;
  canvas.width = W;
  canvas.height = H;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue with fallback fonts
    }
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const p = THEME_PALETTES[theme];
  const isStory = format === 'story';
  const isReady = trip.fulfillmentMode === 'ready_indo';

  // 1. Canvas Background + Subtle Passport Rings
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.strokeStyle = theme === 'editorial' ? 'rgba(15, 76, 92, 0.07)' : 'rgba(255, 255, 255, 0.07)';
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

  // 2. Outer Card Geometry (Respects IG Story 160px top / 200px bottom safe zones)
  const cardX = isStory ? 64 : 44;
  const cardY = isStory ? 168 : 44;
  const cardW = W - cardX * 2;
  const cardH = isStory ? H - 368 : H - 88;
  const stubH = isStory ? 440 : 288;
  const splitY = cardY + cardH - stubH;

  // Card shadow
  ctx.save();
  ctx.shadowColor = 'rgba(20, 33, 43, 0.24)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fillStyle = p.card;
  ctx.fill();
  ctx.restore();

  // Clip card contents
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.clip();

  // Bottom stub surface
  ctx.fillStyle = p.stubBg;
  ctx.fillRect(cardX, splitY, cardW, stubH);

  // Optional Editorial Photo Banner
  let cursorY = cardY + (isStory ? 52 : 34);
  const padX = cardX + (isStory ? 54 : 44);
  const innerW = cardW - (isStory ? 108 : 88);

  if (theme === 'editorial') {
    const heroH = isStory ? 340 : 170;
    const candidateSrc =
      trip.coverImage || trip.catalogItems.find((i) => i.imageUrl)?.imageUrl || '';
    const heroImg = await loadImageOptional(candidateSrc);
    if (heroImg) {
      const scale = Math.max(cardW / heroImg.width, heroH / heroImg.height);
      const dw = heroImg.width * scale;
      const dh = heroImg.height * scale;
      ctx.save();
      ctx.beginPath();
      ctx.rect(cardX, cardY, cardW, heroH);
      ctx.clip();
      ctx.drawImage(heroImg, cardX + (cardW - dw) / 2, cardY + (heroH - dh) / 2, dw, dh);
      const grad = ctx.createLinearGradient(0, cardY, 0, cardY + heroH);
      grad.addColorStop(0, 'rgba(20, 33, 43, 0.45)');
      grad.addColorStop(1, 'rgba(20, 33, 43, 0.72)');
      ctx.fillStyle = grad;
      ctx.fillRect(cardX, cardY, cardW, heroH);
      ctx.restore();
    } else {
      ctx.fillStyle = '#0F4C5C';
      ctx.fillRect(cardX, cardY, cardW, heroH);
    }

    // Editorial overlay header inside hero
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 28px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.fillText('JastipGo · Rekber Aman', padX, cardY + 54);
    ctx.font = '600 24px "JetBrains Mono", monospace';
    ctx.fillStyle = '#E6A15C';
    const routeTag = isReady
      ? `${trip.originCity.toUpperCase()} · READY INDO`
      : `${trip.airportCode || trip.destinationCity.toUpperCase()} -> CGK`;
    ctx.fillText(routeTag, padX, cardY + heroH - 34);
    cursorY = cardY + heroH + (isStory ? 44 : 28);
  } else {
    // Top Brand Bar inside card
    ctx.fillStyle = p.ink;
    ctx.font = '800 30px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.fillText('JastipGo', padX, cursorY + 26);
    const jgWidth = ctx.measureText('JastipGo').width;
    ctx.fillStyle = p.accent;
    ctx.fillText('.', padX + jgWidth + 2, cursorY + 26);

    // Status Pill on right
    const statusText =
      trip.status === 'open'
        ? isReady
          ? 'READY INDO · OPEN'
          : 'OPEN PO HANDCARRY'
        : trip.status.toUpperCase();
    ctx.font = '700 22px "Source Sans 3", system-ui, sans-serif';
    const pillW = ctx.measureText(statusText).width + 40;
    drawRoundedRect(ctx, padX + innerW - pillW, cursorY - 6, pillW, 44, 22);
    ctx.fillStyle = p.badgeBg;
    ctx.fill();
    ctx.fillStyle = p.badgeInk;
    ctx.fillText(statusText, padX + innerW - pillW + 20, cursorY + 23);

    cursorY += isStory ? 78 : 56;
  }

  // 3. Route Headline & Trip Title
  if (theme !== 'editorial') {
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillStyle = p.accent;
    const routeText = isReady
      ? `${trip.originCity.toUpperCase()} · KIRIM KURIR LOKAL`
      : `${trip.destinationCity.toUpperCase()} (${trip.airportCode || 'INTL'})  ->  CGK`;
    ctx.fillText(routeText, padX, cursorY);
    cursorY += isStory ? 46 : 36;
  }

  ctx.fillStyle = p.ink;
  const titleFontSize = isStory ? 54 : 38;
  ctx.font = `800 ${titleFontSize}px "Bricolage Grotesque", system-ui, sans-serif`;
  const tripTitle =
    trip.title ||
    (isReady
      ? `Ready Indo ${trip.destinationCity}`
      : `PO Handcarry ${trip.destinationCity}, ${trip.destinationCountry}`);
  const titleLines = wrapText(ctx, tripTitle, innerW, 2);
  for (const line of titleLines) {
    ctx.fillText(line, padX, cursorY + titleFontSize * 0.85);
    cursorY += titleFontSize * 1.15;
  }
  cursorY += isStory ? 18 : 10;

  // 4. Promo Hook Banner
  const cleanHook = (promoHook || buildDefaultPromoHook(trip)).trim();
  if (cleanHook) {
    ctx.font = `600 ${isStory ? 28 : 22}px "Source Sans 3", system-ui, sans-serif`;
    const hookLines = wrapText(ctx, cleanHook, innerW - 44, 2);
    const boxH = hookLines.length * (isStory ? 38 : 28) + (isStory ? 28 : 20);
    drawRoundedRect(ctx, padX, cursorY, innerW, boxH, 18);
    ctx.fillStyle = theme === 'boarding' ? '#FFFFFF' : '#F1EDE4';
    ctx.fill();
    ctx.fillStyle = p.ink;
    let hy = cursorY + (isStory ? 40 : 29);
    for (const hl of hookLines) {
      ctx.fillText(hl, padX + 22, hy);
      hy += isStory ? 38 : 28;
    }
    cursorY += boxH + (isStory ? 34 : 20);
  }

  // 5. Key Transparency Metrics (3 Columns)
  const metricsH = isStory ? 142 : 104;
  drawRoundedRect(ctx, padX, cursorY, innerW, metricsH, 20);
  ctx.fillStyle = theme === 'boarding' ? '#EAE5D9' : '#F8F6F1';
  ctx.fill();

  const colW = innerW / 3;
  const metrics = isReady
    ? [
        { label: 'EST. KIRIM', val: formatDateID(trip.estShipDate) },
        { label: 'FEE JASTIPER', val: formatFeeLabel(trip.feeType, trip.feeValue) },
        { label: 'PROTEKSI', val: 'Rekber Aman' },
      ]
    : [
        { label: 'KURS JASTIPER', val: `1 ${trip.currencyCode} = ${formatIDR(trip.exchangeRateIdr)}` },
        { label: 'FEE JASTIPER', val: formatFeeLabel(trip.feeType, trip.feeValue) },
        { label: 'SISA BAGASI', val: `${trip.baggageRemainingKg} / ${trip.baggageTotalKg} kg` },
      ];

  metrics.forEach((m, idx) => {
    const mx = padX + idx * colW + 22;
    ctx.fillStyle = p.inkMuted;
    ctx.font = `700 ${isStory ? 19 : 16}px "Source Sans 3", system-ui, sans-serif`;
    ctx.fillText(m.label, mx, cursorY + (isStory ? 44 : 34));

    ctx.fillStyle = p.ink;
    let valSize = isStory ? 23 : 20;
    while (valSize > 16) {
      ctx.font = `700 ${valSize}px "JetBrains Mono", monospace`;
      if (ctx.measureText(m.val).width <= colW - 26) break;
      valSize -= 1;
    }
    ctx.fillText(m.val, mx, cursorY + (isStory ? 96 : 74));
  });
  cursorY += metricsH + (isStory ? 34 : 20);

  // 6. Optional Top Etalase Items (up to 2)
  if (showCatalog && trip.catalogItems.length > 0 && cursorY + (isStory ? 210 : 120) < splitY - 24) {
    ctx.fillStyle = p.inkMuted;
    ctx.font = `700 ${isStory ? 20 : 16}px "Source Sans 3", system-ui, sans-serif`;
    ctx.fillText('ETALASE PILIHAN', padX, cursorY + 14);
    cursorY += isStory ? 34 : 26;

    const maxItems = isStory ? 2 : 1;
    for (const item of trip.catalogItems.slice(0, maxItems)) {
      const rowH = isStory ? 78 : 58;
      drawRoundedRect(ctx, padX, cursorY, innerW, rowH, 16);
      ctx.fillStyle = theme === 'boarding' ? '#FFFFFF' : '#F8F6F1';
      ctx.fill();

      ctx.fillStyle = p.ink;
      ctx.font = `700 ${isStory ? 24 : 20}px "Source Sans 3", system-ui, sans-serif`;
      const itemTitle = wrapText(ctx, item.title, innerW - 220, 1)[0] || item.title;
      ctx.fillText(itemTitle, padX + 20, cursorY + (isStory ? 47 : 36));

      ctx.fillStyle = p.accent;
      ctx.font = `700 ${isStory ? 24 : 20}px "JetBrains Mono", monospace`;
      const priceText = formatForeign(item.foreignPrice, trip.currencyCode);
      const pw = ctx.measureText(priceText).width;
      ctx.fillText(priceText, padX + innerW - pw - 20, cursorY + (isStory ? 47 : 36));
      cursorY += rowH + (isStory ? 14 : 10);
    }
  }

  // 7. Jastiper Identity Strip above perforation
  const jRowY = splitY - (isStory ? 96 : 64);
  if (jRowY > cursorY + 8) {
    ctx.fillStyle = '#0F4C5C';
    ctx.beginPath();
    ctx.arc(padX + 28, jRowY + 24, 28, 0, Math.PI * 2);
    ctx.fill();

    const initials = trip.jastiperName
      .split(' ')
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 22px "Bricolage Grotesque", system-ui, sans-serif';
    const iw = ctx.measureText(initials).width;
    ctx.fillText(initials, padX + 28 - iw / 2, jRowY + 32);

    ctx.fillStyle = p.ink;
    ctx.font = `700 ${isStory ? 26 : 22}px "Source Sans 3", system-ui, sans-serif`;
    ctx.fillText(
      `${trip.jastiperName}${trip.jastiperVerified ? ' ✓' : ''}`,
      padX + 72,
      jRowY + 20,
    );

    ctx.fillStyle = p.inkMuted;
    ctx.font = `600 ${isStory ? 22 : 18}px "Source Sans 3", system-ui, sans-serif`;
    ctx.fillText(
      `★ ${trip.jastiperRating.toFixed(1)} · ${trip.jastiperCompletedTrips} trip selesai · Dilindungi Rekber`,
      padX + 72,
      jRowY + 50,
    );
  }

  // 8. Dashed Ticket Perforation Line
  ctx.save();
  ctx.strokeStyle = p.divider;
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(cardX + 26, splitY);
  ctx.lineTo(cardX + cardW - 26, splitY);
  ctx.stroke();
  ctx.restore();

  // 9. QR Stub Content
  const qrSize = isStory ? 280 : 204;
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
  const qrBoxY = splitY + (stubH - qrBoxSize) / 2;
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 20);
  ctx.fillStyle = p.qrBg;
  ctx.fill();
  ctx.drawImage(qrCanvas, qrBoxX + 12, qrBoxY + 12, qrSize, qrSize);

  const stubTextColor = theme === 'editorial' ? '#FFFFFF' : p.ink;
  const stubMutedColor = theme === 'editorial' ? '#B5D2D8' : p.inkMuted;
  const textMaxW = innerW - qrBoxSize - 32;
  const textStartY = splitY + (isStory ? 112 : 74);

  ctx.fillStyle = theme === 'editorial' ? '#E6A15C' : p.accent;
  ctx.font = `800 ${isStory ? 22 : 18}px "JetBrains Mono", monospace`;
  ctx.fillText('SCAN QR UNTUK TITIP', padX, textStartY);

  ctx.fillStyle = stubTextColor;
  ctx.font = `800 ${isStory ? 38 : 28}px "Bricolage Grotesque", system-ui, sans-serif`;
  const ctaLines = wrapText(
    ctx,
    isReady ? 'Pesan Ready Indo Sekarang' : 'Kunci Slot Bagasi Sekarang',
    textMaxW,
    2,
  );
  let cy = textStartY + (isStory ? 52 : 38);
  for (const cl of ctaLines) {
    ctx.fillText(cl, padX, cy);
    cy += isStory ? 46 : 34;
  }

  ctx.fillStyle = stubMutedColor;
  ctx.font = `600 ${isStory ? 22 : 18}px "Source Sans 3", system-ui, sans-serif`;
  const subLines = wrapText(
    ctx,
    'Bayar aman lewat Rekber JastipGo · Bisa DP 50% & lacak status real-time',
    textMaxW,
    2,
  );
  cy += 8;
  for (const sl of subLines) {
    ctx.fillText(sl, padX, cy);
    cy += isStory ? 30 : 24;
  }

  ctx.restore(); // end card clip

  // 10. Semicircular Boarding-Pass Notches at splitY
  ctx.save();
  ctx.fillStyle = p.bg;
  ctx.beginPath();
  ctx.arc(cardX, splitY, 22, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cardX + cardW, splitY, 22, Math.PI / 2, -Math.PI / 2);
  ctx.fill();
  ctx.restore();
}
