import { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, QrCode, ShieldCheck, X } from 'lucide-react';
import { api } from '../api/client';
import type { Order, PaymentPlan } from '../types';
import { formatIDR } from '../utils/format';

interface EscrowCheckoutModalProps {
  order: Order;
  checkoutKind: 'initial' | 'settle';
  onClose: () => void;
  onPaid: (updatedOrder: Order) => void;
}

const PAYMENT_METHODS = [
  { id: 'QRIS', label: 'QRIS (Semua E-Wallet & Mobile Banking)', detail: 'Scan QR instan · Bebas biaya admin' },
  { id: 'VA_BCA', label: 'Virtual Account BCA', detail: '8008 2026 0042 8819' },
  { id: 'VA_MANDIRI', label: 'Virtual Account Mandiri', detail: '8902 2026 0042 7731' },
  { id: 'VA_BNI', label: 'Virtual Account BNI', detail: '8810 2026 0042 5502' },
];

export function EscrowCheckoutModal({
  order,
  checkoutKind,
  onClose,
  onPaid,
}: EscrowCheckoutModalProps) {
  const canUseDp50 = checkoutKind === 'initial' && order.fulfillmentMode === 'po_handcarry';
  const [paymentPlan, setPaymentPlan] = useState<PaymentPlan>('full');
  const [paymentMethod, setPaymentMethod] = useState('QRIS');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const amountDue =
    checkoutKind === 'settle'
      ? order.remainingAmountIdr
      : paymentPlan === 'dp_50'
        ? order.dp50AmountIdr
        : order.totalIdr;

  const selectedMethod = PAYMENT_METHODS.find((m) => m.id === paymentMethod) || PAYMENT_METHODS[0];

  const handleConfirmPayment = async () => {
    setError('');
    setLoading(true);
    try {
      if (checkoutKind === 'settle') {
        const res = await api.settleOrder(order.id, { paymentMethod });
        onPaid(res.order);
      } else {
        const res = await api.payOrder(order.id, {
          paymentMethod,
          paymentPlan: canUseDp50 ? paymentPlan : 'full',
        });
        onPaid(res.order);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="escrow-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet" style={{ maxWidth: 540 }}>
        <div className="modal-header">
          <div>
            <h2 id="escrow-modal-title" style={{ fontSize: '1.35rem' }}>
              {checkoutKind === 'settle' ? 'Pelunasan Sisa 50% Rekber' : 'Pembayaran Rekber JastipGo'}
            </h2>
            <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', marginTop: 4 }}>
              {order.orderCode} · {order.itemTitle}
            </p>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>

        <div className="customs-box safe" style={{ marginTop: 0 }}>
          <div className="customs-box-title">
            <ShieldCheck size={17} />
            Dana Ditahan Aman di Rekber JastipGo
          </div>
          <span>
            Dana tidak langsung ditransfer ke Jastiper. Uang baru dicairkan setelah barang tiba dan
            Anda klik Konfirmasi Barang Diterima.
          </span>
        </div>

        {/* Client-selectable Bayar Lunas 100% vs DP 50% for PO Handcarry */}
        {canUseDp50 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <strong style={{ fontSize: '0.88rem' }}>Pilih Skema Pembayaran PO Handcarry</strong>
            <div className="plan-option-grid">
              <button
                type="button"
                className={`plan-choice ${paymentPlan === 'full' ? 'active' : ''}`}
                onClick={() => setPaymentPlan('full')}
              >
                <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>Bayar Lunas 100%</span>
                <span className="mono" style={{ fontWeight: 700, color: 'var(--brand-teal)' }}>
                  {formatIDR(order.totalIdr)}
                </span>
                <span style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                  1× bayar praktis, langsung kirim saat tiba di Indonesia.
                </span>
              </button>

              <button
                type="button"
                className={`plan-choice ${paymentPlan === 'dp_50' ? 'active' : ''}`}
                onClick={() => setPaymentPlan('dp_50')}
              >
                <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>DP 50% + Pelunasan</span>
                <span className="mono" style={{ fontWeight: 700, color: 'var(--brand-teal)' }}>
                  {formatIDR(order.dp50AmountIdr)}
                </span>
                <span style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                  Kunci slot sekarang, lunasi sisa 50% sebelum kurir lokal.
                </span>
              </button>
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="checkout-method">Metode Pembayaran (Simulasi Instan)</label>
          <select
            id="checkout-method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
          >
            {PAYMENT_METHODS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="qris-box">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', fontWeight: 600 }}>
              Nominal Dibayar Sekarang
            </span>
            <span className="mono" style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
              {formatIDR(amountDue)}
            </span>
            <span className="mono" style={{ fontSize: '0.82rem', color: 'var(--brand-teal)' }}>
              {selectedMethod.detail}
            </span>
          </div>

          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 10,
              background: '#ffffff',
              border: '1px solid var(--border-strong)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--ink-primary)',
            }}
            aria-hidden="true"
          >
            {paymentMethod === 'QRIS' ? <QrCode size={44} /> : <CreditCard size={36} />}
          </div>
        </div>

        {error && <div className="alert-error">{error}</div>}

        <button
          type="button"
          className="btn btn-primary"
          disabled={loading}
          onClick={handleConfirmPayment}
        >
          <CheckCircle2 size={18} />
          {loading
            ? 'Memverifikasi Pembayaran...'
            : checkoutKind === 'settle'
              ? `Lunasi Sisa ${formatIDR(amountDue)}`
              : `Konfirmasi Bayar ${formatIDR(amountDue)}`}
        </button>
      </div>
    </div>
  );
}
