import { useState } from "react";
import { Navigate, useLocation } from "react-router";

import { describeApiError } from "../../../shared/api/client";
import { Loading } from "../../../shared/ui/Loading";
import { login } from "../api";
import { AuthLayout } from "../components/AuthLayout";
import { LoginForm } from "../components/LoginForm";
import { returnPath } from "../session/return-path";
import { useSession } from "../session/session-context";

/** Container: logs in and goes back to the page the route guard saved (or `/`). */
export function LoginPage() {
  const { state, signedIn } = useSession();
  const location = useLocation();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const target = returnPath(location.state);

  if (state.status === "loading") return <Loading label="Verificando sesión…" />;
  if (state.status === "authenticated") return <Navigate to={target} replace />;

  async function handleSubmit(credentials: { email: string; password: string }) {
    setPending(true);
    setError(null);
    try {
      // The session becomes authenticated and this page redirects to `target` on re-render.
      signedIn(await login(credentials));
    } catch (loginError) {
      setError(describeApiError(loginError));
      setPending(false);
    }
  }

  return (
    <AuthLayout title="Ingresar">
      <LoginForm
        onSubmit={(credentials) => void handleSubmit(credentials)}
        pending={pending}
        error={error}
      />
    </AuthLayout>
  );
}
