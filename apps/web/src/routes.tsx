import { Navigate, type RouteObject } from "react-router";

import { AppShell } from "./app/AppShell";
import { NotFoundPage } from "./app/NotFoundPage";
import { LoginPage } from "./features/auth/pages/LoginPage";
import { RequireSession } from "./features/auth/session/RequireSession";
import { SessionRoot } from "./features/auth/session/SessionRoot";
import { NewOrderPage } from "./features/orders/pages/NewOrderPage";
import { OrderDetailPage } from "./features/orders/pages/OrderDetailPage";
import { OrdersPage } from "./features/orders/pages/OrdersPage";

export const routes: RouteObject[] = [
  {
    element: <SessionRoot />,
    children: [
      { path: "/login", element: <LoginPage /> },
      {
        path: "/",
        element: (
          <RequireSession>
            <AppShell />
          </RequireSession>
        ),
        children: [
          { index: true, element: <Navigate to="/orders/new" replace /> },
          { path: "orders", element: <OrdersPage /> },
          { path: "orders/new", element: <NewOrderPage /> },
          { path: "orders/:id", element: <OrderDetailPage /> },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
