import type { CustomerDetailResponse } from "@pedidos/shared";

import { Badge } from "../../../shared/ui/Badge";
import { Button, LinkButton } from "../../../shared/ui/Button";

interface CustomerTableProps {
  readonly customers: ReadonlyArray<CustomerDetailResponse>;
  /** Archive and restore actions; omitted for sellers, who never see them. */
  readonly onSetArchived?:
    ((customer: CustomerDetailResponse, archived: boolean) => void) | undefined;
  /** Every action is disabled while one is in progress. */
  readonly busy: boolean;
}

function orDash(value: string | null | undefined): string {
  return value ?? "—";
}

export function CustomerTable({ customers, onSetArchived, busy }: CustomerTableProps) {
  if (customers.length === 0) {
    return <p className="py-6 text-center text-sm text-slate-500">No hay clientes para mostrar.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[44rem] text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
            <th scope="col" className="py-2 pr-2">
              Nombre
            </th>
            <th scope="col" className="py-2 pr-2">
              Localidad
            </th>
            <th scope="col" className="py-2 pr-2">
              Teléfono
            </th>
            <th scope="col" className="py-2 pr-2">
              Dirección
            </th>
            <th scope="col" className="py-2 text-right">
              <span className="sr-only">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {customers.map((customer) => {
            const archived = customer.archivedAt !== null;
            return (
              <tr key={customer.id} className="border-b border-slate-100 align-middle">
                <td className="py-2 pr-2 font-medium">
                  <span className="flex flex-wrap items-center gap-2">
                    {customer.name}
                    {archived ? <Badge>Archivado</Badge> : null}
                  </span>
                </td>
                <td className="py-2 pr-2">{orDash(customer.locality?.name)}</td>
                <td className="py-2 pr-2">{orDash(customer.phone)}</td>
                <td className="py-2 pr-2">{orDash(customer.address)}</td>
                <td className="py-1 text-right whitespace-nowrap">
                  <LinkButton
                    to={`/customers/${customer.id}/edit`}
                    variant="ghost"
                    className="px-2 py-1"
                  >
                    Editar
                  </LinkButton>
                  {onSetArchived ? (
                    <Button
                      variant="ghost"
                      className="px-2 py-1"
                      disabled={busy}
                      onClick={() => onSetArchived(customer, !archived)}
                    >
                      {archived ? "Restaurar" : "Archivar"}
                    </Button>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
