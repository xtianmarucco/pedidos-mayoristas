import { formatMoney } from "../../../shared/format/money";
import { Button } from "../../../shared/ui/Button";

interface DraftFooterProps {
  readonly itemCount: number;
  readonly totalCents: number;
  readonly onContinue: () => void;
}

/** Sticky footer of the products step: units selected and running total preview. */
export function DraftFooter({ itemCount, totalCents, onContinue }: DraftFooterProps) {
  return (
    <div
      data-testid="draft-footer"
      className="sticky bottom-0 -mx-4 flex items-center justify-between gap-3 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur"
    >
      <p className="text-sm" aria-live="polite">
        <span className="block text-slate-500">
          {itemCount === 1 ? "1 unidad" : `${itemCount} unidades`}
        </span>
        <span className="text-lg font-bold tabular-nums">{formatMoney(totalCents)}</span>
      </p>
      <Button onClick={onContinue} disabled={itemCount === 0} aria-label="Continuar al resumen">
        Continuar
      </Button>
    </div>
  );
}
