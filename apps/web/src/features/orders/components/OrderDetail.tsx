import type { OrderResponse } from "@pedidos/shared";

import { formatDateTime } from "../../../shared/format/date";
import { Alert } from "../../../shared/ui/Alert";
import { Badge } from "../../../shared/ui/Badge";
import { Button } from "../../../shared/ui/Button";
import { Card } from "../../../shared/ui/Card";
import { PRICE_MODE_LABELS } from "../labels";
import { OrderLinesTable } from "./OrderLinesTable";

interface OrderDetailProps {
  readonly order: OrderResponse;
  /** Generates and saves the receipt PDF; the button is disabled without it. */
  readonly onDownloadReceipt?: () => void;
  readonly downloadingReceipt?: boolean;
  readonly receiptError?: string | null;
}

export function OrderDetail({
  order,
  onDownloadReceipt,
  downloadingReceipt = false,
  receiptError = null,
}: OrderDetailProps) {
  const locality = [order.localityName, order.postalCode].filter(Boolean).join(" ");
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Pedido N° {order.number}</h1>
          <p className="text-sm text-slate-500">{formatDateTime(order.issuedAt)}</p>
          {order.sellerName ? (
            <p className="text-sm text-slate-500">Vendedor: {order.sellerName}</p>
          ) : null}
        </div>
        <Button
          variant="secondary"
          onClick={onDownloadReceipt}
          disabled={!onDownloadReceipt || downloadingReceipt}
          aria-busy={downloadingReceipt}
        >
          {downloadingReceipt ? "Generando PDF…" : "Descargar PDF"}
        </Button>
      </header>

      {receiptError ? <Alert>{receiptError}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-500">Cliente</h2>
          <p className="font-medium">{order.customerName}</p>
          {order.customerAddress ? <p className="text-sm">{order.customerAddress}</p> : null}
          {locality ? <p className="text-sm">{locality}</p> : null}
        </Card>
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-500">Pago</h2>
          <p className="font-medium">{order.paymentMethod.name}</p>
          <p className="mt-1">
            <Badge tone={order.priceMode === "CASH" ? "success" : "neutral"}>
              {PRICE_MODE_LABELS[order.priceMode]}
            </Badge>
          </p>
        </Card>
      </div>

      {order.observation ? (
        <Card>
          <h2 className="mb-1 text-sm font-semibold text-slate-500">Observación</h2>
          <p className="text-sm whitespace-pre-line">{order.observation}</p>
        </Card>
      ) : null}

      <Card>
        <OrderLinesTable
          caption={`Productos del pedido ${order.number}`}
          totalCents={order.totalCents}
          lines={order.items.map((item) => ({
            key: item.id,
            code: item.productCode,
            name: item.productName,
            quantity: item.quantity,
            unitPriceCents: item.unitPriceCents,
            lineTotalCents: item.lineTotalCents,
          }))}
        />
      </Card>
    </div>
  );
}
