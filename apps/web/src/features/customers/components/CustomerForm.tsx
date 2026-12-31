import type { CreateCustomerRequest, LocalityResponse } from "@pedidos/shared";
import { useState, type FormEvent } from "react";

import { Alert } from "../../../shared/ui/Alert";
import { Button } from "../../../shared/ui/Button";
import { Field, FIELD_CONTROL_CLASS_NAME, TextField } from "../../../shared/ui/TextField";
import { MISSING_NAME_MESSAGE, type CustomerFieldErrors } from "../errors";

/** What the form sends: trimmed text, blank optional fields as `null`. */
export interface CustomerFormValues extends CreateCustomerRequest {
  readonly address: string | null;
  readonly phone: string | null;
  readonly localityId: number | null;
  readonly notes: string | null;
}

export interface CustomerFormInitial {
  readonly name: string;
  readonly address: string | null;
  readonly phone: string | null;
  readonly locality: LocalityResponse | null;
  readonly notes: string | null;
}

/** The state of the locality picker options. */
export type LocalityOptions =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly message: string }
  | { readonly status: "success"; readonly localities: ReadonlyArray<LocalityResponse> };

interface CustomerFormProps {
  readonly mode: "create" | "edit";
  readonly initial?: CustomerFormInitial | undefined;
  readonly localities: LocalityOptions;
  readonly onSubmit: (values: CustomerFormValues) => void;
  readonly onCancel: () => void;
  readonly pending: boolean;
  /** General error of the last submit (field errors go next to their fields). */
  readonly error: string | null;
  readonly fieldErrors: CustomerFieldErrors;
}

function optional(text: string): string | null {
  const trimmed = text.trim();
  return trimmed === "" ? null : trimmed;
}

export function CustomerForm({
  mode,
  initial,
  localities,
  onSubmit,
  onCancel,
  pending,
  error,
  fieldErrors,
}: CustomerFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [localityId, setLocalityId] = useState(initial?.locality?.id.toString() ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [missingName, setMissingName] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    setMissingName(trimmedName === "");
    if (trimmedName === "") return;
    onSubmit({
      name: trimmedName,
      address: optional(address),
      phone: optional(phone),
      localityId: localityId === "" ? null : Number(localityId),
      notes: optional(notes),
    });
  }

  // Keep the current locality selectable even before the list arrives.
  const options =
    localities.status === "success"
      ? localities.localities
      : initial?.locality
        ? [initial.locality]
        : [];

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4" aria-busy={pending}>
      <h2 className="text-lg font-semibold">
        {mode === "create" ? "Nuevo cliente" : `Editar ${initial?.name ?? ""}`}
      </h2>
      {error ? <Alert>{error}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Nombre"
          required
          maxLength={200}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={missingName ? MISSING_NAME_MESSAGE : fieldErrors.name}
        />
        <TextField
          label="Teléfono"
          type="tel"
          maxLength={50}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          error={fieldErrors.phone}
        />
        <TextField
          label="Dirección"
          maxLength={200}
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          error={fieldErrors.address}
        />
        <Field label="Localidad" error={fieldErrors.localityId}>
          {(control) => (
            <select
              {...control}
              value={localityId}
              onChange={(event) => setLocalityId(event.target.value)}
              className={`${FIELD_CONTROL_CLASS_NAME} bg-white`}
            >
              <option value="">Sin localidad</option>
              {options.map((locality) => (
                <option key={locality.id} value={locality.id}>
                  {locality.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <div className="sm:col-span-2">
          <Field label="Notas" error={fieldErrors.notes}>
            {(control) => (
              <textarea
                {...control}
                rows={3}
                maxLength={1000}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                className={FIELD_CONTROL_CLASS_NAME}
              />
            )}
          </Field>
        </div>
      </div>
      {localities.status === "loading" ? (
        <p role="status" className="text-sm text-slate-500">
          Cargando localidades…
        </p>
      ) : null}
      {localities.status === "error" ? <Alert>{localities.message}</Alert> : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending}>
          {mode === "create" ? "Crear" : "Guardar"}
        </Button>
      </div>
    </form>
  );
}
