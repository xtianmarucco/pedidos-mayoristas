import type { UserResponse } from "@pedidos/shared";
import { useState } from "react";

import { useApiQuery } from "../../../shared/api/use-api-query";
import { Alert } from "../../../shared/ui/Alert";
import { Button } from "../../../shared/ui/Button";
import { Card } from "../../../shared/ui/Card";
import { Loading } from "../../../shared/ui/Loading";
import { createUser, listUsers, resetUserPassword, updateUser } from "../api";
import { TemporaryPasswordNotice } from "../components/TemporaryPasswordNotice";
import { UserForm, type UserFormValues } from "../components/UserForm";
import { UserTable } from "../components/UserTable";
import { describeUserError } from "../errors";

type Editor = { readonly mode: "create" } | { readonly mode: "edit"; readonly user: UserResponse };

interface ShownPassword {
  readonly userName: string;
  readonly password: string;
}

/**
 * Container (admins only): seller accounts. Temporary passwords come only in the answer of create
 * and reset, so they live in this page's state until the admin closes the notice.
 */
export function UsersPage() {
  const query = useApiQuery("users", listUsers);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [shownPassword, setShownPassword] = useState<ShownPassword | null>(null);
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  function openEditor(next: Editor) {
    setEditor(next);
    setFormError(null);
    setActionError(null);
  }

  /** Runs one account operation, then reloads the list; returns whether it succeeded. */
  async function run(operation: () => Promise<void>, onError: (message: string) => void) {
    setPending(true);
    try {
      await operation();
      query.reload();
      return true;
    } catch (error) {
      onError(describeUserError(error));
      return false;
    } finally {
      setPending(false);
    }
  }

  async function handleSubmit(values: UserFormValues) {
    if (!editor) return;
    setFormError(null);
    const saved = await run(async () => {
      if (editor.mode === "create") {
        const created = await createUser(values);
        setShownPassword({ userName: created.user.name, password: created.temporaryPassword });
      } else {
        await updateUser(editor.user.id, { name: values.name, role: values.role });
      }
    }, setFormError);
    if (saved) setEditor(null);
  }

  function handleSetActive(user: UserResponse, active: boolean) {
    const question = active
      ? `¿Reactivar a ${user.name}?`
      : `¿Desactivar a ${user.name}? Se va a cerrar su sesión y no va a poder ingresar.`;
    if (!window.confirm(question)) return;
    setActionError(null);
    void run(async () => {
      await updateUser(user.id, { active });
    }, setActionError);
  }

  function handleResetPassword(user: UserResponse) {
    const question = `¿Restablecer la contraseña de ${user.name}? Se va a cerrar su sesión.`;
    if (!window.confirm(question)) return;
    setActionError(null);
    void run(async () => {
      const reset = await resetUserPassword(user.id);
      setShownPassword({ userName: reset.user.name, password: reset.temporaryPassword });
    }, setActionError);
  }

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Vendedores</h1>
        <Button onClick={() => openEditor({ mode: "create" })} disabled={editor !== null}>
          Nuevo vendedor
        </Button>
      </header>
      {shownPassword ? (
        <TemporaryPasswordNotice
          userName={shownPassword.userName}
          password={shownPassword.password}
          onDone={() => setShownPassword(null)}
        />
      ) : null}
      {editor ? (
        <Card>
          <UserForm
            // A new key per edited account resets the form fields.
            key={editor.mode === "edit" ? editor.user.id : "new"}
            mode={editor.mode}
            initial={editor.mode === "edit" ? editor.user : undefined}
            onSubmit={(values) => void handleSubmit(values)}
            onCancel={() => setEditor(null)}
            pending={pending}
            error={formError}
          />
        </Card>
      ) : null}
      {actionError ? <Alert>{actionError}</Alert> : null}
      <Card>
        {query.status === "loading" ? <Loading label="Cargando usuarios…" /> : null}
        {query.status === "error" ? (
          <Alert
            action={
              <Button variant="secondary" onClick={query.reload}>
                Reintentar
              </Button>
            }
          >
            {describeUserError(query.error)}
          </Alert>
        ) : null}
        {query.status === "success" ? (
          <UserTable
            users={query.data}
            onEdit={(user) => openEditor({ mode: "edit", user })}
            onSetActive={handleSetActive}
            onResetPassword={handleResetPassword}
            busy={pending}
          />
        ) : null}
      </Card>
    </div>
  );
}
