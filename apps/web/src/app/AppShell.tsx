import type { UserRole } from "@pedidos/shared";
import { NavLink, Outlet } from "react-router";

import { ROLE_LABELS } from "../features/auth/labels";
import { useCurrentUser } from "../features/auth/session/session-context";
import { useLogout } from "../features/auth/session/use-logout";
import { Alert } from "../shared/ui/Alert";

interface NavItem {
  readonly to: string;
  readonly label: string;
  /** Shown only to this role (the route is guarded too). */
  readonly role?: UserRole;
  /** Also active on nested paths (`/customers/new`). */
  readonly nested?: boolean;
}

const NAV_ITEMS: ReadonlyArray<NavItem> = [
  { to: "/orders/new", label: "Nuevo pedido" },
  { to: "/orders", label: "Pedidos" },
  { to: "/customers", label: "Clientes", nested: true },
  { to: "/users", label: "Vendedores", role: "ADMIN" },
];

function navLinkClassName({ isActive }: { isActive: boolean }): string {
  const base =
    "rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-white";
  return isActive ? `${base} bg-white/20 text-white` : `${base} text-sky-100 hover:bg-white/10`;
}

/** Layout: business header, main navigation, the logged-in user and the current page. */
export function AppShell() {
  const user = useCurrentUser();
  const { logout, pending: loggingOut, error: logoutError } = useLogout();
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-sky-800 text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <p className="text-lg font-bold tracking-wide">GRIDO BARRANQUERAS</p>
          <nav aria-label="Principal" className="flex gap-1">
            {NAV_ITEMS.filter((item) => !item.role || item.role === user.role).map((item) => (
              <NavLink key={item.to} to={item.to} end={!item.nested} className={navLinkClassName}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <p className="text-right leading-tight">
              <span className="block font-medium">{user.name}</span>
              <span className="block text-xs text-sky-100">{ROLE_LABELS[user.role]}</span>
            </p>
            <button
              type="button"
              onClick={() => void logout()}
              disabled={loggingOut}
              className="rounded-lg px-3 py-2 font-medium text-sky-100 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-60"
            >
              Salir
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">
        {logoutError ? <Alert>{logoutError}</Alert> : null}
        <Outlet />
      </main>
    </div>
  );
}
