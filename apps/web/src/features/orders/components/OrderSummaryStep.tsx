import type { PaymentMethodResponse, PriceMode } from "@pedidos/shared";

import { Alert } from "../../../shared/ui/Alert";
import { Button } from "../../../shared/ui/Button";
import { Card } from "../../../shared/ui/Card";
import { OrderLinesTable, type OrderLineView } from "./OrderLinesTable";

export const MAX_OBSERVATION_LENGTH = 500;

export interface OrderSummaryStepProps {
  readonly paymentMethods: ReadonlyArray<PaymentMethodResponse>;
  readonly paymentMethodId: number | null;
  /** Effective price mode of the draft (method default or manual exception). */
  readonly priceMode: PriceMode;
  readonly observation: string;
  readonly lines: ReadonlyArray<OrderLineView>;
  readonly totalCents: number;
  readonly submitting: boolean;
  readonly error: string | null;
  readonly onPaymentMethodChange: (paymentMethodId: number | null) => void;
  readonly onApplyCashPriceChange: (applyCash: boolean) => void;
  readonly onObservationChange: (observation: string) => void;
  readonly onConfirm: () => void;
}

/** Step 3: payment method, cash price exception, observation, priced lines and confirmation. */
export function OrderSummaryStep({
  paymentMethods,
  paymentMethodId,
  priceMode,
  observation,
  lines,
  totalCents,
  submitting,
  error,
  onPaymentMethodChange,
  onApplyCashPriceChange,
  onObservationChange,
  onConfirm,
}: OrderSummaryStepProps) {
  const noMethod = paymentMethodId === null;
  return (
    <div className="space-y-4">
      <Card className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="payment-method" className="mb-1 block text-sm font-medium">
            Método de pago
          </label>
          <select
            id="payment-method"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
            value={paymentMethodId ?? ""}
            onChange={(event) => {
              const value = event.currentTarget.value;
              onPaymentMethodChange(value === "" ? null : Number(value));
            }}
          >
            <option value="">Elegí un método de pago</option>
            {paymentMethods.map((method) => (
              <option key={method.id} value={method.id}>
                {method.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col justify-end">
          <label className="flex items-center gap-2 py-2 text-sm font-medium">
            <input
              type="checkbox"
              className="h-5 w-5 accent-sky-700"
              checked={priceMode === "CASH"}
              disabled={noMethod}
              onChange={(event) => onApplyCashPriceChange(event.currentTarget.checked)}
            />
            Aplicar precio contado
          </label>
          <p className="text-xs text-slate-500">
            Por defecto según el método de pago; marcalo o desmarcalo para hacer una excepción.
          </p>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="observation" className="mb-1 block text-sm font-medium">
            Observación
          </label>
          <textarea
            id="observation"
            rows={3}
            maxLength={MAX_OBSERVATION_LENGTH}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
            value={observation}
            onChange={(event) => onObservationChange(event.currentTarget.value)}
          />
          <p className="text-right text-xs text-slate-500">
            {observation.length}/{MAX_OBSERVATION_LENGTH}
          </p>
        </div>
      </Card>

      <Card>
        <OrderLinesTable caption="Productos del pedido" lines={lines} totalCents={totalCents} />
        <p className="mt-2 text-xs text-slate-500">
          Total estimado: el servidor recalcula los precios al confirmar.
        </p>
      </Card>

      {error ? <Alert>{error}</Alert> : null}

      <div className="flex justify-end">
        <Button onClick={onConfirm} disabled={noMethod || lines.length === 0 || submitting}>
          {submitting ? "Guardando…" : "Confirmar pedido"}
        </Button>
      </div>
    </div>
  );
}
