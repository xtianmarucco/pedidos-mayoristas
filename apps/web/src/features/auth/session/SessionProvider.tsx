import type { AuthUserResponse } from "@pedidos/shared";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { ApiError, isAbortError, onUnauthorized } from "../../../shared/api/client";
import { getCurrentUser } from "../api";
import { SessionContext, type Session, type SessionState } from "./session-context";

/**
 * Knows who is logged in. The session cookie is httpOnly, so the session is read with
 * `GET /auth/me`; any later 401 from the API (expired or revoked session) signs the user out.
 */
export function SessionProvider({ children }: { readonly children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getCurrentUser(controller.signal).then(
      (user) => setState({ status: "authenticated", user }),
      (error: unknown) => {
        if (isAbortError(error)) return;
        const anonymous = error instanceof ApiError && error.status === 401;
        setState(anonymous ? { status: "anonymous" } : { status: "error", error });
      },
    );
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => onUnauthorized(() => setState({ status: "anonymous" })), []);

  const signedIn = useCallback(
    (user: AuthUserResponse) => setState({ status: "authenticated", user }),
    [],
  );
  const signedOut = useCallback(() => setState({ status: "anonymous" }), []);
  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((value) => value + 1);
  }, []);

  const session = useMemo<Session>(
    () => ({ state, signedIn, signedOut, retry }),
    [state, signedIn, signedOut, retry],
  );
  return <SessionContext value={session}>{children}</SessionContext>;
}
