import type { UserRole } from "@pedidos/shared";
import { useId, useState, type FormEvent } from "react";

import { Alert } from "../../../shared/ui/Alert";
import { Button } from "../../../shared/ui/Button";
import { TextField } from "../../../shared/ui/TextField";
import { ROLE_LABELS } from "../../auth/labels";

export interface UserFormValues {
  readonly name: string;
  readonly email: string;
  readonly role: UserRole;
}

interface UserFormProps {
  /** Editing an account: the email cannot change and is not asked. */
  readonly mode: "create" | "edit";
  readonly initial?: Partial<UserFormValues> | undefined;
  readonly onSubmit: (values: UserFormValues) => void;
  readonly onCancel: () => void;
  readonly pending: boolean;
  readonly error: string | null;
}

const ROLES: ReadonlyArray<UserRole> = ["SELLER", "ADMIN"];

export function UserForm({ mode, initial, onSubmit, onCancel, pending, error }: UserFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [role, setRole] = useState<UserRole>(initial?.role ?? "SELLER");
  const roleId = useId();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit({ name, email, role });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" aria-busy={pending}>
      <h2 className="text-lg font-semibold">
        {mode === "create" ? "Nuevo vendedor" : `Editar ${initial?.name ?? ""}`}
      </h2>
      {error ? <Alert>{error}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label="Nombre"
          required
          maxLength={100}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        {mode === "create" ? (
          <TextField
            label="Email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        ) : null}
        <div>
          <label htmlFor={roleId} className="mb-1 block text-sm font-medium">
            Rol
          </label>
          <select
            id={roleId}
            value={role}
            onChange={(event) => setRole(event.target.value as UserRole)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
          >
            {ROLES.map((value) => (
              <option key={value} value={value}>
                {ROLE_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
      </div>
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
