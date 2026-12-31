import type { AuthUserResponse, CustomerDetailResponse } from "@pedidos/shared";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { routes } from "../../routes";
import { stubApi, type StubRoute } from "../../test/fetch-stub";
import { adminUser, sellerUser, sessionRoute } from "../../test/fixtures";

const barranqueras = { id: 1, name: "BARRANQUERAS", postalCode: "3503" };
const resistencia = { id: 2, name: "RESISTENCIA", postalCode: null };

const kioscoOne: CustomerDetailResponse = {
  id: 7,
  name: "KIOSCO ONE",
  address: "AV. SAN MARTIN 1234",
  phone: "3624111111",
  locality: barranqueras,
  notes: "Abre a las 8",
  archivedAt: null,
};

const almacenViejo: CustomerDetailResponse = {
  id: 9,
  name: "ALMACEN VIEJO",
  address: null,
  phone: null,
  locality: null,
  notes: null,
  archivedAt: "2026-12-20T12:00:00.000Z",
};

const localitiesRoute: StubRoute = {
  path: "/localities",
  body: { localities: [barranqueras, resistencia] },
};

/** `GET /customers?...` answering `customers` with the page fields of the request. */
function listRoute(customers: CustomerDetailResponse[], total = customers.length): StubRoute {
  return {
    path: /^\/customers\?/,
    respond: ({ url }) => {
      const params = new URL(url, "http://localhost").searchParams;
      return {
        customers,
        total,
        limit: Number(params.get("limit")),
        offset: Number(params.get("offset")),
      };
    },
  };
}

function stubAs(user: AuthUserResponse, extra: StubRoute[] = [], list = listRoute([kioscoOne])) {
  return stubApi([sessionRoute(user), localitiesRoute, ...extra, list]);
}

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

function requestedUrls(fetchMock: ReturnType<typeof stubApi>): string[] {
  return fetchMock.mock.calls.map(([url]) => String(url));
}

function listRequests(fetchMock: ReturnType<typeof stubApi>): URLSearchParams[] {
  return requestedUrls(fetchMock)
    .filter((url) => url.startsWith("/api/customers?"))
    .map((url) => new URL(url, "http://localhost").searchParams);
}

