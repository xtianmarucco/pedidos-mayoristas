import type { OrderSummaryResponse } from "@pedidos/shared";
import { Link } from "react-router";

import { formatDateTime } from "../../../shared/format/date";
import { formatMoney } from "../../../shared/format/money";
import { Button } from "../../../shared/ui/Button";

interface OrderListProps {
  readonly orders: ReadonlyArray<OrderSummaryResponse>;
  /** Generates and saves the receipt PDF of one order; hides the column without it. */
  readonly onDownloadReceipt?: (orderId: number) => void;
  /** Order whose receipt is being generated; every row download is disabled meanwhile. */
  readonly downloadingOrderId?: number | null;
}

/** Orders in the order received (the API answers newest first). */
export function OrderList({
  orders,
  onDownloadReceipt,
  downloadingOrderId = null,
}: OrderListProps) {
  if (orders.length === 0) {
    return <p className="py-6 text-center text-sm text-slate-500">Todavía no hay pedidos.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[44rem] text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
            <th scope="col" className="py-2 pr-2">
              N°
            </th>
            <th scope="col" className="py-2 pr-2">
              Fecha
            </th>
            <th scope="col" className="py-2 pr-2">
              Cliente
            </th>
            <th scope="col" className="py-2 pr-2">
              Método de pago
            </th>
            <th scope="col" className="py-2 pr-2">
              Vendedor
            </th>
            <th scope="col" className="py-2 text-right">
              Total
            </th>
            {onDownloadReceipt ? (
              <th scope="col" className="py-2 pl-2 text-right">
                <span className="sr-only">Recibo</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id} className="border-b border-slate-100 hover:bg-slate-50">
              <td className="py-2 pr-2 font-medium">
                <Link
                  to={`/orders/${order.id}`}
                  className="text-sky-700 underline-offset-2 hover:underline"
                >
                  {order.number}
                </Link>
              </td>
              <td className="py-2 pr-2 whitespace-nowrap">{formatDateTime(order.issuedAt)}</td>
              <td className="py-2 pr-2">{order.customerName}</td>
              <td className="py-2 pr-2">{order.paymentMethod.name}</td>
              {/* Orders taken before seller accounts existed have no seller. */}
              <td className="py-2 pr-2">{order.sellerName ?? "—"}</td>
              <td className="py-2 text-right tabular-nums">{formatMoney(order.totalCents)}</td>
              {onDownloadReceipt ? (
                <td className="py-1 pl-2 text-right">
                  <Button
                    variant="ghost"
                    className="px-2 py-1"
                    aria-label={`Descargar PDF del pedido ${order.number}`}
                    aria-busy={downloadingOrderId === order.id}
                    disabled={downloadingOrderId !== null}
                    onClick={() => onDownloadReceipt(order.id)}
                  >
                    {downloadingOrderId === order.id ? "Generando…" : "PDF"}
                  </Button>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
