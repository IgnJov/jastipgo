import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, ShieldAlert, X } from 'lucide-react';
import { api } from '../api/client';
import { FormField, StyledSelect, StyledTextarea } from './ui/FormPrimitives';
import type { DisputeCategory, Order } from '../types';

interface DisputeModalProps {
  order: Order;
  onClose: () => void;
  onOpened: () => void;
}

export function DisputeModal({ order, onClose, onOpened }: DisputeModalProps) {
  const [category, setCategory] = useState<DisputeCategory>('DAMAGED');
  const [description, setDescription] = useState('');
  const [evidenceImageUrl, setEvidenceImageUrl] = useState('');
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
      setError('Ukuran foto bukti unboxing maksimal 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEvidenceImageUrl(reader.result);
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
      await api.openDispute(order.id, {
        category,
        description,
        evidenceImageUrl: evidenceImageUrl || undefined,
      });
      onOpened();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dispute-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet" style={{ maxWidth: 500 }}>
        <div className="modal-header">
          <div>
            <h2 id="dispute-modal-title" style={{ fontSize: '1.25rem' }}>
              Komplain &amp; Bekukan Rekber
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

        <form onSubmit={handleSubmit} className="f-stack">
          <FormField label="Kategori Kendala" htmlFor="dispute-category" required>
            <StyledSelect
              id="dispute-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as DisputeCategory)}
            >
              <option value="DAMAGED">Barang Rusak / Pecah / Penyok</option>
              <option value="WRONG_ITEM">Barang / Varian Tidak Sesuai</option>
              <option value="COUNTERFEIT">Indikasi Barang Tidak Ori / KW</option>
              <option value="NOT_RECEIVED">Paket Belum Diterima / Hilang</option>
              <option value="OTHER">Kendala Lainnya</option>
            </StyledSelect>
          </FormField>

          <FormField label="Jelaskan Detail Masalah" htmlFor="dispute-desc" required>
            <StyledTextarea
              id="dispute-desc"
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ceritakan kondisi paket saat unboxing dan solusi yang diharapkan (refund/tukar)."
            />
          </FormField>

          <FormField label="Foto Bukti Unboxing" htmlFor="dispute-photo" hint="Opsional · maks 1 MB">
            <label className="upload-dropzone" htmlFor="dispute-photo">
              <ImagePlus size={20} color="var(--brand-teal)" />
              <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                {evidenceImageUrl ? 'Ganti Foto Bukti Unboxing' : 'Tap untuk Upload Foto Unboxing'}
              </span>
              <span className="f-hint">PNG, JPG, atau WebP</span>
              <input
                id="dispute-photo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handlePhotoUpload}
                style={{ display: 'none' }}
              />
            </label>
            {evidenceImageUrl && (
              <img
                src={evidenceImageUrl}
                alt="Bukti unboxing"
                style={{ width: 64, height: 64, borderRadius: 8, objectFit: 'cover', marginTop: 6 }}
              />
            )}
          </FormField>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <ShieldAlert size={15} />
              {saving ? 'Membekukan...' : 'Buka Komplain & Bekukan Dana'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
