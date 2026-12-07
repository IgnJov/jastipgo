import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Receipt, Upload, X } from 'lucide-react';
import { api } from '../api/client';
import type { Order } from '../types';

interface ReceiptUploadModalProps {
  order: Order;
  onClose: () => void;
  onUploaded: (updatedOrder: Order) => void;
}

// Clean sample receipt PNG generator via canvas for instant demo testing
function createSampleReceiptDataUrl(orderCode: string, itemTitle: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#F8F6F1';
    ctx.fillRect(0, 0, 480, 360);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(40, 24, 400, 312);
    ctx.strokeStyle = '#DDD7C9';
    ctx.strokeRect(40, 24, 400, 312);
    ctx.fillStyle = '#0F4C5C';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('STRUK BELANJA RESMI', 70, 74);
    ctx.fillStyle = '#14212B';
    ctx.font = '15px monospace';
    ctx.fillText(`ORDER: ${orderCode}`, 70, 118);
    ctx.fillText(`ITEM : ${itemTitle.slice(0, 32)}`, 70, 152);
    ctx.fillText('STATUS: PAID / AUTHENTIC STORE', 70, 186);
    ctx.fillStyle = '#16653E';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('VERIFIED BY JASTIPGO REKBER', 70, 248);
  }
  return canvas.toDataURL('image/png');
}

export function ReceiptUploadModal({ order, onClose, onUploaded }: ReceiptUploadModalProps) {
  const isReadyIndo = order.fulfillmentMode === 'ready_indo';
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [actualForeignPrice, setActualForeignPrice] = useState(String(order.foreignPrice));
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const [error, setError] = useState('');

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUseSample = () => {
    setImageDataUrl(createSampleReceiptDataUrl(order.orderCode, order.itemTitle));
    setNote(isReadyIndo ? 'Barang sudah di-packing bubble wrap, siap kurir lokal.' : 'Dibeli di official store lengkap dengan struk.');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!imageDataUrl) {
      setError('Pilih file foto struk/barang atau gunakan Contoh Struk Demo.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api.uploadReceipt(order.id, {
        imageDataUrl,
        actualForeignPrice: Number(actualForeignPrice || order.foreignPrice),
        note,
      });
      onUploaded(res.order);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="receipt-modal-title">
      <div className="modal-sheet" style={{ maxWidth: 500 }}>
        <div className="modal-header">
          <div>
            <h2 id="receipt-modal-title" style={{ fontSize: '1.3rem' }}>
              {isReadyIndo ? 'Upload Foto Barang / Packing' : 'Upload Struk Belanja & Handcarry'}
            </h2>
            <p style={{ color: 'var(--ink-secondary)', fontSize: '0.88rem', marginTop: 4 }}>
              {order.orderCode} · {order.itemTitle}
            </p>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="field">
            <label htmlFor="receipt-file">
              {isReadyIndo ? 'Foto Barang / Kemasan (PNG/JPG)' : 'Foto Struk Toko & Barang (PNG/JPG)'}
            </label>
            <input
              id="receipt-file"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
            />
          </div>

          <button type="button" className="btn btn-outline btn-sm" onClick={handleUseSample}>
            <Receipt size={15} />
            Gunakan Contoh Struk Demo (Untuk Uji Cepat)
          </button>

          {imageDataUrl && (
            <img
              src={imageDataUrl}
              alt="Pratinjau struk belanja"
              style={{
                width: '100%',
                maxHeight: 200,
                objectFit: 'contain',
                borderRadius: 10,
                border: '1px solid var(--border-hairline)',
                background: 'var(--bg-paper)',
              }}
            />
          )}

          {!isReadyIndo && (
            <div className="field">
              <label htmlFor="receipt-price">Harga Aktual di Struk ({order.currencyCode})</label>
              <input
                id="receipt-price"
                type="number"
                value={actualForeignPrice}
                onChange={(e) => setActualForeignPrice(e.target.value)}
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="receipt-note">Catatan untuk Penitip</label>
            <input
              id="receipt-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isReadyIndo
                  ? 'Contoh: Sudah dikemas aman dengan bubble wrap'
                  : 'Contoh: Dibeli di Ginza Flagship, siap dibawa pulang'
              }
            />
          </div>

          <button type="submit" className="btn btn-teal" disabled={loading}>
            <Upload size={17} />
            {loading
              ? 'Mengunggah...'
              : isReadyIndo
                ? 'Simpan Foto Barang'
                : 'Unggah Struk & Tandai Dibawa Pulang'}
          </button>
        </form>
      </div>
    </div>
  );
}
