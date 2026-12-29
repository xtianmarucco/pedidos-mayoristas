import { describeApiError } from "../../../shared/api/client";
import { useApiQuery } from "../../../shared/api/use-api-query";
import { Alert } from "../../../shared/ui/Alert";
import { Button, LinkButton } from "../../../shared/ui/Button";
import { Card } from "../../../shared/ui/Card";
import { Loading } from "../../../shared/ui/Loading";
import { listOrders } from "../api";
import { OrderList } from "../components/OrderList";
import { useReceiptDownload } from "../receipt/use-receipt-download";

/** Container: loads the order list (`GET /orders`, newest first) and downloads receipts. */
export function OrdersPage() {
  const query = useApiQuery("orders", listOrders);
  const receipt = useReceiptDownload();
  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Pedidos</h1>
        <LinkButton to="/orders/new">Nuevo pedido</LinkButton>
      </header>
      {receipt.error ? <Alert>{receipt.error}</Alert> : null}
      <Card>
        {query.status === "loading" ? <Loading label="Cargando pedidos…" /> : null}
        {query.status === "error" ? (
          <Alert
            action={
              <Button variant="secondary" onClick={query.reload}>
                Reintentar
              </Button>
            }
          >
            {describeApiError(query.error)}
          </Alert>
        ) : null}
        {query.status === "success" ? (
          <OrderList
            orders={query.data}
            onDownloadReceipt={(orderId) => void receipt.download(orderId)}
            downloadingOrderId={receipt.pendingOrderId}
          />
        ) : null}
      </Card>
    </div>
  );
}
