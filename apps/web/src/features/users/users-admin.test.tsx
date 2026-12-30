import type { UserResponse } from "@pedidos/shared";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { routes } from "../../routes";
import { stubApi, type StubRoute } from "../../test/fetch-stub";
import { adminUser, sellerUser, sessionRoute } from "../../test/fixtures";

const carlos: UserResponse = {
  id: 1,
  email: "carlos@grido.test",
  name: "Carlos Gómez",
  role: "ADMIN",
  active: true,
  mustChangePassword: false,
  createdAt: "2026-12-01T12:00:00.000Z",
};

const ana: UserResponse = {
  id: 2,
  email: "ana@grido.test",
  name: "Ana Pérez",
  role: "SELLER",
  active: true,
  mustChangePassword: true,
  createdAt: "2026-12-20T12:00:00.000Z",
};

const luis: UserResponse = {
  id: 3,
  email: "luis@grido.test",
  name: "Luis Díaz",
  role: "SELLER",
  active: false,
  mustChangePassword: false,
  createdAt: "2026-12-21T12:00:00.000Z",
};

function adminRoutes(extra: StubRoute[] = [], users: UserResponse[] = [carlos, ana, luis]) {
  return [sessionRoute(adminUser), ...extra, { path: "/users", body: { users } }];
}

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

function rowOf(name: string): HTMLElement {
  return screen.getByRole("row", { name: new RegExp(name) });
}

const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Vendedores access", () => {
  it("shows the Vendedores link to admins only", async () => {
    stubApi(adminRoutes());
    renderAt("/orders/new");

    const nav = await screen.findByRole("navigation");
    expect(within(nav).getByRole("link", { name: "Vendedores" })).toHaveAttribute("href", "/users");
  });

  it("hides the link and blocks the page for sellers", async () => {
    const fetchMock = stubApi([sessionRoute(sellerUser)]);
    renderAt("/users");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No tenés permiso para ver esta página.",
    );
    expect(
      within(screen.getByRole("navigation")).queryByRole("link", { name: "Vendedores" }),
    ).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/auth/me"]);
  });
});

