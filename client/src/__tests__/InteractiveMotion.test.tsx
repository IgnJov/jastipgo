import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InvoiceReceiptModal } from '../components/InvoiceReceiptModal';
import { HoldActionButton } from '../components/ui/HoldActionButton';

describe('InvoiceReceiptModal & HoldActionButton', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders thermal paper invoice receipt with line items and triggers tear/close', () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(
      <InvoiceReceiptModal
        invoice={{
          invoiceNumber: 'INV-2026-991',
          routeLabel: 'HND ✈ CGK',
          items: [{ title: 'Matcha KitKat', quantity: 2, subtotalIdr: 259200 }],
          feeIdr: 25920,
          shippingIdr: 22000,
          totalIdr: 307120,
          dpAmountIdr: 153560,
          stampLabel: 'REKBER AMAN · DP OK',
        }}
        onClose={onClose}
      />,
    );

    expect(screen.getByText('JASTIPGO · REKBER RECEIPT')).toBeTruthy();
    expect(screen.getByText(/2× Matcha KitKat/)).toBeTruthy();
    expect(screen.getAllByText('REKBER AMAN · DP OK').length).toBe(2);

    fireEvent.click(screen.getByRole('button', { name: /Sobek & Salin Struk/i }));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('requires holding HoldActionButton for full duration before firing onConfirm', () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    render(<HoldActionButton holdMs={600} onConfirm={onConfirm} idleLabel="Tahan untuk Cairkan" />);

    const btn = screen.getByRole('button', { name: /Tahan untuk Cairkan/i });
    fireEvent.pointerDown(btn);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    fireEvent.pointerUp(btn);
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.pointerDown(btn);
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
