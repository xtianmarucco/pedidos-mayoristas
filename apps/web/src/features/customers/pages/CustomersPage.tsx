import type { CustomerDetailResponse, CustomerStatusFilter } from "@pedidos/shared";
import { useId, useState } from "react";

import { useApiQuery } from "../../../shared/api/use-api-query";
import { useDebouncedValue } from "../../../shared/hooks/use-debounced-value";
import { Alert } from "../../../shared/ui/Alert";
import { Button, LinkButton } from "../../../shared/ui/Button";
import { Card } from "../../../shared/ui/Card";
import { Loading } from "../../../shared/ui/Loading";
import { TextField } from "../../../shared/ui/TextField";
import { useCurrentUser } from "../../auth/session/session-context";
import { archiveCustomer, listCustomerPage, restoreCustomer, type CustomerPageQuery } from "../api";
import { CustomerTable } from "../components/CustomerTable";
import { CUSTOMER_SEARCH_DELAY_MS } from "../CustomerPicker";
import { describeCustomerError } from "../errors";

export const CUSTOMERS_PAGE_SIZE = 20;

const STATUS_OPTIONS: ReadonlyArray<{ value: CustomerStatusFilter; label: string }> = [
  { value: "active", label: "Activos" },
  { value: "archived", label: "Archivados" },
  { value: "all", label: "Todos" },
];

/**
 * Container: the customers screen. Everyone searches, pages and edits; only admins filter by
 * status and archive or restore (sellers always list active customers).
 */
export function CustomersPage() {
  const isAdmin = useCurrentUser().role === "ADMIN";
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CustomerStatusFilter>("active");
  const [offset, setOffset] = useState(0);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const statusId = useId();

  const q = useDebouncedValue(search.trim(), CUSTOMER_SEARCH_DELAY_MS);
  const pageQuery: CustomerPageQuery = {
    q,
    status: isAdmin ? status : "active",
    limit: CUSTOMERS_PAGE_SIZE,
    offset,
  };
  const query = useApiQuery(`customers:${JSON.stringify(pageQuery)}`, (signal) =>
    listCustomerPage(pageQuery, signal),
  );

  // The list can shrink under the user (another session archives customers): a page past the
  // end moves to the last page that still has customers. Adjusting state while rendering (not in
  // an effect) re-renders before paint; the offset strictly decreases, so it settles.
  const lastValidOffset =
    query.status === "success" ? pastEndCorrection(query.data.total, query.data.offset) : null;
  if (lastValidOffset !== null && lastValidOffset !== offset) setOffset(lastValidOffset);

  function changeSearch(value: string) {
    setSearch(value);
    setOffset(0);
  }

  function changeStatus(value: CustomerStatusFilter) {
    setStatus(value);
    setOffset(0);
  }

  /** Reloads the page; when its only customer left the filter, shows the previous page instead. */
  function afterChange() {
    // With "Todos" an archived or restored customer stays listed.
    const leavesFilter = pageQuery.status !== "all";
    const onlyRowLeft =
      leavesFilter && query.status === "success" && query.data.customers.length === 1;
    if (onlyRowLeft && offset > 0) setOffset(Math.max(0, offset - CUSTOMERS_PAGE_SIZE));
    else query.reload();
  }

  function handleSetArchived(customer: CustomerDetailResponse, archived: boolean) {
    const question = archived
      ? `¿Archivar a ${customer.name}? Ya no va a aparecer al cargar pedidos.`
      : `¿Restaurar a ${customer.name}?`;
    if (!window.confirm(question)) return;
    setActionError(null);
    setPending(true);
    (archived ? archiveCustomer(customer.id) : restoreCustomer(customer.id))
      .then(afterChange, (error: unknown) => setActionError(describeCustomerError(error)))
      .finally(() => setPending(false));
  }

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Clientes</h1>
        <LinkButton to="/customers/new">Nuevo cliente</LinkButton>
      </header>
      <Card className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <TextField
          label="Buscar"
          type="search"
          placeholder="Buscá por nombre o dirección"
          value={search}
          onChange={(event) => changeSearch(event.target.value)}
        />
        {isAdmin ? (
          <div>
            <label htmlFor={statusId} className="mb-1 block text-sm font-medium">
              Estado
            </label>
            <select
              id={statusId}
              value={status}
              onChange={(event) => changeStatus(event.target.value as CustomerStatusFilter)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </Card>
      {actionError ? <Alert>{actionError}</Alert> : null}
      <Card>
        {query.status === "loading" || lastValidOffset !== null ? (
          <Loading label="Cargando clientes…" />
        ) : null}
        {query.status === "error" ? (
          <Alert
            action={
              <Button variant="secondary" onClick={query.reload}>
                Reintentar
              </Button>
            }
          >
            {describeCustomerError(query.error)}
          </Alert>
        ) : null}
        {query.status === "success" && lastValidOffset === null ? (
          <div className="space-y-3">
            <CustomerTable
              customers={query.data.customers}
              onSetArchived={isAdmin ? handleSetArchived : undefined}
              busy={pending}
            />
            <Pagination
              total={query.data.total}
              limit={query.data.limit}
              offset={query.data.offset}
              onOffsetChange={setOffset}
            />
          </div>
        ) : null}
      </Card>
    </div>
  );
}

/**
 * Offset of the last page with customers when `offset` points past a non-empty list's end;
 * `null` when the page is valid (an empty list shows its empty state at offset 0).
 */
function pastEndCorrection(total: number, offset: number): number | null {
  if (total === 0 || offset < total) return null;
  return Math.floor((total - 1) / CUSTOMERS_PAGE_SIZE) * CUSTOMERS_PAGE_SIZE;
}

interface PaginationProps {
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  readonly onOffsetChange: (offset: number) => void;
}

function Pagination({ total, limit, offset, onOffsetChange }: PaginationProps) {
  // Never show an inverted range such as "41–40 de 40".
  if (total === 0 || offset >= total) return null;
  const last = Math.min(offset + limit, total);
  return (
    <nav aria-label="Paginación" className="flex items-center justify-between gap-2 text-sm">
      <Button
        variant="secondary"
        disabled={offset === 0}
        onClick={() => onOffsetChange(Math.max(0, offset - limit))}
      >
        Anterior
      </Button>
      <p className="text-slate-600">{`${offset + 1}–${last} de ${total}`}</p>
      <Button
        variant="secondary"
        disabled={last >= total}
        onClick={() => onOffsetChange(offset + limit)}
      >
        Siguiente
      </Button>
    </nav>
  );
}
