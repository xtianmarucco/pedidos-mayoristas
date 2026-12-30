import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";

import { describeApiError } from "../../../shared/api/client";
import { Alert } from "../../../shared/ui/Alert";
import { Button } from "../../../shared/ui/Button";
import { Loading } from "../../../shared/ui/Loading";
import { ChangePasswordPage } from "../pages/ChangePasswordPage";
import type { LoginRedirectState } from "./return-path";
import { useSession } from "./session-context";

/**
 * Route guard: without a session goes to the login page (remembering the requested page); a user
 * with a temporary password only gets the password change screen.
 */
export function RequireSession({ children }: { readonly children: ReactNode }) {
  const { state, retry } = useSession();
  const location = useLocation();

  switch (state.status) {
    case "loading":
      return <Loading label="Verificando sesión…" />;
    case "error":
      return (
        <div className="mx-auto max-w-md px-4 py-10">
          <Alert
            action={
              <Button variant="secondary" onClick={retry}>
                Reintentar
              </Button>
            }
          >
            {describeApiError(state.error)}
          </Alert>
        </div>
      );
    case "anonymous": {
      const redirect: LoginRedirectState = { from: `${location.pathname}${location.search}` };
      return <Navigate to="/login" replace state={redirect} />;
    }
    case "authenticated":
      return state.user.mustChangePassword ? <ChangePasswordPage /> : children;
  }
}
