import type { CustomerResponse } from "@pedidos/shared";

import { Alert } from "../../../shared/ui/Alert";
import { Loading } from "../../../shared/ui/Loading";

export type CustomerResults =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly message: string }
  | { readonly status: "success"; readonly customers: ReadonlyArray<CustomerResponse> };

interface CustomerSearchProps {
  readonly query: string;
  readonly results: CustomerResults;
  readonly selectedId: number | null;
  readonly onQueryChange: (query: string) => void;
  readonly onSelect: (customer: CustomerResponse) => void;
}

export function CustomerSearch({
  query,
  results,
  selectedId,
  onQueryChange,
  onSelect,
}: CustomerSearchProps) {
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="customer-search" className="mb-1 block text-sm font-medium">
          Buscar cliente
        </label>
        <input
          id="customer-search"
          type="search"
          autoComplete="off"
          placeholder="Nombre o dirección"
          className="w-full rounded-lg border border-slate-300 px-3 py-2"
          value={query}
          maxLength={100}
          onChange={(event) => onQueryChange(event.currentTarget.value)}
        />
      </div>
      {results.status === "loading" ? <Loading label="Buscando clientes…" /> : null}
      {results.status === "error" ? <Alert>{results.message}</Alert> : null}
      {results.status === "success" && results.customers.length === 0 ? (
        <p className="py-4 text-center text-sm text-slate-500">
          No hay clientes que coincidan con la búsqueda.
        </p>
      ) : null}
      {results.status === "success" && results.customers.length > 0 ? (
        <ul aria-label="Clientes" className="divide-y divide-slate-100">
          {results.customers.map((customer) => (
            <li key={customer.id}>
              <button
                type="button"
                onClick={() => onSelect(customer)}
                aria-pressed={customer.id === selectedId}
                className="w-full rounded-lg px-3 py-2 text-left hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-sky-600 aria-pressed:bg-sky-50"
              >
                <span className="block font-medium">{customer.name}</span>
                <span className="block text-sm text-slate-500">
                  {[customer.address, customer.locality?.name].filter(Boolean).join(" · ") ||
                    "Sin dirección"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
