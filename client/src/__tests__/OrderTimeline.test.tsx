import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { OrderTimeline } from '../components/OrderTimeline';

describe('OrderTimeline', () => {
  it('renders 6 stages including Dibawa Pulang (Handcarry) for PO Handcarry orders', () => {
    render(
      <OrderTimeline
        fulfillmentMode="po_handcarry"
        status="IN_TRANSIT"
        escrowStatus="DP_HELD"
        remainingAmountIdr={900000}
      />,
    );

    expect(screen.getByText(/Menunggu Konfirmasi/i)).toBeInTheDocument();
    expect(screen.getByText(/Bayar Rekber/i)).toBeInTheDocument();
    expect(screen.getByText(/Sedang Dibelanjakan/i)).toBeInTheDocument();
    expect(screen.getByText(/Dibawa Pulang \(Handcarry\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Dikirim Kurir Lokal/i)).toBeInTheDocument();
    expect(screen.getByText(/Selesai & Dana Cair/i)).toBeInTheDocument();
    expect(screen.getByText(/Perlu Pelunasan/i)).toBeInTheDocument();
  });

  it('renders 5 streamlined stages without international flight step for Ready Indo orders', () => {
    render(
      <OrderTimeline
        fulfillmentMode="ready_indo"
        status="PURCHASING"
        escrowStatus="HELD"
        remainingAmountIdr={0}
      />,
    );

    expect(screen.getByText(/Disiapkan \/ Packing/i)).toBeInTheDocument();
    expect(screen.getByText(/Dikirim Kurir Lokal/i)).toBeInTheDocument();
    expect(screen.queryByText(/Dibawa Pulang \(Handcarry\)/i)).not.toBeInTheDocument();
  });
});
