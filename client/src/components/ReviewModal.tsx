import { useEffect, useState, type FormEvent } from 'react';
import { Star, X } from 'lucide-react';
import { api } from '../api/client';
import { FormField, StyledTextarea } from './ui/FormPrimitives';
import type { Order } from '../types';

interface ReviewModalProps {
  order: Order;
  onClose: () => void;
  onSubmitted: () => void;
}

const REVIEW_TAGS = ['Barang Ori', 'Packing Aman', 'Komunikasi Cepat', 'Struk Jelas'];

export function ReviewModal({ order, onClose, onSubmitted }: ReviewModalProps) {
  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>(['Barang Ori', 'Packing Aman']);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.submitReview(order.id, {
        rating,
        tags: selectedTags.join(', '),
        comment,
      });
      onSubmitted();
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
      aria-labelledby="review-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet" style={{ maxWidth: 480 }}>
        <div className="modal-header">
          <div>
            <h2 id="review-modal-title" style={{ fontSize: '1.25rem' }}>
              Beri Ulasan Terverifikasi
            </h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginTop: 3 }}>
              {order.orderCode} · Jastiper {order.jastiperName}
            </p>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="f-stack">
          <FormField label="Rating Pengalaman Titip" required>
            <div className="star-rating-row">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`${star} bintang`}
                  className={`star-btn${rating >= star ? ' active' : ''}`}
                >
                  <Star size={18} fill={rating >= star ? 'currentColor' : 'none'} />
                </button>
              ))}
            </div>
          </FormField>

          <FormField label="Kelebihan Jastiper" hint="Pilih yang sesuai">
            <div className="preset-row">
              {REVIEW_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={`preset-chip${selectedTags.includes(tag) ? ' active' : ''}`}
                  onClick={() => toggleTag(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          </FormField>

          <FormField label="Ulasan Singkat" htmlFor="review-comment" hint="Opsional">
            <StyledTextarea
              id="review-comment"
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Ceritakan keaslian barang, kecepatan kirim, dan transparansi struk."
            />
          </FormField>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Mengirim...' : 'Kirim Ulasan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
