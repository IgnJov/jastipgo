import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { AlertCircle, ChevronDown } from 'lucide-react';

interface FormSectionProps {
  title: string;
  badge?: ReactNode;
  children: ReactNode;
}

export function FormSection({ title, badge, children }: FormSectionProps) {
  return (
    <section className="f-section">
      <div className="f-section-head">
        <span>{title}</span>
        {badge && <span>{badge}</span>}
      </div>
      {children}
    </section>
  );
}

interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: ReactNode;
}

export function FormField({
  label,
  htmlFor,
  required,
  hint,
  error,
  className = '',
  children,
}: FormFieldProps) {
  return (
    <div className={`f-field ${className}`.trim()}>
      <div className="f-label-row">
        {htmlFor ? (
          <label className="f-label" htmlFor={htmlFor}>
            {label}
            {required && <span className="f-req" aria-hidden="true">*</span>}
          </label>
        ) : (
          <span className="f-label">
            {label}
            {required && <span className="f-req" aria-hidden="true">*</span>}
          </span>
        )}
        {hint && <span className="f-hint">{hint}</span>}
      </div>
      {children}
      {error && (
        <div className="f-error-msg" role="alert">
          <AlertCircle size={13} />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

interface AffixInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  prefix?: ReactNode;
  suffix?: ReactNode;
  invalid?: boolean;
}

export function AffixInput({
  prefix,
  suffix,
  invalid,
  className = '',
  ...inputProps
}: AffixInputProps) {
  return (
    <div className={`f-input-wrap${invalid ? ' invalid' : ''}`}>
      {prefix && <span className="f-affix">{prefix}</span>}
      <input className={`f-input ${className}`.trim()} aria-invalid={invalid || undefined} {...inputProps} />
      {suffix && <span className="f-affix suffix">{suffix}</span>}
    </div>
  );
}

interface StyledTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export function StyledTextarea({ invalid, className = '', ...props }: StyledTextareaProps) {
  return (
    <div className={`f-input-wrap${invalid ? ' invalid' : ''}`}>
      <textarea className={`f-textarea ${className}`.trim()} aria-invalid={invalid || undefined} {...props} />
    </div>
  );
}

interface StyledSelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
  children: ReactNode;
}

export function StyledSelect({ invalid, className = '', children, ...props }: StyledSelectProps) {
  return (
    <div className={`f-select-wrap${invalid ? ' invalid' : ''}`}>
      <select className={`f-select ${className}`.trim()} aria-invalid={invalid || undefined} {...props}>
        {children}
      </select>
      <ChevronDown size={16} className="f-select-chevron" />
    </div>
  );
}

interface StepperInputProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  ariaLabel?: string;
  onChange: (next: number) => void;
}

export function StepperInput({
  value,
  min = 1,
  max = 999,
  step = 1,
  unit,
  ariaLabel = 'Jumlah',
  onChange,
}: StepperInputProps) {
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n * 100) / 100));

  return (
    <div className="f-stepper" role="group" aria-label={ariaLabel}>
      <button
        type="button"
        aria-label={`Kurangi ${ariaLabel}`}
        disabled={value <= min}
        onClick={() => onChange(clamp(value - step))}
      >
        −
      </button>
      <span className="f-stepper-val mono">
        {value}
        {unit ? ` ${unit}` : ''}
      </span>
      <button
        type="button"
        aria-label={`Tambah ${ariaLabel}`}
        disabled={value >= max}
        onClick={() => onChange(clamp(value + step))}
      >
        +
      </button>
    </div>
  );
}

export interface ChoiceOption<T extends string> {
  value: T;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
}

interface ChoiceCardGroupProps<T extends string> {
  options: ChoiceOption<T>[];
  value: T;
  onChange: (next: T) => void;
  columns?: 2 | 3;
  ariaLabel?: string;
}

export function ChoiceCardGroup<T extends string>({
  options,
  value,
  onChange,
  columns = 2,
  ariaLabel,
}: ChoiceCardGroupProps<T>) {
  return (
    <div
      className={`choice-grid${columns === 3 ? ' cols-3' : ''}`}
      role="radiogroup"
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            className={`choice-card${selected ? ' selected' : ''}`}
            onClick={() => onChange(opt.value)}
          >
            <div className="choice-title">
              {opt.icon}
              <span>{opt.title}</span>
            </div>
            {opt.subtitle && <div className="choice-sub">{opt.subtitle}</div>}
          </button>
        );
      })}
    </div>
  );
}

export interface PresetOption<T extends string | number> {
  label: string;
  value: T;
}

interface PresetChipsProps<T extends string | number> {
  options: PresetOption<T>[];
  activeValue?: T;
  onSelect: (val: T) => void;
}

export function PresetChips<T extends string | number>({
  options,
  activeValue,
  onSelect,
}: PresetChipsProps<T>) {
  return (
    <div className="preset-row">
      {options.map((opt) => (
        <button
          key={String(opt.value)}
          type="button"
          className={`preset-chip${activeValue === opt.value ? ' active' : ''}`}
          onClick={() => onSelect(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
