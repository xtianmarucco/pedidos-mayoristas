import { MIN_PASSWORD_LENGTH } from "@pedidos/shared";
import { useState, type FormEvent } from "react";

import { Alert } from "../../../shared/ui/Alert";
import { Button } from "../../../shared/ui/Button";
import { TextField } from "../../../shared/ui/TextField";

interface ChangePasswordFormProps {
  readonly onSubmit: (passwords: { currentPassword: string; newPassword: string }) => void;
  readonly pending: boolean;
  /** Error from the server; client-side checks show their own. */
  readonly error: string | null;
}

/** Checks the new password like the API does, so most mistakes never leave the browser. */
function validate(current: string, next: string, confirmation: string): string | null {
  if (next.length < MIN_PASSWORD_LENGTH) {
    return `La nueva contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  if (next !== confirmation) return "Las contraseñas no coinciden.";
  if (next === current) return "La nueva contraseña debe ser distinta de la actual.";
  return null;
}

export function ChangePasswordForm({ onSubmit, pending, error }: ChangePasswordFormProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = validate(currentPassword, newPassword, confirmation);
    setValidationError(problem);
    if (!problem) onSubmit({ currentPassword, newPassword });
  }

  const shownError = validationError ?? error;
  return (
    <form onSubmit={handleSubmit} className="space-y-4" aria-busy={pending}>
      {shownError ? <Alert>{shownError}</Alert> : null}
      <TextField
        label="Contraseña actual"
        type="password"
        autoComplete="current-password"
        required
        value={currentPassword}
        onChange={(event) => setCurrentPassword(event.target.value)}
      />
      <TextField
        label="Nueva contraseña"
        type="password"
        autoComplete="new-password"
        required
        value={newPassword}
        onChange={(event) => setNewPassword(event.target.value)}
      />
      <TextField
        label="Repetir nueva contraseña"
        type="password"
        autoComplete="new-password"
        required
        value={confirmation}
        onChange={(event) => setConfirmation(event.target.value)}
      />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Guardando…" : "Cambiar contraseña"}
      </Button>
    </form>
  );
}