describe("Vendedores page", () => {
  it("lists every account with role and state", async () => {
    stubApi(adminRoutes());
    renderAt("/users");

    expect(await screen.findByRole("heading", { name: "Vendedores" })).toBeInTheDocument();
    const anaRow = await screen.findByRole("row", { name: /Ana Pérez/ });
    expect(within(anaRow).getByText("ana@grido.test")).toBeInTheDocument();
    expect(within(anaRow).getByText("Vendedor")).toBeInTheDocument();
    expect(within(anaRow).getByText("Contraseña temporal")).toBeInTheDocument();
    expect(within(rowOf("Carlos Gómez")).getByText("Administrador")).toBeInTheDocument();
    expect(within(rowOf("Luis Díaz")).getByText("Inactivo")).toBeInTheDocument();
    expect(within(rowOf("Luis Díaz")).getByRole("button", { name: "Reactivar" })).toBeEnabled();
  });

  it("creates a seller and shows the temporary password once", async () => {
    const created = { ...ana, id: 4, name: "Marta Ruiz", email: "marta@grido.test" };
    const fetchMock = stubApi(
      adminRoutes([
        {
          method: "POST",
          path: "/users",
          status: 201,
          body: { user: created, temporaryPassword: "Kp7wQx9tRm2z" },
        },
      ]),
    );
    renderAt("/users");
    await screen.findByRole("row", { name: /Ana Pérez/ });

    fireEvent.click(screen.getByRole("button", { name: "Nuevo vendedor" }));
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Marta Ruiz" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "marta@grido.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear" }));

    const notice = await screen.findByRole("region", { name: "Contraseña temporal" });
    expect(notice).toHaveTextContent("Marta Ruiz");
    expect(within(notice).getByText("Kp7wQx9tRm2z")).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      name: "Marta Ruiz",
      email: "marta@grido.test",
      role: "SELLER",
    });

    fireEvent.click(within(notice).getByRole("button", { name: "Copiar" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("Kp7wQx9tRm2z"));
    expect(await within(notice).findByText("Copiada")).toBeInTheDocument();

    fireEvent.click(within(notice).getByRole("button", { name: "Listo" }));
    expect(screen.queryByText("Kp7wQx9tRm2z")).not.toBeInTheDocument();
  });

  it("explains an email already in use", async () => {
    stubApi(
      adminRoutes([
        {
          method: "POST",
          path: "/users",
          status: 409,
          body: { error: { code: "EMAIL_TAKEN", message: "Another user already uses this email" } },
        },
      ]),
    );
    renderAt("/users");
    await screen.findByRole("row", { name: /Ana Pérez/ });

    fireEvent.click(screen.getByRole("button", { name: "Nuevo vendedor" }));
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Otra Ana" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ana@grido.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Ya existe un usuario con ese email.",
    );
  });

  it("edits the name and role", async () => {
    const fetchMock = stubApi(
      adminRoutes([
        {
          method: "PATCH",
          path: "/users/2",
          respond: ({ body }) => ({ ...ana, ...(body as object) }),
        },
      ]),
    );
    renderAt("/users");
    await screen.findByRole("row", { name: /Ana Pérez/ });

    fireEvent.click(within(rowOf("Ana Pérez")).getByRole("button", { name: "Editar" }));
    expect(screen.getByLabelText("Nombre")).toHaveValue("Ana Pérez");
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ana P. Pérez" } });
    fireEvent.change(screen.getByLabelText("Rol"), { target: { value: "ADMIN" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(screen.queryByLabelText("Nombre")).not.toBeInTheDocument());
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH");
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ name: "Ana P. Pérez", role: "ADMIN" });
  });

  it("deactivates and reactivates accounts after confirming", async () => {
    const fetchMock = stubApi(
      adminRoutes([
        { method: "PATCH", path: "/users/2", body: { ...ana, active: false } },
        { method: "PATCH", path: "/users/3", body: { ...luis, active: true } },
      ]),
    );
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderAt("/users");
    await screen.findByRole("row", { name: /Ana Pérez/ });

    fireEvent.click(within(rowOf("Ana Pérez")).getByRole("button", { name: "Desactivar" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/users/2",
        expect.objectContaining({ method: "PATCH", body: '{"active":false}' }),
      ),
    );
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Ana Pérez"));

    // Actions stay disabled until the PATCH settles and the list reloads; clicking earlier is a no-op.
    const reactivate = await waitFor(() => {
      const button = within(rowOf("Luis Díaz")).getByRole("button", { name: "Reactivar" });
      expect(button).toBeEnabled();
      return button;
    });
    fireEvent.click(reactivate);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/users/3",
        expect.objectContaining({ method: "PATCH", body: '{"active":true}' }),
      ),
    );
  });

  it("does nothing when the deactivation is not confirmed", async () => {
    const fetchMock = stubApi(adminRoutes());
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderAt("/users");
    await screen.findByRole("row", { name: /Ana Pérez/ });

    fireEvent.click(within(rowOf("Ana Pérez")).getByRole("button", { name: "Desactivar" }));

    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(false);
  });

  it("explains that the last active admin cannot be deactivated", async () => {
    stubApi(
      adminRoutes([
        {
          method: "PATCH",
          path: "/users/1",
          status: 422,
          body: {
            error: { code: "LAST_ACTIVE_ADMIN", message: "At least one active admin must remain" },
          },
        },
      ]),
    );
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderAt("/users");
    await screen.findByRole("row", { name: /Carlos Gómez/ });

    fireEvent.click(within(rowOf("Carlos Gómez")).getByRole("button", { name: "Desactivar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Tiene que quedar al menos un administrador activo.",
    );
  });

  it("resets a password and shows the new temporary password", async () => {
    stubApi(
      adminRoutes([
        {
          method: "POST",
          path: "/users/3/reset-password",
          body: { user: { ...luis, mustChangePassword: true }, temporaryPassword: "Zt4nVb8mWq3c" },
        },
      ]),
    );
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderAt("/users");
    await screen.findByRole("row", { name: /Luis Díaz/ });

    fireEvent.click(
      within(rowOf("Luis Díaz")).getByRole("button", { name: "Restablecer contraseña" }),
    );

    const notice = await screen.findByRole("region", { name: "Contraseña temporal" });
    expect(notice).toHaveTextContent("Luis Díaz");
    expect(within(notice).getByText("Zt4nVb8mWq3c")).toBeInTheDocument();
  });
});
