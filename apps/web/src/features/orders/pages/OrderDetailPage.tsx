import { idParamSchema } from "@pedidos/shared";
import { useParams } from "react-router";

import { describeApiError } from "../../../shared/api/client";
import { useApiQuery } from "../../../shared/api/use-api-query";
import { Alert } from "../../../shared/ui/Alert";
import { LinkButton } from "../../../shared/ui/Button";
import { Loading } from "../../../shared/ui/Loading";
import { getOrder } from "../api";
import { OrderDetail } from "../components/OrderDetail";

/** Container: loads one order (`GET /orders/:id`). */
export function OrderDetailPage() {
  const parsedId = idParamSchema.safeParse(useParams().id);
  const id = parsedId.success ? parsedId.data : null;
  const query = useApiQuery(`order:${id}`, (signal) =>
    id === null ? Promise.reject(new Error("Invalid order id")) : getOrder(id, signal),
  );

  return (
    <div className="space-y-4">
      <LinkButton to="/orders" variant="ghost" className="-ml-4">
        ← Pedidos
      </LinkButton>
      {id === null ? <Alert>El número de pedido no es válido.</Alert> : null}
      {id !== null && query.status === "loading" ? <Loading label="Cargando pedido…" /> : null}
      {id !== null && query.status === "error" ? (
        <Alert>{describeApiError(query.error)}</Alert>
      ) : null}
      {query.status === "success" ? <OrderDetail order={query.data} /> : null}
    </div>
  );
}
