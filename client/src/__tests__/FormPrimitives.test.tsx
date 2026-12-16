import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  AffixInput,
  ChoiceCardGroup,
  FormField,
  PresetChips,
  StepperInput,
  StyledSelect,
} from '../components/ui/FormPrimitives';

describe('FormPrimitives', () => {
  it('renders AffixInput with prefix, suffix, and inline error', () => {
    render(
      <FormField label="No. WhatsApp" htmlFor="wa-input" required error="Wajib diisi">
        <AffixInput id="wa-input" prefix="+62" suffix="WA" placeholder="812345" invalid />
      </FormField>,
    );
    expect(screen.getByText('+62')).toBeTruthy();
    expect(screen.getByText('WA')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Wajib diisi');
    expect(screen.getByPlaceholderText('812345').getAttribute('aria-invalid')).toBe('true');
  });

  it('increments and decrements StepperInput within min/max bounds', () => {
    const onChange = vi.fn();
    render(<StepperInput value={2} min={1} max={5} unit="pcs" onChange={onChange} />);

    fireEvent.click(screen.getByLabelText('Kurangi Jumlah'));
    expect(onChange).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByLabelText('Tambah Jumlah'));
    expect(onChange).toHaveBeenCalledWith(3);
  });

  it('switches ChoiceCardGroup selection and PresetChips', () => {
    const onChoice = vi.fn();
    const onPreset = vi.fn();
    render(
      <>
        <ChoiceCardGroup
          ariaLabel="Peran"
          value="client"
          onChange={onChoice}
          options={[
            { value: 'client', title: 'Penitip' },
            { value: 'jastiper', title: 'Jastiper' },
          ]}
        />
        <PresetChips
          options={[
            { label: '0.5 kg', value: 0.5 },
            { label: '1 kg', value: 1 },
          ]}
          activeValue={0.5}
          onSelect={onPreset}
        />
        <StyledSelect aria-label="Kurir">
          <option value="jne">JNE</option>
          <option value="paxel">Paxel</option>
        </StyledSelect>
      </>,
    );

    fireEvent.click(screen.getByRole('radio', { name: /Jastiper/i }));
    expect(onChoice).toHaveBeenCalledWith('jastiper');

    fireEvent.click(screen.getByRole('button', { name: '1 kg' }));
    expect(onPreset).toHaveBeenCalledWith(1);
    expect(screen.getByLabelText('Kurir')).toBeTruthy();
  });
});
