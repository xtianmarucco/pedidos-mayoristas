import { useState } from "react";

import { describeApiError } from "../../../shared/api/client";
import { Alert } from "../../../shared/ui/Alert";
import { Button } from "../../../shared/ui/Button";
import { changePassword } from "../api";
import { AuthLayout } from "../components/AuthLayout";
import { ChangePasswordForm } from "../components/ChangePasswordForm";
import { useSession } from "../session/session-context";
import { useLogout } from "../session/use-logout";

/**
 * Container: the only screen available while the account has a temporary password. Changing it
 * updates the session user, which lets the route guard show the requested page.
 */
export function ChangePasswordPage() {
  const { signedIn } = useSession();
  const { logout, pending: loggingOut, error: logoutError } = useLogout();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(passwords: { currentPassword: string; newPassword: string }) {
    setPending(true);
    setError(null);
    try {
      signedIn(await changePassword(passwords));
    } catch (changeError) {
      setError(describeApiError(changeError));
      setPending(false);
    }
  }

  return (
    <AuthLayout
      title="Cambiá tu contraseña"
      description="Tu contraseña es temporal. Elegí una nueva para continuar."
    >
      <ChangePasswordForm
        onSubmit={(passwords) => void handleSubmit(passwords)}
        pending={pending}
        error={error}
      />
      {logoutError ? <Alert>{logoutError}</Alert> : null}
      <Button
        variant="ghost"
        className="w-full"
        onClick={() => void logout()}
        disabled={loggingOut}
      >
        Salir
      </Button>
    </AuthLayout>
  );
}
