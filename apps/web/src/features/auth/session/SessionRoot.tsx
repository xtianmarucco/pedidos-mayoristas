import { Outlet } from "react-router";

import { SessionProvider } from "./SessionProvider";

/** Root route element: every page below can read the session. */
export function SessionRoot() {
  return (
    <SessionProvider>
      <Outlet />
    </SessionProvider>
  );
}
