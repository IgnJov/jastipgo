import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, ImagePlus, Send, X } from 'lucide-react';
import { api } from '../api/client';
import type { Order, ProposalType } from '../types';

interface OrderProposalModalProps {
  order: Order;
  onClose: () => void;
  onSubmitted: () => void;
}

export function OrderProposalModal({ order, onClose, onSubmitted }: OrderProposalModalProps) {
  const [proposalType, setProposalType] = useState<ProposalType>('PRICE_CHANGE');
  const [proposedTitle, setProposedTitle] = useState(order.itemTitle);
  const [proposedForeignPrice, setProposedForeignPrice] = useState<number>(order.foreignPrice);
  const [reason, setReason] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setError('Ukuran foto bukti toko maksimal 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoUrl(reader.result);
        setError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.createProposal(order.id, {
        proposalType,
        proposedTitle: proposalType === 'SUBSTITUTE_ITEM' ? proposedTitle : undefined,
        proposedForeignPrice: proposalType === 'OUT_OF_STOCK' ? null : proposedForeignPrice,
        reason,
        photoUrl: photoUrl || undefined,
      });
      onSubmitted();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="proposal-modal-title">
      <div className="modal-sheet" style={{ maxWidth: 520 }}>
        <div className="modal-header">
          <div>
            <h2 id="proposal-modal-title" style={{ fontSize: '1.25rem' }}>
              Update Kondisi Toko
            </h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginTop: 3 }}>
              {order.orderCode} · {order.itemTitle}
            </p>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field">
            <label htmlFor="prop-type">Jenis Kondisi di Toko</label>
            <select
              id="prop-type"
              value={proposalType}
              onChange={(e) => setProposalType(e.target.value as ProposalType)}
            >
              <option value="PRICE_CHANGE">Harga Toko Berubah</option>
              <option value="SUBSTITUTE_ITEM">Varian Kosong — Usulkan Barang Pengganti</option>
              <option value="OUT_OF_STOCK">Barang Habis Total (Refund Penuh)</option>
            </select>
          </div>

          {proposalType === 'SUBSTITUTE_ITEM' && (
            <div className="field">
              <label htmlFor="prop-title">Nama / Varian Barang Pengganti</label>
              <input
                id="prop-title"
                required
                value={proposedTitle}
                onChange={(e) => setProposedTitle(e.target.value)}
                placeholder="Contoh: Uji Matcha 40g Kaleng Merah (Edisi Baru)"
              />
            </div>
          )}

          {proposalType !== 'OUT_OF_STOCK' && (
            <div className="field">
              <label htmlFor="prop-price">
                Harga Terbaru di Toko ({order.currencyCode})
              </label>
              <input
                id="prop-price"
                type="number"
                required
                min={1}
                value={proposedForeignPrice}
                onChange={(e) => setProposedForeignPrice(Number(e.target.value))}
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="prop-reason">Keterangan untuk Penitip</label>
            <textarea
              id="prop-reason"
              rows={2}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                proposalType === 'OUT_OF_STOCK'
                  ? 'Contoh: Stok di seluruh cabang Ginza dan Shibuya sudah habis.'
                  : 'Jelaskan perubahan harga atau kondisi rak toko saat ini.'
              }
            />
          </div>

          <div className="field">
            <label htmlFor="prop-photo">Foto Rak / Label Harga Toko (Opsional, maks 1 MB)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                <ImagePlus size={14} /> Upload Foto Toko
                <input
                  id="prop-photo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoUpload}
                  style={{ display: 'none' }}
                />
              </label>
              {photoUrl && (
                <img
                  src={photoUrl}
                  alt="Bukti foto toko"
                  style={{ width: 44, height: 44, borderRadius: 8, objectFit: 'cover' }}
                />
              )}
            </div>
          </div>

          {proposalType === 'OUT_OF_STOCK' && (
            <div className="alert-warn" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <AlertTriangle size={16} />
              <span>Jika Penitip menyetujui, pesanan dibatalkan dan dana Rekber dikembalikan penuh.</span>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Send size={15} />
              {saving ? 'Mengirim...' : 'Kirim ke Penitip'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
