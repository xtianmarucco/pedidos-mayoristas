import { useCallback, useState } from "react";

import { ApiError } from "../../../shared/api/client";
import { logout as logoutRequest } from "../api";
import { useSession } from "./session-context";

export const LOGOUT_FAILED_MESSAGE = "No se pudo cerrar la sesión. Intentá de nuevo.";

export interface Logout {
  /** Ends the session on the server, then forgets the user. */
  readonly logout: () => Promise<void>;
  /** True while `POST /auth/logout` is in flight. */
  readonly pending: boolean;
  /** Spanish message after a failed logout; cleared on the next attempt. */
  readonly error: string | null;
}

/**
 * Signs the user out only once the server confirmed it (or answered 401: the session is already
 * gone). On any other failure the user stays signed in, so a shared device never shows "logged
 * out" while the server session is still valid.
 */
export function useLogout(): Logout {
  const { signedOut } = useSession();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const logout = useCallback(async () => {
    setPending(true);
    setError(null);
    try {
      await logoutRequest();
    } catch (logoutError) {
      if (!(logoutError instanceof ApiError && logoutError.status === 401)) {
        setError(LOGOUT_FAILED_MESSAGE);
        setPending(false);
        return;
      }
    }
    signedOut();
  }, [signedOut]);

  return { logout, pending, error };
}
