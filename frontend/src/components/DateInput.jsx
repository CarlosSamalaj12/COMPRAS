import { useRef } from 'react';
import { CalendarDays, X } from 'lucide-react';
import { formatDate } from '../utils/format.js';

export function DateInput({
  id,
  value = '',
  min,
  max,
  onChange,
  placeholder = 'Elegir fecha',
  clearable = true,
  disabled = false
}) {
  const inputRef = useRef(null);

  const handleOpenPicker = () => {
    if (disabled) return;
    const el = inputRef.current;
    if (!el) return;
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
      } catch {
        // En iOS/Safari el propio tap sobre el input nativo abre el selector.
      }
    }
  };

  const showClear = clearable && Boolean(value) && !disabled;

  return (
    <div
      className={`date-field-box ${value ? 'has-value' : ''} ${showClear ? 'has-clear' : ''} ${disabled ? 'is-disabled' : ''}`.trim()}
    >
      <div className="date-field-trigger" aria-hidden="true">
        <CalendarDays size={16} className="date-field-icon" />
        <span className="date-field-text">{value ? formatDate(value) : placeholder}</span>
      </div>

      <input
        ref={inputRef}
        id={id}
        type="date"
        className="date-field-native"
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        onClick={handleOpenPicker}
        onChange={(event) => onChange?.(event.target.value)}
        aria-label={value ? `Fecha: ${formatDate(value)}` : placeholder}
      />

      {showClear ? (
        <button
          type="button"
          className="date-field-clear"
          onClick={(event) => {
            event.stopPropagation();
            onChange?.('');
          }}
          aria-label="Limpiar fecha"
        >
          <X size={14} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
