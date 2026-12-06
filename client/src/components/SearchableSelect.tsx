import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export interface SearchableOption<T = unknown> {
  value: string;
  label: string;
  sublabel?: string;
  data?: T;
}

interface SearchableSelectProps<T = unknown> {
  id?: string;
  value: string;
  options: SearchableOption<T>[];
  placeholder?: string;
  required?: boolean;
  onChange: (value: string, option?: SearchableOption<T>) => void;
}

export function SearchableSelect<T = unknown>({
  id,
  value,
  options,
  placeholder = 'Ketik untuk mencari...',
  required,
  onChange,
}: SearchableSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? options.filter(
        (opt) =>
          opt.label.toLowerCase().includes(q) ||
          opt.value.toLowerCase().includes(q) ||
          (opt.sublabel && opt.sublabel.toLowerCase().includes(q)),
      )
    : options;

  const visibleOptions = filtered.slice(0, 12);
  const clampedIndex = Math.min(activeIndex, Math.max(0, visibleOptions.length - 1));
  const activeOptionId =
    open && visibleOptions.length > 0 ? `${listId}-opt-${clampedIndex}` : undefined;

  const selectOption = (opt: SearchableOption<T>) => {
    setQuery(opt.value);
    onChange(opt.value, opt);
    setOpen(false);
  };

  return (
    <div
      className="searchable-select"
      ref={wrapperRef}
      onBlur={(e) => {
        if (!wrapperRef.current?.contains(e.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <div className="searchable-select-input-wrap">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={activeOptionId}
          aria-autocomplete="list"
          required={required}
          value={query}
          placeholder={placeholder}
          onFocus={() => {
            setActiveIndex(0);
            setOpen(true);
          }}
          onChange={(e) => {
            const nextVal = e.target.value;
            setQuery(nextVal);
            setActiveIndex(0);
            setOpen(true);
            onChange(nextVal);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!open) {
                setOpen(true);
                setActiveIndex(0);
              } else if (visibleOptions.length > 0) {
                setActiveIndex((prev) => (prev + 1) % visibleOptions.length);
              }
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (open && visibleOptions.length > 0) {
                setActiveIndex((prev) => (prev - 1 + visibleOptions.length) % visibleOptions.length);
              }
            } else if (e.key === 'Enter' && open && visibleOptions.length > 0) {
              e.preventDefault();
              selectOption(visibleOptions[clampedIndex]);
            }
          }}
        />
        <button
          type="button"
          className="searchable-select-caret"
          aria-label="Tampilkan pilihan"
          tabIndex={-1}
          onClick={() => setOpen((prev) => !prev)}
        >
          <ChevronDown size={15} aria-hidden="true" />
        </button>
      </div>

      {open && visibleOptions.length > 0 && (
        <ul id={listId} className="searchable-select-menu" role="listbox">
          {visibleOptions.map((opt, idx) => (
            <li
              key={`${opt.value}-${opt.label}`}
              id={`${listId}-opt-${idx}`}
              role="option"
              aria-selected={opt.value === value}
              className={`searchable-select-option ${opt.value === value ? 'is-selected' : ''} ${idx === clampedIndex ? 'is-active' : ''}`}
              onMouseEnter={() => setActiveIndex(idx)}
              onMouseDown={(e) => {
                e.preventDefault();
                selectOption(opt);
              }}
            >
              <span className="searchable-option-label">{opt.label}</span>
              {opt.sublabel && <span className="searchable-option-sub">{opt.sublabel}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