function bodyOf(fetchMock: ReturnType<typeof stubApi>, method: string): unknown {
  const call = fetchMock.mock.calls.find(([, init]) => init?.method === method);
  return JSON.parse(String(call?.[1]?.body));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Clientes list", () => {
  it("is linked from the navigation for sellers", async () => {
    stubAs(sellerUser);
    renderAt("/orders");

    const nav = await screen.findByRole("navigation");
    expect(within(nav).getByRole("link", { name: "Clientes" })).toHaveAttribute(
      "href",
      "/customers",
    );
  });

  it("shows name, locality, phone and address of each customer", async () => {
    stubAs(sellerUser);
    renderAt("/customers");

    expect(await screen.findByRole("heading", { name: "Clientes" })).toBeInTheDocument();
    const row = await screen.findByRole("row", { name: /KIOSCO ONE/ });
    expect(within(row).getByText("BARRANQUERAS")).toBeInTheDocument();
    expect(within(row).getByText("3624111111")).toBeInTheDocument();
    expect(within(row).getByText("AV. SAN MARTIN 1234")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Editar" })).toHaveAttribute(
      "href",
      "/customers/7/edit",
    );
  });

  it("explains an empty result", async () => {
    stubAs(sellerUser, [], listRoute([]));
    renderAt("/customers");

    expect(await screen.findByText("No hay clientes para mostrar.")).toBeInTheDocument();
  });

  it("shows a load error with a retry", async () => {
    stubAs(sellerUser, [], {
      path: /^\/customers\?/,
      status: 500,
      body: { error: { code: "INTERNAL_ERROR", message: "boom" } },
    });
    renderAt("/customers");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Error interno del servidor.");
    expect(within(alert).getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  it("searches by text and starts again from the first page", async () => {
    const fetchMock = stubAs(sellerUser);
    renderAt("/customers");
    await screen.findByRole("row", { name: /KIOSCO ONE/ });

    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "  kiosco " } });

    await waitFor(() => expect(listRequests(fetchMock).at(-1)?.get("q")).toBe("kiosco"));
    expect(listRequests(fetchMock).at(-1)?.get("offset")).toBe("0");
    await screen.findByRole("row", { name: /KIOSCO ONE/ });
  });

  it("pages through the results", async () => {
    const fetchMock = stubAs(sellerUser, [], listRoute([kioscoOne], 45));
    renderAt("/customers");

    expect(await screen.findByText("1–20 de 45")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(await screen.findByText("21–40 de 45")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(await screen.findByText("41–45 de 45")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Siguiente" })).toBeDisabled();

    expect(listRequests(fetchMock).map((params) => params.get("offset"))).toEqual([
      "0",
      "20",
      "40",
    ]);
    expect(listRequests(fetchMock).every((params) => params.get("limit") === "20")).toBe(true);
  });

  it("moves to the last valid page when the list shrank below the current page", async () => {
    // Another session archives customers while this one pages: 45 become 40.
    let total = 45;
    const fetchMock = stubAs(sellerUser, [], {
      path: /^\/customers\?/,
      respond: ({ url }) => {
        const params = new URL(url, "http://localhost").searchParams;
        const offset = Number(params.get("offset"));
        if (offset === 40) total = 40;
        return {
          customers: offset >= total ? [] : [kioscoOne],
          total,
          limit: Number(params.get("limit")),
          offset,
        };
      },
    });
    renderAt("/customers");
    await screen.findByText("1–20 de 45");
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    await screen.findByText("21–40 de 45");

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));

    expect(await screen.findByText("21–40 de 40")).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /KIOSCO ONE/ })).toBeInTheDocument();
    expect(screen.queryByText(/^41–/)).not.toBeInTheDocument();
    expect(listRequests(fetchMock).map((params) => params.get("offset"))).toEqual([
      "0",
      "20",
      "40",
      "20",
    ]);
  });

  it("shows the empty state without a range when the list emptied under the user", async () => {
    let total = 21;
    stubAs(sellerUser, [], {
      path: /^\/customers\?/,
      respond: ({ url }) => {
        const params = new URL(url, "http://localhost").searchParams;
        const offset = Number(params.get("offset"));
        if (offset === 20) total = 0;
        return {
          customers: offset >= total ? [] : [kioscoOne],
          total,
          limit: Number(params.get("limit")),
          offset,
        };
      },
    });
    renderAt("/customers");
    await screen.findByText("1–20 de 21");

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));

    expect(await screen.findByText("No hay clientes para mostrar.")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Paginación" })).not.toBeInTheDocument();
  });

  it("never offers archive controls or archived customers to sellers", async () => {
    const fetchMock = stubAs(sellerUser);
    renderAt("/customers");
    const row = await screen.findByRole("row", { name: /KIOSCO ONE/ });

    expect(screen.queryByLabelText("Estado")).not.toBeInTheDocument();
    expect(within(row).queryByRole("button", { name: "Archivar" })).not.toBeInTheDocument();
    expect(listRequests(fetchMock).every((params) => !params.has("status"))).toBe(true);
  });
});

