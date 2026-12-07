import { useEffect, useState } from 'react';
import { HelpCircle, Plane, ShieldCheck, Store, X } from 'lucide-react';

interface HelpGuideModalProps {
  initialTab?: 'rekber' | 'jastiper' | 'customs';
  onClose: () => void;
}

export function HelpGuideModal({ initialTab = 'rekber', onClose }: HelpGuideModalProps) {
  const [tab, setTab] = useState<'rekber' | 'jastiper' | 'customs'>(initialTab);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet" style={{ maxWidth: 600 }}>
        <div className="modal-header">
          <div>
            <h2 id="help-guide-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <HelpCircle size={20} color="var(--brand-teal)" />
              Panduan JastipGo &amp; Rekber Aman
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
              Ringkasan cepat cara kerja Rekber, Update Kondisi Toko, dan aturan Bea Cukai.
            </p>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        <div className="segmented-control" role="tablist" aria-label="Topik panduan" style={{ width: '100%' }}>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'rekber'}
            className={`segmented-btn ${tab === 'rekber' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => setTab('rekber')}
          >
            <ShieldCheck size={15} />
            Rekber &amp; DP 50%
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'jastiper'}
            className={`segmented-btn ${tab === 'jastiper' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => setTab('jastiper')}
          >
            <Store size={15} />
            Studio Jastiper
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'customs'}
            className={`segmented-btn ${tab === 'customs' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => setTab('customs')}
          >
            <Plane size={15} />
            Bea Cukai
          </button>
        </div>

        {tab === 'rekber' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="summary-box">
              <strong>1. Dana Ditahan Aman di Rekber</strong>
              <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
                Pembayaran Penitip tidak langsung dikirim ke Jastiper. Dana ditahan di Rekber
                JastipGo hingga barang tiba di Indonesia dan Penitip menekan{' '}
                <strong>Konfirmasi Barang Diterima</strong>.
              </p>
            </div>
            <div className="summary-box">
              <strong>2. Opsi Bayar DP 50% vs Lunas 100%</strong>
              <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
                Untuk <strong>PO Handcarry</strong>, Penitip dapat membayar <strong>DP 50%</strong>{' '}
                di awal untuk mengunci slot bagasi. Sisa 50% dilunasi setelah Jastiper mengunggah
                struk belanja asli sebelum pengiriman kurir lokal.
              </p>
            </div>
            <div className="summary-box">
              <strong>3. Komplain &amp; Pengembalian Dana</strong>
              <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
                Jika barang rusak, salah varian, atau tidak sesuai struk, Penitip dapat membuka
                komplain di <strong>Pesanan Saya</strong> selama dana masih tertahan di Rekber.
              </p>
            </div>
          </div>
        )}

        {tab === 'jastiper' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="summary-box">
              <strong>1. Konfirmasi &amp; Upload Struk Massal</strong>
              <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
                Gunakan mode <strong>Per Pesanan</strong> untuk terima slot massal,{' '}
                <strong>Rekap Belanja</strong> untuk unggah 1 struk ke banyak pesanan sejenis, dan{' '}
                <strong>Per Penitip</strong> untuk gabung kirim resi lokal per alamat.
              </p>
            </div>
            <div className="summary-box">
              <strong>2. Update Kondisi Toko (Status Terkunci)</strong>
              <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
                Jika harga di toko naik atau stok kosong, ajukan <strong>Update Toko</strong> dari
                Detail Drawer. Pesanan berstatus <em>Terkunci Update Toko</em> menunggu persetujuan
                Penitip sebelum struk dapat diunggah.
              </p>
            </div>
          </div>
        )}

        {tab === 'customs' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="summary-box">
              <strong>Batas Pembebasan USD 500 (PMK 203/PMK.04/2017)</strong>
              <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
                Barang bawaan pribadi penumpang luar negeri (<strong>PO Handcarry</strong>) bebas
                Bea Masuk &amp; pajak impor hingga <strong>USD 500</strong> per penumpang. Kelebihan
                nilai dikenakan Bea Masuk 10%, PPN 11%, dan PPh Impor (10% NPWP / 20% non-NPWP).
              </p>
            </div>
            <div className="customs-box safe" style={{ marginTop: 0 }}>
              <div className="customs-box-title">
                <ShieldCheck size={16} />
                Ready Indo Bebas Bea Cukai &amp; Tanpa Penerbangan
              </div>
              <span>
                Barang bertanda Ready Indo sudah berada di Indonesia sehingga tidak terkena kurs
                valas maupun perhitungan batas USD 500.
              </span>
            </div>
          </div>
        )}

        <div className="modal-sticky-footer">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}
