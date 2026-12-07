import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Lock, Receipt, Upload, X } from 'lucide-react';
import { api } from '../api/client';
import type { Order } from '../types';
import { hasPendingStoreProposal, isOrderReadyToShip } from '../utils/orderGrouping';

interface BulkReceiptModalProps {
  orders: Order[];
  itemLabel?: string;
  onClose: () => void;
  onCompleted: (result: {
    succeeded: Order[];
    skipped: Array<{ orderId: number; orderCode: string; reason: string }>;
  }) => void;
}

function createSampleBatchReceiptDataUrl(count: number, label?: string): string {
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
    ctx.fillText('STRUK BELANJA MASSAL', 70, 74);
    ctx.fillStyle = '#14212B';
    ctx.font = '15px monospace';
    ctx.fillText(`BATCH: ${count} PESANAN`, 70, 118);
    if (label) ctx.fillText(`ITEM : ${label.slice(0, 28)}`, 70, 152);
    ctx.fillText('STATUS: PAID / AUTHENTIC STORE', 70, 186);
    ctx.fillStyle = '#16653E';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('VERIFIED BY JASTIPGO REKBER', 70, 248);
  }
  return canvas.toDataURL('image/png');
}

export function BulkReceiptModal({
  orders,
  itemLabel,
  onClose,
  onCompleted,
}: BulkReceiptModalProps) {
  const eligible = orders.filter(
    (o) => o.status === 'PURCHASING' && !hasPendingStoreProposal(o) && !isOrderReadyToShip(o),
  );
  const locked = orders.filter((o) => o.status === 'PURCHASING' && hasPendingStoreProposal(o));
  const otherSkippedCount = orders.length - eligible.length - locked.length;

  const [imageDataUrl, setImageDataUrl] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!imageDataUrl) {
      setError('Mohon pilih foto struk atau gunakan contoh struk demo.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await api.bulkUploadReceipt({
        orderIds: orders.map((o) => o.id),
        imageDataUrl,
        note: note.trim() || undefined,
      });
      onCompleted(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal-card modal-compact"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-receipt-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="bulk-receipt-modal-title">Upload 1 Struk Belanja Massal</h2>
            <p className="modal-subtitle">
              {itemLabel ? `Barang: ${itemLabel}` : `${orders.length} pesanan dipilih`}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup">
            <X size={20} />
          </button>
        </div>

        <form className="modal-body" onSubmit={handleSubmit}>
          <div className="studio-bulk-summary">
            <p className="studio-bulk-ok">
              <strong>{eligible.length} pesanan siap diproses</strong> (harga kesepakatan tiap
              pesanan tetap dipertahankan).
            </p>
            {locked.length > 0 && (
              <p className="studio-bulk-warn">
                <Lock size={13} aria-hidden="true" />
                <span>
                  <strong>{locked.length} pesanan akan dilewati</strong> karena terkunci update
                  kondisi toko.
                </span>
              </p>
            )}
            {otherSkippedCount > 0 && (
              <p className="studio-bulk-muted">
                {otherSkippedCount} pesanan lain bukan tahap belanja dan akan dilewati.
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="bulk-receipt-file">Foto Struk / Barang Belanja</label>
            <div className="upload-row">
              <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={15} />
                Pilih Foto Struk
                <input
                  id="bulk-receipt-file"
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={handleFileChange}
                />
              </label>
              <button
                type="button"
                className="btn btn-teal btn-sm"
                onClick={() =>
                  setImageDataUrl(createSampleBatchReceiptDataUrl(eligible.length, itemLabel))
                }
              >
                <Receipt size={15} />
                Pakai Contoh Struk Demo
              </button>
            </div>
            {imageDataUrl && (
              <div style={{ marginTop: 10 }}>
                <img
                  src={imageDataUrl}
                  alt="Preview struk belanja massal"
                  style={{
                    maxHeight: 160,
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-hairline)',
                  }}
                />
              </div>
            )}
          </div>

          <div className="field">
            <label htmlFor="bulk-receipt-note">Catatan Belanja (Opsional)</label>
            <input
              id="bulk-receipt-note"
              type="text"
              placeholder="Contoh: Beli di Don Quijote Shibuya, semua sesuai"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {error && <div className="alert-error">{error}</div>}

          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Batal
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading || eligible.length === 0}
            >
              {loading ? 'Mengunggah...' : `Tandai Sudah Dibeli (${eligible.length})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
