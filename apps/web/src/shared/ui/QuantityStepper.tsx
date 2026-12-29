interface QuantityStepperProps {
  /** Used in the accessible labels, e.g. "Cantidad de PALITO BOMBON". */
  readonly itemName: string;
  readonly value: number;
  readonly max: number;
  readonly disabled?: boolean;
  readonly onChange: (value: number) => void;
}

const STEP_BUTTON =
  "h-9 w-9 rounded-lg border border-slate-300 bg-white text-lg font-semibold leading-none " +
  "hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-sky-600 " +
  "disabled:cursor-not-allowed disabled:opacity-40";

/** Integer quantity input (0..max) with − / + buttons. */
export function QuantityStepper({
  itemName,
  value,
  max,
  disabled = false,
  onChange,
}: QuantityStepperProps) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        className={STEP_BUTTON}
        aria-label={`Restar una unidad de ${itemName}`}
        disabled={disabled || value <= 0}
        onClick={() => onChange(value - 1)}
      >
        −
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={max}
        step={1}
        aria-label={`Cantidad de ${itemName}`}
        className="h-9 w-16 rounded-lg border border-slate-300 text-center tabular-nums disabled:bg-slate-100"
        value={value}
        disabled={disabled}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber || 0)}
      />
      <button
        type="button"
        className={STEP_BUTTON}
        aria-label={`Sumar una unidad de ${itemName}`}
        disabled={disabled || value >= max}
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </div>
  );
}
