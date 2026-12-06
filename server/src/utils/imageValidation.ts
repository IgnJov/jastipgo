export function validateImageDataUrl(dataUrl: string, label = 'gambar struk'): string {
  const match = /^data:(image\/(png|jpeg|jpg|webp));base64,(.+)$/.exec(dataUrl);
  if (!match) {
    throw new Error(`Format ${label} harus berupa PNG, JPG, atau WEBP.`);
  }
  const buffer = Buffer.from(match[3], 'base64');
  if (buffer.length > 1024 * 1024) {
    throw new Error(`Ukuran ${label} maksimal 1 MB untuk penyimpanan cloud.`);
  }
  return dataUrl;
}

export function validateOptionalImageUrl(value: unknown, label = 'foto produk'): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (raw.startsWith('data:')) {
    return validateImageDataUrl(raw, label);
  }
  if (raw.startsWith('/images/') || /^https?:\/\/.+/i.test(raw)) {
    return raw;
  }
  throw new Error(`Format ${label} tidak valid. Gunakan upload PNG/JPG/WEBP (maks 1 MB), preset, atau URL http(s).`);
}
