import { useEffect, useState } from 'react';
import { Copy, Printer, Scissors, X } from 'lucide-react';
import { formatIDR } from '../utils/format';

export interface InvoiceReceiptItem {
  title: string;
  quantity: number;
  subtotalIdr: number;
}

export interface InvoiceReceiptData {
  invoiceNumber: string;
  routeLabel: string;
  issuedAt?: string;
  items: InvoiceReceiptItem[];
  feeIdr: number;
  shippingIdr: number;
  totalIdr: number;
  dpAmountIdr?: number;
  stampLabel?: string;
}

interface InvoiceReceiptModalProps {
  invoice: InvoiceReceiptData;
  onClose: () => void;
}

export function InvoiceReceiptModal({ invoice, onClose }: InvoiceReceiptModalProps) {
  const [phase, setPhase] = useState<'printing' | 'printed' | 'torn'>('printing');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPhase((prev) => (prev === 'printing' ? 'printed' : prev));
    }, 1380);
    return () => window.clearTimeout(timer);
  }, []);

  const handleCopyAndTear = () => {
    const lines = [
      `JASTIPGO · REKBER RECEIPT`,
      `${invoice.invoiceNumber} · ${invoice.routeLabel}`,
      '--------------------------------',
      ...invoice.items.map((it) => `${it.quantity}x ${it.title} — ${formatIDR(it.subtotalIdr)}`),
      `Fee Jastiper — ${formatIDR(invoice.feeIdr)}`,
      `Ongkir Lokal — ${formatIDR(invoice.shippingIdr)}`,
      '--------------------------------',
      `TOTAL REKBER: ${formatIDR(invoice.totalIdr)}`,
      ...(invoice.dpAmountIdr ? [`DP 50% Awal: ${formatIDR(invoice.dpAmountIdr)}`] : []),
    ].join('\n');

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(lines).catch(() => undefined);
    }
    setCopied(true);
    setPhase('torn');
    window.setTimeout(() => {
      onClose();
    }, 460);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-printer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet" style={{ maxWidth: 440 }}>
        <div className="modal-header">
          <div>
            <h2 id="invoice-printer-title" style={{ fontSize: '1.18rem' }}>
              Struk Invoice Rekber
            </h2>
            <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
              Bukti titipan resmi dilindungi Rekber JastipGo.
            </p>
          </div>
          <button type="button" className="modal-close-btn" aria-label="Tutup" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="printer-device">
          <div className="printer-head-row">
            <span className="printer-led">
              <span className={`printer-led-dot${phase === 'printing' ? ' printing' : ''}`} />
              <span>
                {phase === 'printing'
                  ? 'MENCETAK INVOICE...'
                  : phase === 'torn'
                    ? 'STRUK DISIMPAN ✓'
                    : 'SIAP DISOBEK · JASTIPGO POS'}
              </span>
            </span>
            <span className="mono" style={{ fontSize: '0.72rem', opacity: 0.8 }}>
              {invoice.invoiceNumber}
            </span>
          </div>
          <div className="printer-slot" />
        </div>

        <div className="receipt-viewport">
          <div className={`receipt-paper ${phase === 'torn' ? 'torn' : 'printing'}`}>
            <div className="receipt-head">
              <div className="receipt-brand">JASTIPGO · REKBER RECEIPT</div>
              <div className="receipt-meta mono">
                {invoice.invoiceNumber} · {invoice.routeLabel}
              </div>
              {invoice.issuedAt && <div className="receipt-meta mono">{invoice.issuedAt}</div>}
            </div>

            <div className="receipt-rows">
              {invoice.items.map((item, idx) => (
                <div key={`${item.title}-${idx}`} className="receipt-row">
                  <span>
                    {item.quantity}× {item.title}
                  </span>
                  <span className="receipt-dots" />
                  <span className="mono">{formatIDR(item.subtotalIdr)}</span>
                </div>
              ))}
              <div className="receipt-row">
                <span>Fee Jastiper</span>
                <span className="receipt-dots" />
                <span className="mono">{formatIDR(invoice.feeIdr)}</span>
              </div>
              <div className="receipt-row">
                <span>Ongkir Lokal</span>
                <span className="receipt-dots" />
                <span className="mono">{formatIDR(invoice.shippingIdr)}</span>
              </div>
            </div>

            <div className="receipt-total-row">
              <span>TOTAL REKBER</span>
              <span className="mono" style={{ color: 'var(--brand-teal)' }}>
                {formatIDR(invoice.totalIdr)}
              </span>
            </div>

            {invoice.dpAmountIdr !== undefined && invoice.dpAmountIdr > 0 && (
              <div style={{ fontSize: '0.74rem', color: 'var(--status-emerald)', fontWeight: 700, marginTop: 4 }}>
                DP 50% Awal: {formatIDR(invoice.dpAmountIdr)}
              </div>
            )}

            <div className={`passport-stamp${phase !== 'printing' ? ' stamped' : ''}`}>
              {invoice.stampLabel || 'REKBER AMAN'}
            </div>

            <div className="receipt-barcode" aria-hidden="true" />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => window.print()}
            style={{ flex: '0 0 auto' }}
          >
            <Printer size={15} />
            Print
          </button>
          <button type="button" className="btn btn-primary" onClick={handleCopyAndTear} style={{ flex: 1 }}>
            {copied ? <Copy size={15} /> : <Scissors size={15} />}
            {copied ? 'Tersalin & Tersimpan' : 'Sobek & Salin Struk'}
          </button>
        </div>
      </div>
    </div>
  );
}
