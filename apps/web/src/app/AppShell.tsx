import { NavLink, Outlet } from "react-router";

const NAV_ITEMS = [
  { to: "/orders/new", label: "Nuevo pedido" },
  { to: "/orders", label: "Pedidos" },
] as const;

function navLinkClassName({ isActive }: { isActive: boolean }): string {
  const base =
    "rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-white";
  return isActive ? `${base} bg-white/20 text-white` : `${base} text-sky-100 hover:bg-white/10`;
}

/** Layout: business header, main navigation and the current page. */
export function AppShell() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-sky-800 text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <p className="text-lg font-bold tracking-wide">GRIDO BARRANQUERAS</p>
          <nav aria-label="Principal" className="flex gap-1">
            {NAV_ITEMS.map((item) => (
              <NavLink key={item.to} to={item.to} end className={navLinkClassName}>
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
