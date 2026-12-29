export interface StepperItem<K extends string> {
  readonly key: K;
  readonly label: string;
  /** Whether the user may jump to this step. */
  readonly enabled: boolean;
}

interface StepperProps<K extends string> {
  readonly label: string;
  readonly steps: ReadonlyArray<StepperItem<K>>;
  readonly current: K;
  readonly onSelect: (key: K) => void;
}

/** Numbered progress indicator; reachable steps are buttons. */
export function Stepper<K extends string>({ label, steps, current, onSelect }: StepperProps<K>) {
  return (
    <ol aria-label={label} className="flex gap-2">
      {steps.map((step, index) => {
        const isCurrent = step.key === current;
        return (
          <li key={step.key} className="flex-1">
            <button
              type="button"
              aria-current={isCurrent ? "step" : undefined}
              disabled={!step.enabled || isCurrent}
              onClick={() => onSelect(step.key)}
              className={
                "flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm " +
                "focus-visible:outline-2 focus-visible:outline-sky-600 disabled:cursor-default " +
                (isCurrent
                  ? "border-sky-700 bg-sky-50 font-semibold text-sky-900"
                  : step.enabled
                    ? "border-slate-300 bg-white hover:bg-slate-50"
                    : "border-slate-200 bg-slate-50 text-slate-400")
              }
            >
              <span
                className={
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs " +
                  (isCurrent ? "bg-sky-700 text-white" : "bg-slate-200 text-slate-700")
                }
              >
                {index + 1}
              </span>
              <span className="truncate">{step.label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
