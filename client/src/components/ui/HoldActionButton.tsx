import { useEffect, useRef, useState, type ReactNode } from 'react';

interface HoldActionButtonProps {
  onConfirm: () => void;
  disabled?: boolean;
  holdMs?: number;
  idleLabel: ReactNode;
  holdingLabel?: string;
}

export function HoldActionButton({
  onConfirm,
  disabled = false,
  holdMs = 950,
  idleLabel,
  holdingLabel = 'Tahan hingga penuh...',
}: HoldActionButtonProps) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => () => clearTimer(), []);

  const startHold = () => {
    if (disabled || holding) return;
    setHolding(true);
    startRef.current = Date.now();
    clearTimer();
    timerRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - startRef.current) / holdMs) * 100);
      setProgress(pct);
      if (pct >= 100) {
        clearTimer();
        setHolding(false);
        setProgress(0);
        onConfirm();
      }
    }, 30);
  };

  const cancelHold = () => {
    clearTimer();
    setHolding(false);
    setProgress(0);
  };

  return (
    <button
      type="button"
      className={`hold-btn${holding ? ' holding' : ''}`}
      disabled={disabled}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          cancelHold();
        }
      }}
      title="Tekan dan tahan untuk konfirmasi"
      aria-description="Tekan dan tahan tombol selama 1 detik untuk konfirmasi"
    >
      <span className="hold-fill" style={{ width: `${progress}%` }} />
      <span className="hold-label">{holding ? holdingLabel : idleLabel}</span>
    </button>
  );
}
