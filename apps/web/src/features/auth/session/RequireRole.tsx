import type { UserRole } from "@pedidos/shared";
import type { ReactNode } from "react";

import { Alert } from "../../../shared/ui/Alert";
import { useCurrentUser } from "./session-context";

/** Route guard inside `RequireSession`: other roles get a message and the page never loads. */
export function RequireRole({
  role,
  children,
}: {
  readonly role: UserRole;
  readonly children: ReactNode;
}) {
  const user = useCurrentUser();
  if (user.role !== role) return <Alert>No tenés permiso para ver esta página.</Alert>;
  return children;
}
