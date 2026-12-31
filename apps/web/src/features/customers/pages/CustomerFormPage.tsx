import { idParamSchema, type CustomerDetailResponse } from "@pedidos/shared";
import { useState } from "react";
import { useNavigate, useParams } from "react-router";

import { useApiQuery } from "../../../shared/api/use-api-query";
import { Alert } from "../../../shared/ui/Alert";
import { LinkButton } from "../../../shared/ui/Button";
import { Card } from "../../../shared/ui/Card";
import { Loading } from "../../../shared/ui/Loading";
import { createCustomer, getCustomer, listLocalities, updateCustomer } from "../api";
import {
  CustomerForm,
  type CustomerFormValues,
  type LocalityOptions,
} from "../components/CustomerForm";
import { customerFieldErrors, describeCustomerError, type CustomerFieldErrors } from "../errors";

const LIST_PATH = "/customers";

/** Container: `/customers/new`, or `/customers/:id/edit` once the customer loads. */
export function CustomerFormPage({ mode }: { readonly mode: "create" | "edit" }) {
  return (
    <div className="space-y-4">
      <LinkButton to={LIST_PATH} variant="ghost" className="-ml-4">
        ← Clientes
      </LinkButton>
      {mode === "create" ? <CustomerEditor customer={null} /> : <EditCustomerLoader />}
    </div>
  );
}

function EditCustomerLoader() {
  const parsedId = idParamSchema.safeParse(useParams().id);
  const id = parsedId.success ? parsedId.data : null;
  const query = useApiQuery(`customer:${id}`, (signal) =>
    id === null ? Promise.reject(new Error("Invalid customer id")) : getCustomer(id, signal),
  );
  if (id === null) return <Alert>El cliente no es válido.</Alert>;
  if (query.status === "loading") return <Loading label="Cargando cliente…" />;
  if (query.status === "error") return <Alert>{describeCustomerError(query.error)}</Alert>;
  // A new key per customer resets the form fields.
  return <CustomerEditor key={query.data.id} customer={query.data} />;
}

/** Creates (`customer` null) or updates a customer, then goes back to the list. */
function CustomerEditor({ customer }: { readonly customer: CustomerDetailResponse | null }) {
  const navigate = useNavigate();
  const localitiesQuery = useApiQuery("localities", listLocalities);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CustomerFieldErrors>({});

  const localities: LocalityOptions =
    localitiesQuery.status === "success"
      ? { status: "success", localities: localitiesQuery.data }
      : localitiesQuery.status === "error"
        ? { status: "error", message: describeCustomerError(localitiesQuery.error) }
        : { status: "loading" };

  async function handleSubmit(values: CustomerFormValues) {
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      if (customer) await updateCustomer(customer.id, values);
      else await createCustomer(values);
      void navigate(LIST_PATH);
    } catch (failure) {
      const byField = customerFieldErrors(failure);
      setFieldErrors(byField);
      setError(Object.keys(byField).length > 0 ? null : describeCustomerError(failure));
      setPending(false);
    }
  }

  return (
    <Card>
      <CustomerForm
        mode={customer ? "edit" : "create"}
        initial={customer ?? undefined}
        localities={localities}
        onSubmit={(values) => void handleSubmit(values)}
        onCancel={() => void navigate(LIST_PATH)}
        pending={pending}
        error={error}
        fieldErrors={fieldErrors}
      />
    </Card>
  );
}
