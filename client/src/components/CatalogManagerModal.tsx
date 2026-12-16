import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import { useLookups } from '../hooks/useLookups';
import type { CatalogItem, Trip } from '../types';
import { formatForeign } from '../utils/format';

interface CatalogManagerModalProps {
  trip: Trip;
  onClose: () => void;
  onUpdated: (trip: Trip) => void;
  onNotify: (msg: string) => void;
}

const PHOTO_PRESETS = [
  { label: 'Tokyo Matcha', url: '/images/tokyo-matcha.jpg' },
  { label: 'Seoul Skincare', url: '/images/seoul-skincare.jpg' },
  { label: 'Bandung Bolen', url: '/images/bandung-bolen.jpg' },
  { label: 'Singapore Popcorn', url: '/images/singapore-popcorn.jpg' },
];

export function CatalogManagerModal({
  trip: initialTrip,
  onClose,
  onUpdated,
  onNotify,
}: CatalogManagerModalProps) {
  const { categories: canonicalCategories } = useLookups();
  const [trip, setTrip] = useState<Trip>(initialTrip);
  const isReadyIndo = trip.fulfillmentMode === 'ready_indo';

  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(canonicalCategories[0] ?? 'Skincare & Beauty');
  const [foreignPrice, setForeignPrice] = useState<number>(isReadyIndo ? 150000 : 2500);
  const [estWeightKg, setEstWeightKg] = useState<number>(0.5);
  const [stockQty, setStockQty] = useState<number>(5);
  const [imageUrl, setImageUrl] = useState<string>(
    isReadyIndo ? '/images/bandung-bolen.jpg' : '/images/tokyo-matcha.jpg',
  );
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyDeleteId, setBusyDeleteId] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const resetForm = () => {
    setEditingItemId(null);
    setTitle('');
    setCategory(canonicalCategories[0] ?? 'Skincare & Beauty');
    setForeignPrice(isReadyIndo ? 150000 : 2500);
    setEstWeightKg(0.5);
    setStockQty(5);
    setImageUrl(isReadyIndo ? '/images/bandung-bolen.jpg' : '/images/tokyo-matcha.jpg');
    setDescription('');
    setError('');
  };

  const startEditItem = (item: CatalogItem) => {
    setEditingItemId(item.id);
    setTitle(item.title);
    setCategory(item.category);
    setForeignPrice(item.foreignPrice);
    setEstWeightKg(item.estWeightKg);
    setStockQty(item.stockQty);
    setImageUrl(item.imageUrl);
    setDescription(item.description);
    setError('');
  };

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setError('Ukuran foto produk maksimal 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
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
      const payload = {
        title: title.trim(),
        category: category.trim() || 'Umum',
        foreignPrice,
        estWeightKg,
        stockQty,
        imageUrl: imageUrl.trim(),
        description: description.trim(),
      };
      const res = editingItemId
        ? await api.updateCatalogItem(trip.id, editingItemId, payload)
        : await api.addCatalogItem(trip.id, payload);
      setTrip(res.trip);
      onUpdated(res.trip);
      onNotify(
        editingItemId
          ? 'Item katalog berhasil diperbarui!'
          : 'Item baru ditambahkan ke etalase Jastip!',
      );
      resetForm();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (itemId: number) => {
    setBusyDeleteId(itemId);
    setError('');
    try {
      const res = await api.deleteCatalogItem(trip.id, itemId);
      setTrip(res.trip);
      onUpdated(res.trip);
      if (editingItemId === itemId) {
        resetForm();
      }
      onNotify('Item katalog dihapus dari etalase.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyDeleteId(null);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="catalog-modal-title">
      <div className="modal-sheet" style={{ maxWidth: 'min(960px, 100%)' }}>
        <style>{`
          .catalog-manager-layout {
            display: grid;
            grid-template-columns: 1fr;
            gap: 18px;
            align-items: start;
          }
          @media (min-width: 768px) {
            .catalog-manager-layout {
              grid-template-columns: minmax(280px, 0.95fr) minmax(360px, 1.15fr);
            }
            .catalog-manager-layout .catalog-manager-list {
              max-height: 520px;
            }
          }
        `}</style>
        <div className="modal-header">
          <div>
            <h2 id="catalog-modal-title" style={{ fontSize: '1.3rem' }}>
              Kelola Etalase · {trip.destinationCity}
            </h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginTop: 3 }}>
              {isReadyIndo ? 'Ready Indo (IDR)' : `PO Handcarry (${trip.currencyCode})`} ·{' '}
              {trip.catalogItems.length} item di etalase
            </p>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        <div className="catalog-manager-layout">
          {/* Existing Catalog Items */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
            <strong style={{ fontSize: '0.88rem', color: 'var(--ink-primary)' }}>
              Daftar Barang di Etalase ({trip.catalogItems.length})
            </strong>
            {trip.catalogItems.length === 0 ? (
              <div className="empty-state" style={{ padding: '20px 16px' }}>
                <strong>Etalase masih kosong</strong>
                <span>Tambahkan produk pilihan Anda di form samping agar Penitip bisa langsung klik pesan.</span>
              </div>
            ) : (
              <div className="catalog-manager-list">
                {trip.catalogItems.map((item) => (
                  <div
                    key={item.id}
                    className={`catalog-manager-row ${editingItemId === item.id ? 'editing' : ''}`}
                  >
                    <div className="catalog-manager-info">
                      {item.imageUrl ? (
                        <img src={item.imageUrl} alt={item.title} className="catalog-manager-thumb" />
                      ) : (
                        <div className="catalog-manager-thumb placeholder">Foto</div>
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: '0.9rem' }}>{item.title}</strong>
                          <span className="badge badge-ink">{item.category}</span>
                          {item.stockQty <= 0 && <span className="badge badge-danger">Habis</span>}
                        </div>
                        <div className="mono" style={{ fontSize: '0.82rem', color: 'var(--brand-teal)', marginTop: 2 }}>
                          {formatForeign(item.foreignPrice, trip.currencyCode)} · Stok {item.stockQty} · {item.estWeightKg} kg
                        </div>
                        {item.description && (
                          <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                            {item.description}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="catalog-manager-actions">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => startEditItem(item)}
                        aria-label={`Edit ${item.title}`}
                      >
                        <Pencil size={14} /> Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busyDeleteId === item.id}
                        onClick={() => handleDeleteItem(item.id)}
                        aria-label={`Hapus ${item.title}`}
                      >
                        <Trash2 size={14} /> Hapus
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
            {error && <div className="alert-error">{error}</div>}

            {/* Add / Edit Item Form */}
            <form
              onSubmit={handleSubmit}
              className="summary-box"
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <strong style={{ fontSize: '0.94rem' }}>
              {editingItemId ? 'Edit Item Katalog' : 'Tambah Item Katalog Baru'}
            </strong>
            {editingItemId && (
              <button type="button" className="btn btn-outline btn-sm" onClick={resetForm}>
                Batal Edit
              </button>
            )}
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="cat-title">Nama Barang</label>
              <input
                id="cat-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Uji Matcha Ceremonial 40g"
              />
            </div>

            <div className="field">
              <label htmlFor="cat-category">Kategori</label>
              <select
                id="cat-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {category && !canonicalCategories.includes(category) && (
                  <option value={category}>{category}</option>
                )}
                {canonicalCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="cat-price">
                {isReadyIndo ? 'Harga Jual (IDR)' : `Harga Toko (${trip.currencyCode})`}
              </label>
              <input
                id="cat-price"
                type="number"
                required
                min={1}
                value={foreignPrice}
                onChange={(e) => setForeignPrice(Number(e.target.value))}
              />
            </div>

            <div className="field">
              <label htmlFor="cat-weight">Estimasi Berat (kg)</label>
              <input
                id="cat-weight"
                type="number"
                required
                min={0.1}
                step="0.1"
                value={estWeightKg}
                onChange={(e) => setEstWeightKg(Number(e.target.value))}
              />
            </div>

            <div className="field">
              <label htmlFor="cat-stock">Stok Tersedia (qty)</label>
              <input
                id="cat-stock"
                type="number"
                required
                min={0}
                value={stockQty}
                onChange={(e) => setStockQty(Math.max(0, Number(e.target.value)))}
              />
            </div>

            <div className="field">
              <label htmlFor="cat-image-url">URL Foto Opsional</label>
              <input
                id="cat-image-url"
                value={imageUrl.startsWith('data:') ? '' : imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://... atau pilih preset / upload"
              />
            </div>

            <div className="field field-full">
              <label htmlFor="cat-photo-upload">Foto Produk (Upload maks 1 MB atau pilih preset)</label>
              <div className="preset-photo-row">
                <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                  <ImagePlus size={14} /> Upload Foto
                  <input
                    id="cat-photo-upload"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePhotoUpload}
                    style={{ display: 'none' }}
                  />
                </label>
                {PHOTO_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    className={`preset-photo-btn ${imageUrl === preset.url ? 'active' : ''}`}
                    onClick={() => setImageUrl(preset.url)}
                  >
                    <img src={preset.url} alt={preset.label} />
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>
              {imageUrl && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
                  <img
                    src={imageUrl}
                    alt="Preview foto produk"
                    style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border-subtle)' }}
                  />
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setImageUrl('')}
                  >
                    Hapus Foto
                  </button>
                </div>
              )}
            </div>

            <div className="field field-full">
              <label htmlFor="cat-desc">Deskripsi Singkat</label>
              <input
                id="cat-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Varian, ukuran, atau catatan pembelian"
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Tutup
            </button>
            <button type="submit" className="btn btn-teal" disabled={saving}>
              {editingItemId ? <Save size={16} /> : <Plus size={16} />}
              {saving
                ? 'Menyimpan...'
                : editingItemId
                  ? 'Simpan Perubahan Item'
                  : 'Tambah ke Etalase'}
            </button>
          </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
