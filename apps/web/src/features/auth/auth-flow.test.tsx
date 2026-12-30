import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { routes } from "../../routes";
import { stubApi, type StubRoute } from "../../test/fetch-stub";
import { orderSummary, sellerUser, sessionRoute } from "../../test/fixtures";

const ordersRoute: StubRoute = {
  path: "/orders",
  body: { orders: [orderSummary], limit: 50, offset: 0 },
};

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

function fillLogin(email: string, password: string) {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Ingresar" }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("login", () => {
  it("sends a visitor without a session to the login page", async () => {
    stubApi([sessionRoute(null)]);
    const router = renderAt("/orders");

    expect(await screen.findByRole("heading", { name: "Ingresar" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("returns to the requested page after logging in", async () => {
    const fetchMock = stubApi([
      sessionRoute(null),
      { method: "POST", path: "/auth/login", body: sellerUser },
      ordersRoute,
    ]);
    const router = renderAt("/orders?page=2");

    await screen.findByRole("heading", { name: "Ingresar" });
    fillLogin("ana@grido.test", "secret-password");

    expect(await screen.findByRole("link", { name: "3261" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/orders");
    expect(router.state.location.search).toBe("?page=2");
    const loginCall = fetchMock.mock.calls.find(([url]) => url === "/api/auth/login");
    expect(JSON.parse(String(loginCall?.[1]?.body))).toEqual({
      email: "ana@grido.test",
      password: "secret-password",
    });
  });

  it("shows a generic message for wrong credentials", async () => {
    stubApi([
      sessionRoute(null),
      {
        method: "POST",
        path: "/auth/login",
        status: 401,
        body: { error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" } },
      },
    ]);
    renderAt("/login");

    await screen.findByRole("heading", { name: "Ingresar" });
    fillLogin("ana@grido.test", "wrong");

    expect(await screen.findByRole("alert")).toHaveTextContent("Email o contraseña incorrectos.");
    expect(screen.getByRole("heading", { name: "Ingresar" })).toBeInTheDocument();
  });

  it("explains the wait after too many attempts", async () => {
    stubApi([
      sessionRoute(null),
      {
        method: "POST",
        path: "/auth/login",
        status: 429,
        headers: { "Retry-After": "900" },
        body: { error: { code: "TOO_MANY_LOGIN_ATTEMPTS", message: "Too many attempts" } },
      },
    ]);
    renderAt("/login");

    await screen.findByRole("heading", { name: "Ingresar" });
    fillLogin("ana@grido.test", "wrong");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Demasiados intentos fallidos. Esperá 15 minutos e intentá de nuevo.",
    );
  });

  it("leaves the login page when a session already exists", async () => {
    stubApi([sessionRoute(sellerUser)]);
    const router = renderAt("/login");

    expect(await screen.findByRole("heading", { name: "Nuevo pedido" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/orders/new");
  });
});

describe("session in the app shell", () => {
  it("shows the user's name and role and logs out", async () => {
    const fetchMock = stubApi([
      sessionRoute(sellerUser),
      ordersRoute,
      { method: "POST", path: "/auth/logout", status: 204 },
    ]);
    const router = renderAt("/orders");

    expect(await screen.findByText("Ana Pérez")).toBeInTheDocument();
    expect(screen.getByText("Vendedor")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Salir" }));

    expect(await screen.findByRole("heading", { name: "Ingresar" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/logout",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("sends the user to the login page when any API call answers 401", async () => {
    stubApi([
      sessionRoute(sellerUser),
      {
        path: "/orders",
        status: 401,
        body: { error: { code: "UNAUTHENTICATED", message: "A valid session is required" } },
      },
    ]);
    const router = renderAt("/orders");

    expect(await screen.findByRole("heading", { name: "Ingresar" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
  });

  it("offers a retry when the session cannot be checked", async () => {
    stubApi([
      {
        path: "/auth/me",
        status: 500,
        body: { error: { code: "INTERNAL_ERROR", message: "Unexpected server error" } },
      },
    ]);
    renderAt("/orders");

    expect(await screen.findByRole("alert")).toHaveTextContent("Error interno del servidor");
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });
});

describe("forced password change", () => {
  const mustChange = { ...sellerUser, mustChangePassword: true };

  function fillChange(current: string, next: string, confirmation: string) {
    fireEvent.change(screen.getByLabelText("Contraseña actual"), { target: { value: current } });
    fireEvent.change(screen.getByLabelText("Nueva contraseña"), { target: { value: next } });
    fireEvent.change(screen.getByLabelText("Repetir nueva contraseña"), {
      target: { value: confirmation },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cambiar contraseña" }));
  }

  it("blocks the app until the password is changed", async () => {
    const fetchMock = stubApi([
      sessionRoute(mustChange),
      { method: "POST", path: "/auth/change-password", body: sellerUser },
      ordersRoute,
    ]);
    renderAt("/orders");

    expect(
      await screen.findByRole("heading", { name: "Cambiá tu contraseña" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();

    fillChange("Temporal1234", "una-clave-nueva", "una-clave-nueva");

    expect(await screen.findByRole("link", { name: "3261" })).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([url]) => url === "/api/auth/change-password");
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      currentPassword: "Temporal1234",
      newPassword: "una-clave-nueva",
    });
  });

  it("checks the new password before sending it", async () => {
    const fetchMock = stubApi([sessionRoute(mustChange)]);
    renderAt("/orders");
    await screen.findByRole("heading", { name: "Cambiá tu contraseña" });

    fillChange("Temporal1234", "corta", "corta");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "La nueva contraseña debe tener al menos 10 caracteres.",
    );

    fillChange("Temporal1234", "una-clave-nueva", "otra-clave-nueva");
    expect(await screen.findByRole("alert")).toHaveTextContent("Las contraseñas no coinciden.");

    fillChange("Temporal1234", "Temporal1234", "Temporal1234");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "La nueva contraseña debe ser distinta de la actual.",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("explains a wrong current password", async () => {
    stubApi([
      sessionRoute(mustChange),
      {
        method: "POST",
        path: "/auth/change-password",
        status: 422,
        body: { error: { code: "INVALID_CURRENT_PASSWORD", message: "Incorrect" } },
      },
    ]);
    renderAt("/orders");
    await screen.findByRole("heading", { name: "Cambiá tu contraseña" });

    fillChange("Equivocada1", "una-clave-nueva", "una-clave-nueva");

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("La contraseña actual es incorrecta."),
    );
  });
});
