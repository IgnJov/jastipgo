import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CostCalculator } from '../components/CostCalculator';

describe('CostCalculator', () => {
  it('calculates PO Handcarry JPY order under USD 500 with DP 50% and Bebas Bea Cukai badge', () => {
    render(<CostCalculator />);

    expect(screen.getByText(/Bebas Bea Cukai/i)).toBeInTheDocument();
    expect(screen.getByText(/DP 50%/i)).toBeInTheDocument();
  });

  it('shows Bea Cukai duty warning when PO Handcarry exceeds USD 500', () => {
    render(<CostCalculator />);

    const currencySelect = screen.getByLabelText(/Mata Uang/i);
    fireEvent.change(currencySelect, { target: { value: 'USD' } });

    const priceInput = screen.getByLabelText(/Harga Barang/i);
    fireEvent.change(priceInput, { target: { value: '750' } });

    expect(screen.getByText(/Melebihi Batas USD 500/i)).toBeInTheDocument();
    expect(screen.getByText(/Estimasi Bea Masuk/i)).toBeInTheDocument();
  });

  it('switches to Ready Indo mode showing direct IDR pricing and zero Bea Cukai', () => {
    render(<CostCalculator />);

    const readyBtn = screen.getByRole('button', { name: /Ready Indo/i });
    fireEvent.click(readyBtn);

    expect(screen.getByText(/Tanpa Penerbangan · Bebas Bea Cukai/i)).toBeInTheDocument();
  });
});
