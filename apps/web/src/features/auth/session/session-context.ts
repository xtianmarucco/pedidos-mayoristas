import type { AuthUserResponse } from "@pedidos/shared";
import { createContext, useContext } from "react";

export type SessionState =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly error: unknown }
  | { readonly status: "anonymous" }
  | { readonly status: "authenticated"; readonly user: AuthUserResponse };

export interface Session {
  readonly state: SessionState;
  /** Stores the user answered by login or change-password. */
  readonly signedIn: (user: AuthUserResponse) => void;
  /** Forgets the user (after logout); the route guards then show the login page. */
  readonly signedOut: () => void;
  /** Checks the session again after a failed `GET /auth/me`. */
  readonly retry: () => void;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used inside <SessionProvider>");
  return session;
}

/** The logged-in user; only for components rendered behind `RequireSession`. */
export function useCurrentUser(): AuthUserResponse {
  const { state } = useSession();
  if (state.status !== "authenticated") throw new Error("No authenticated user");
  return state.user;
}
