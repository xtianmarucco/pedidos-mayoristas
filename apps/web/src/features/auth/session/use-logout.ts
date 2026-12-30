import { useCallback } from "react";

import { logout } from "../api";
import { useSession } from "./session-context";

/**
 * Ends the session on the server and forgets the user. The user is signed out even when the
 * request fails (network error, already expired): the login page is the right place either way.
 */
export function useLogout(): () => Promise<void> {
  const { signedOut } = useSession();
  return useCallback(async () => {
    try {
      await logout();
    } catch {
      // Signed out below regardless.
    } finally {
      signedOut();
    }
  }, [signedOut]);
}
