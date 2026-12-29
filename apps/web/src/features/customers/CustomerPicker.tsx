import type { CustomerResponse } from "@pedidos/shared";

import { describeApiError } from "../../shared/api/client";
import { useApiQuery } from "../../shared/api/use-api-query";
import { useDebouncedValue } from "../../shared/hooks/use-debounced-value";
import { searchCustomers } from "./api";
import { CustomerSearch, type CustomerResults } from "./components/CustomerSearch";

export const CUSTOMER_SEARCH_DELAY_MS = 250;

interface CustomerPickerProps {
  readonly query: string;
  readonly selectedId: number | null;
  readonly onQueryChange: (query: string) => void;
  readonly onSelect: (customer: CustomerResponse) => void;
}

/** Container: debounced `GET /customers?q=` search feeding the presentational list. */
export function CustomerPicker({
  query,
  selectedId,
  onQueryChange,
  onSelect,
}: CustomerPickerProps) {
  const search = useDebouncedValue(query.trim(), CUSTOMER_SEARCH_DELAY_MS);
  const result = useApiQuery(`customers:${search}`, (signal) => searchCustomers(search, signal));
  const results: CustomerResults =
    result.status === "success"
      ? { status: "success", customers: result.data }
      : result.status === "error"
        ? { status: "error", message: describeApiError(result.error) }
        : { status: "loading" };

  return (
    <CustomerSearch
      query={query}
      results={results}
      selectedId={selectedId}
      onQueryChange={onQueryChange}
      onSelect={onSelect}
    />
  );
}
