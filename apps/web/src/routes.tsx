import { Navigate, type RouteObject } from "react-router";

import { AppShell } from "./app/AppShell";
import { NotFoundPage } from "./app/NotFoundPage";
import { LoginPage } from "./features/auth/pages/LoginPage";
import { RequireRole } from "./features/auth/session/RequireRole";
import { RequireSession } from "./features/auth/session/RequireSession";
import { SessionRoot } from "./features/auth/session/SessionRoot";
import { CustomerFormPage } from "./features/customers/pages/CustomerFormPage";
import { CustomersPage } from "./features/customers/pages/CustomersPage";
import { NewOrderPage } from "./features/orders/pages/NewOrderPage";
import { OrderDetailPage } from "./features/orders/pages/OrderDetailPage";
import { OrdersPage } from "./features/orders/pages/OrdersPage";
import { UsersPage } from "./features/users/pages/UsersPage";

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
          { path: "customers", element: <CustomersPage /> },
          { path: "customers/new", element: <CustomerFormPage mode="create" /> },
          { path: "customers/:id/edit", element: <CustomerFormPage mode="edit" /> },
          {
            path: "users",
            element: (
              <RequireRole role="ADMIN">
                <UsersPage />
              </RequireRole>
            ),
          },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
