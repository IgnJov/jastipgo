interface MultiChipSelectProps {
  options: string[];
  value: string;
  onChange: (nextCommaSeparated: string) => void;
  ariaLabel?: string;
}

export function MultiChipSelect({
  options,
  value,
  onChange,
  ariaLabel,
}: MultiChipSelectProps) {
  const selected = value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const selectedLower = new Set(selected.map((s) => s.toLowerCase()));

  const toggle = (option: string) => {
    const exists = selectedLower.has(option.toLowerCase());
    const next = exists
      ? selected.filter((s) => s.toLowerCase() !== option.toLowerCase())
      : [...selected, option];
    onChange(next.join(', '));
  };

  return (
    <div className="multi-chip-group" role="group" aria-label={ariaLabel}>
      {options.map((option) => {
        const isSelected = selectedLower.has(option.toLowerCase());
        return (
          <button
            key={option}
            type="button"
            aria-pressed={isSelected}
            className={`chip-toggle ${isSelected ? 'active' : ''}`}
            onClick={() => toggle(option)}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
