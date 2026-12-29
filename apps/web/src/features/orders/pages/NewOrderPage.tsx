import type { CustomerResponse } from "@pedidos/shared";
import { useReducer, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";

import { ApiError, describeApiError } from "../../../shared/api/client";
import { useApiQuery, type QueryState } from "../../../shared/api/use-api-query";
import { Alert } from "../../../shared/ui/Alert";
import { Button } from "../../../shared/ui/Button";
import { Card } from "../../../shared/ui/Card";
import { Loading } from "../../../shared/ui/Loading";
import { Stepper, type StepperItem } from "../../../shared/ui/Stepper";
import { CustomerPicker } from "../../customers/CustomerPicker";
import { fetchPaymentMethods } from "../../payment-methods/api";
import { fetchProductCatalog } from "../../products/api";
import { ProductPicker } from "../../products/components/ProductPicker";
import { createOrder } from "../api";
import { DraftFooter } from "../components/DraftFooter";
import { OrderSummaryStep } from "../components/OrderSummaryStep";
import {
  canReachStep,
  draftPreview,
  effectivePriceMode,
  initialOrderDraft,
  orderDraftReducer,
  ORDER_STEPS,
  selectedPaymentMethod,
  toCreateOrderRequest,
  type OrderStep,
} from "../model/order-draft";
import {
  describeSubmitError,
  submissionAttemptFor,
  type SubmissionAttempt,
} from "../model/submission-attempt";

const STEP_LABELS: Record<OrderStep, string> = {
  customer: "Cliente",
  products: "Productos",
  summary: "Resumen",
};

/**
 * Container of the order builder: owns the draft, loads the catalog and payment methods, and
 * posts the order. Steps are presentational components fed from the draft.
 */
export function NewOrderPage() {
  const navigate = useNavigate();
  const [draft, dispatch] = useReducer(orderDraftReducer, initialOrderDraft);
  const [customerQuery, setCustomerQuery] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // Last confirmation sent; a retry of the same body reuses its idempotency key.
  const attempt = useRef<SubmissionAttempt | null>(null);
  const catalog = useApiQuery("products", fetchProductCatalog);
  const paymentMethods = useApiQuery("payment-methods", fetchPaymentMethods);

  const products = catalog.status === "success" ? catalog.data.products : [];
  const methods = paymentMethods.status === "success" ? paymentMethods.data : [];
  const priceMode = effectivePriceMode(draft, methods);
  const preview = draftPreview(draft, products, priceMode);

  const steps: StepperItem<OrderStep>[] = ORDER_STEPS.map((step) => ({
    key: step,
    label: STEP_LABELS[step],
    enabled: canReachStep(draft, step),
  }));

  function selectCustomer(customer: CustomerResponse) {
    dispatch({ type: "selectCustomer", customer });
  }

  async function confirm() {
    const request = toCreateOrderRequest(draft, products);
    if (request === null || submitting) return;
    const current = submissionAttemptFor(attempt.current, request);
    attempt.current = current;
    setSubmitting(true);
    setSubmitError(null);
    try {
      // 201 (created) and 200 (a retry the API had already saved) both carry the order.
      const order = await createOrder(current.request, current.idempotencyKey);
      await navigate(`/orders/${order.id}`);
    } catch (error) {
      if (error instanceof ApiError && error.code === "IDEMPOTENCY_KEY_REUSED") {
        attempt.current = null;
      }
      setSubmitError(describeSubmitError(error));
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Nuevo pedido</h1>
      <Stepper
        label="Pasos del pedido"
        steps={steps}
        current={draft.step}
        onSelect={(step) => dispatch({ type: "goToStep", step })}
      />

      {draft.customer && draft.step !== "customer" ? (
        <Card className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase">Cliente</p>
            <p className="font-medium">{draft.customer.name}</p>
            <p className="text-sm text-slate-500">
              {[draft.customer.address, draft.customer.locality?.name].filter(Boolean).join(" · ")}
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => dispatch({ type: "goToStep", step: "customer" })}
          >
            Cambiar cliente
          </Button>
        </Card>
      ) : null}

      {draft.step === "customer" ? (
        <Card>
          <CustomerPicker
            query={customerQuery}
            selectedId={draft.customer?.id ?? null}
            onQueryChange={setCustomerQuery}
            onSelect={selectCustomer}
          />
        </Card>
      ) : null}

      {draft.step === "products" ? (
        <QueryGate query={catalog} loadingLabel="Cargando productos…">
          <ProductPicker
            products={products}
            quantities={draft.quantities}
            filter={productFilter}
            onFilterChange={setProductFilter}
            onQuantityChange={(productId, quantity) =>
              dispatch({ type: "setQuantity", productId, quantity })
            }
          />
          <DraftFooter
            itemCount={preview.itemCount}
            totalCents={preview.totalCents}
            onContinue={() => dispatch({ type: "goToStep", step: "summary" })}
          />
        </QueryGate>
      ) : null}

      {draft.step === "summary" ? (
        <QueryGate query={paymentMethods} loadingLabel="Cargando métodos de pago…">
          <OrderSummaryStep
            paymentMethods={methods}
            paymentMethodId={draft.paymentMethodId}
            priceMode={priceMode}
            observation={draft.observation}
            lines={preview.lines.map((line) => ({
              key: line.product.id,
              code: line.product.code,
              name: line.product.name,
              quantity: line.quantity,
              unitPriceCents: line.unitPriceCents,
              lineTotalCents: line.lineTotalCents,
            }))}
            totalCents={preview.totalCents}
            submitting={submitting}
            error={submitError}
            onPaymentMethodChange={(paymentMethodId) =>
              dispatch({ type: "selectPaymentMethod", paymentMethodId })
            }
            onApplyCashPriceChange={(applyCash) => {
              const method = selectedPaymentMethod(draft, methods);
              if (method) {
                dispatch({
                  type: "setApplyCashPrice",
                  applyCash,
                  defaultPriceMode: method.defaultPriceMode,
                });
              }
            }}
            onObservationChange={(observation) => dispatch({ type: "setObservation", observation })}
            onConfirm={() => void confirm()}
          />
        </QueryGate>
      ) : null}
    </div>
  );
}

interface QueryGateProps {
  readonly query: QueryState<unknown> & { readonly reload: () => void };
  readonly loadingLabel: string;
  readonly children: ReactNode;
}

/** Renders `children` once `query` succeeded; loading and retryable error states otherwise. */
function QueryGate({ query, loadingLabel, children }: QueryGateProps) {
  if (query.status === "loading") return <Loading label={loadingLabel} />;
  if (query.status === "error") {
    return (
      <Alert
        action={
          <Button variant="secondary" onClick={query.reload}>
            Reintentar
          </Button>
        }
      >
        {describeApiError(query.error)}
      </Alert>
    );
  }
  return <>{children}</>;
}
