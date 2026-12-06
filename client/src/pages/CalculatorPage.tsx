import { ShieldCheck, Info } from 'lucide-react';
import { CostCalculator } from '../components/CostCalculator';

export function CalculatorPage() {
  return (
    <div>
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Kalkulator Jastip &amp; Cek Bea Cukai</h1>
          <p className="page-subtitle">
            Hitung transparansi total biaya dalam Rupiah—termasuk kurs, fee Jastiper, opsi DP 50%,
            biaya Rekber, dan simulasi batas pembebasan Bea Cukai USD 500.
          </p>
        </div>
      </div>

      <div className="explore-layout">
        <CostCalculator />

        <aside className="sticky-aside">
          <div className="surface-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 className="panel-heading" style={{ marginBottom: 0 }}>
              <Info size={18} color="var(--brand-teal)" />
              Panduan Bea Cukai &amp; Rekber
            </h2>
            <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
              Sesuai ketentuan <strong>PMK 203/PMK.04/2017</strong>, barang bawaan pribadi penumpang
              dari luar negeri mendapatkan pembebasan Bea Masuk &amp; pajak impor hingga{' '}
              <strong className="mono">USD 500</strong> per penumpang.
            </p>
            <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
              Jika total nilai barang melebihi USD 500, kelebihannya dikenakan Bea Masuk (10%), PPN
              (11%), serta PPh Impor (10% dengan NPWP atau 20% tanpa NPWP).
            </p>
            <div className="customs-box safe" style={{ marginTop: 4 }}>
              <div className="customs-box-title">
                <ShieldCheck size={16} />
                Perbedaan Mode Ready Indo
              </div>
              <span>
                Pada mode <strong>Ready Indo</strong>, barang sudah berada di Indonesia sehingga
                bebas kurs valas, bebas Bea Cukai, dan langsung dikirim via kurir lokal (GoSend,
                Paxel, JNE, J&amp;T).
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