describe("Clientes archive (admins)", () => {
  it("filters by status and marks archived customers", async () => {
    const fetchMock = stubAs(adminUser, [], listRoute([kioscoOne, almacenViejo]));
    renderAt("/customers");
    await screen.findByRole("row", { name: /KIOSCO ONE/ });

    fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "archived" } });
    await waitFor(() => expect(listRequests(fetchMock).at(-1)?.get("status")).toBe("archived"));
    fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "all" } });
    await waitFor(() => expect(listRequests(fetchMock).at(-1)?.get("status")).toBe("all"));

    const row = await screen.findByRole("row", { name: /ALMACEN VIEJO/ });
    expect(within(row).getByText("Archivado")).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Restaurar" })).toBeInTheDocument();
  });

  it("archives and restores after confirming", async () => {
    const fetchMock = stubAs(
      adminUser,
      [
        {
          method: "POST",
          path: "/customers/7/archive",
          body: { ...kioscoOne, archivedAt: "2026-12-30T12:00:00.000Z" },
        },
        {
          method: "POST",
          path: "/customers/9/restore",
          body: { ...almacenViejo, archivedAt: null },
        },
      ],
      listRoute([kioscoOne, almacenViejo]),
    );
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderAt("/customers");
    const kiosco = await screen.findByRole("row", { name: /KIOSCO ONE/ });

    fireEvent.click(within(kiosco).getByRole("button", { name: "Archivar" }));
    await waitFor(() => expect(requestedUrls(fetchMock)).toContain("/api/customers/7/archive"));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("KIOSCO ONE"));

    const almacen = await screen.findByRole("row", { name: /ALMACEN VIEJO/ });
    await waitFor(() =>
      expect(within(almacen).getByRole("button", { name: "Restaurar" })).toBeEnabled(),
    );
    fireEvent.click(within(almacen).getByRole("button", { name: "Restaurar" }));
    await waitFor(() => expect(requestedUrls(fetchMock)).toContain("/api/customers/9/restore"));
    // The list reloads after each action.
    await waitFor(() => expect(listRequests(fetchMock)).toHaveLength(3));
  });

  it("goes back one page after archiving the only customer of the last page", async () => {
    const fetchMock = stubAs(
      adminUser,
      [{ method: "POST", path: "/customers/7/archive", body: kioscoOne }],
      listRoute([kioscoOne], 21),
    );
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderAt("/customers");
    await screen.findByText("1–20 de 21");
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    await screen.findByText("21–21 de 21");

    fireEvent.click(
      within(screen.getByRole("row", { name: /KIOSCO ONE/ })).getByRole("button", {
        name: "Archivar",
      }),
    );

    await waitFor(() =>
      expect(listRequests(fetchMock).map((params) => params.get("offset"))).toEqual([
        "0",
        "20",
        "0",
      ]),
    );
  });

  it("explains a failed archive and lets the admin try again without reloading", async () => {
    const fetchMock = stubAs(adminUser, [
      {
        method: "POST",
        path: "/customers/7/archive",
        status: 403,
        body: { error: { code: "FORBIDDEN", message: "Forbidden" } },
      },
    ]);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderAt("/customers");
    const row = await screen.findByRole("row", { name: /KIOSCO ONE/ });

    fireEvent.click(within(row).getByRole("button", { name: "Archivar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No tenés permiso para realizar esta acción.",
    );
    await waitFor(() =>
      expect(within(row).getByRole("button", { name: "Archivar" })).toBeEnabled(),
    );
    expect(requestedUrls(fetchMock)).toContain("/api/customers/7/archive");
    expect(listRequests(fetchMock)).toHaveLength(1);
  });

  it("explains a failed restore and lets the admin try again without reloading", async () => {
    const fetchMock = stubAs(
      adminUser,
      [
        {
          method: "POST",
          path: "/customers/9/restore",
          status: 404,
          body: { error: { code: "NOT_FOUND", message: "Customer not found" } },
        },
      ],
      listRoute([almacenViejo]),
    );
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderAt("/customers");
    const row = await screen.findByRole("row", { name: /ALMACEN VIEJO/ });

    fireEvent.click(within(row).getByRole("button", { name: "Restaurar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se encontró el cliente. Puede que haya sido archivado.",
    );
    await waitFor(() =>
      expect(within(row).getByRole("button", { name: "Restaurar" })).toBeEnabled(),
    );
    expect(requestedUrls(fetchMock)).toContain("/api/customers/9/restore");
    expect(listRequests(fetchMock)).toHaveLength(1);
  });

  it("does nothing when the archive is not confirmed", async () => {
    const fetchMock = stubAs(adminUser);
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderAt("/customers");
    const row = await screen.findByRole("row", { name: /KIOSCO ONE/ });

    fireEvent.click(within(row).getByRole("button", { name: "Archivar" }));

    expect(requestedUrls(fetchMock)).not.toContain("/api/customers/7/archive");
  });
});

describe("Clientes form", () => {
  it("creates a customer with trimmed fields and a locality", async () => {
    const fetchMock = stubAs(sellerUser, [
      { method: "POST", path: "/customers", status: 201, body: { ...kioscoOne, id: 30 } },
    ]);
    const router = renderAt("/customers");
    await screen.findByRole("row", { name: /KIOSCO ONE/ });

    fireEvent.click(screen.getByRole("link", { name: "Nuevo cliente" }));
    expect(await screen.findByRole("heading", { name: "Nuevo cliente" })).toBeInTheDocument();
    const locality = screen.getByLabelText("Localidad");
    await waitFor(() =>
      expect(within(locality).getByRole("option", { name: "RESISTENCIA" })).toBeInTheDocument(),
    );
    expect(locality).toHaveValue("");
    expect(within(locality).getByRole("option", { name: "Sin localidad" })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "  KIOSCO NUEVO " } });
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: " 3624 " } });
    fireEvent.change(locality, { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/customers"));
    expect(bodyOf(fetchMock, "POST")).toEqual({
      name: "KIOSCO NUEVO",
      address: null,
      phone: "3624",
      localityId: 2,
      notes: null,
    });
  });

  it("requires a name before sending", async () => {
    const fetchMock = stubAs(sellerUser);
    renderAt("/customers/new");
    await screen.findByRole("heading", { name: "Nuevo cliente" });

    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Crear" }));

    expect(await screen.findByText("Ingresá el nombre del cliente.")).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre")).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
  });

  it("shows validation errors next to their fields", async () => {
    stubAs(sellerUser, [
      {
        method: "POST",
        path: "/customers",
        status: 400,
        body: {
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid request",
            details: [
              { path: "localityId", message: "Unknown locality" },
              { path: "phone", message: "Too big" },
            ],
          },
        },
      },
    ]);
    renderAt("/customers/new");
    await screen.findByRole("option", { name: "BARRANQUERAS" });

    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "KIOSCO" } });
    fireEvent.change(screen.getByLabelText("Localidad"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear" }));

    expect(await screen.findByText("La localidad elegida no existe.")).toBeInTheDocument();
    expect(screen.getByLabelText("Localidad")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Teléfono")).toHaveAccessibleDescription(
      "El teléfono puede tener hasta 50 caracteres.",
    );
    expect(screen.getByLabelText("Nombre")).not.toHaveAttribute("aria-invalid", "true");
  });

  it("edits a customer and clears optional fields", async () => {
    const fetchMock = stubAs(sellerUser, [
      { path: "/customers/7", body: kioscoOne },
      {
        method: "PATCH",
        path: "/customers/7",
        respond: ({ body }) => ({ ...kioscoOne, ...(body as object) }),
      },
    ]);
    const router = renderAt("/customers/7/edit");

    expect(await screen.findByRole("heading", { name: "Editar KIOSCO ONE" })).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre")).toHaveValue("KIOSCO ONE");
    expect(screen.getByLabelText("Notas")).toHaveValue("Abre a las 8");
    await waitFor(() => expect(screen.getByLabelText("Localidad")).toHaveValue("1"));

    fireEvent.change(screen.getByLabelText("Dirección"), { target: { value: "CALLE 2 " } });
    fireEvent.change(screen.getByLabelText("Notas"), { target: { value: "  " } });
    fireEvent.change(screen.getByLabelText("Localidad"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/customers"));
    expect(bodyOf(fetchMock, "PATCH")).toEqual({
      name: "KIOSCO ONE",
      address: "CALLE 2",
      phone: "3624111111",
      localityId: null,
      notes: null,
    });
  });

  it("explains a customer that cannot be found", async () => {
    stubAs(sellerUser, [
      {
        path: "/customers/9",
        status: 404,
        body: { error: { code: "NOT_FOUND", message: "Customer not found" } },
      },
    ]);
    renderAt("/customers/9/edit");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se encontró el cliente. Puede que haya sido archivado.",
    );
    expect(screen.queryByLabelText("Nombre")).not.toBeInTheDocument();
  });
});
