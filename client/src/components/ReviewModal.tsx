import { useEffect, useState, type FormEvent } from 'react';
import { Star, X } from 'lucide-react';
import { api } from '../api/client';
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
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="review-modal-title">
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

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
              Rating Pengalaman Titip
            </span>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`${star} bintang`}
                  className={`btn btn-sm ${rating >= star ? 'btn-teal' : 'btn-outline'}`}
                >
                  <Star size={15} fill={rating >= star ? 'currentColor' : 'none'} />
                  {star}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
              Kelebihan Jastiper
            </span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              {REVIEW_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={`preset-photo-btn ${selectedTags.includes(tag) ? 'active' : ''}`}
                  style={{ padding: '6px 10px' }}
                  onClick={() => toggleTag(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="review-comment">Ulasan Singkat</label>
            <textarea
              id="review-comment"
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Ceritakan keaslian barang, kecepatan kirim, dan transparansi struk."
            />
          </div>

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
