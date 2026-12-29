import type { OrderSummaryResponse } from "@pedidos/shared";
import { Link } from "react-router";

import { formatDateTime } from "../../../shared/format/date";
import { formatMoney } from "../../../shared/format/money";

interface OrderListProps {
  readonly orders: ReadonlyArray<OrderSummaryResponse>;
}

/** Orders in the order received (the API answers newest first). */
export function OrderList({ orders }: OrderListProps) {
  if (orders.length === 0) {
    return <p className="py-6 text-center text-sm text-slate-500">Todavía no hay pedidos.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-sm">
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
            <th scope="col" className="py-2 text-right">
              Total
            </th>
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
              <td className="py-2 text-right tabular-nums">{formatMoney(order.totalCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
