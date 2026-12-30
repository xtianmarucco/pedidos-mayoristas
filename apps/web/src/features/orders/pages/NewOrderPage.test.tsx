import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { stubApi, type StubRoute } from "../../../test/fetch-stub";
import {
  kioscoOne,
  kioscoSol,
  order,
  paymentMethods,
  products,
  sessionRoute,
} from "../../../test/fixtures";
import { routes } from "../../../routes";

const catalog = {
  priceList: { id: 1, name: "Mayorista Diciembre 2026", validFrom: "2026-12-01T00:00:00.000Z" },
  products,
};

function readRoutes(extra: StubRoute[] = []): StubRoute[] {
  return [
    sessionRoute(),
    ...extra,
    {
      path: /^\/customers(\?|$)/,
      respond: ({ url }) => ({
        customers: url.includes("q=kiosco") ? [kioscoOne, kioscoSol] : [],
      }),
    },
    { path: "/products", body: catalog },
    { path: "/payment-methods", body: { paymentMethods } },
    { path: "/orders/1", body: order },
  ];
}

/** Renders the builder and waits for the session check to show it. */
async function renderBuilder() {
  const router = createMemoryRouter(routes, { initialEntries: ["/orders/new"] });
  render(<RouterProvider router={router} />);
  await screen.findByLabelText("Buscar cliente");
  return router;
}

async function pickCustomerAndProducts() {
  fireEvent.change(screen.getByLabelText("Buscar cliente"), { target: { value: "kiosco" } });
  fireEvent.click(await screen.findByRole("button", { name: /KIOSCO ONE/ }));

  await screen.findByRole("group", { name: "PALITOS" });
  const addBombon = screen.getByRole("button", { name: "Sumar una unidad de PALITO BOMBON" });
  fireEvent.click(addBombon);
  fireEvent.click(addBombon);
  fireEvent.change(screen.getByLabelText("Cantidad de POTE 1 KG"), { target: { value: "1" } });
  expect(screen.getByTestId("draft-footer")).toHaveTextContent("3 unidades");
  expect(screen.getByTestId("draft-footer")).toHaveTextContent("$44.000,00");

  fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
  await screen.findByLabelText("Método de pago");
}

type FetchMock = ReturnType<typeof stubApi>;

/** Answers the first `POST` with `first()`; every other request reaches the stubbed routes. */
function interceptFirstPost(fetchMock: FetchMock, first: () => Promise<Response>): FetchMock {
  const routed = fetchMock.getMockImplementation()!;
  let intercepted = false;
  fetchMock.mockImplementation(async (input, init) => {
    if (init?.method === "POST" && !intercepted) {
      intercepted = true;
      return first();
    }
    return routed(input, init);
  });
  return fetchMock;
}

/** The first `POST` fails like a dropped connection (the server may have saved the order). */
function failFirstPost(fetchMock: FetchMock): FetchMock {
  return interceptFirstPost(fetchMock, () => Promise.reject(new TypeError("Failed to fetch")));
}

function postedIdempotencyKeys(fetchMock: FetchMock): Array<string | undefined> {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method === "POST")
    .map(([, init]) => (init?.headers as Record<string, string> | undefined)?.["Idempotency-Key"]);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("NewOrderPage", () => {
  it("builds an order in three steps and opens it after confirming", async () => {
    const fetchMock = stubApi(
      readRoutes([{ method: "POST", path: "/orders", status: 201, body: order }]),
    );
    const router = await renderBuilder();

    expect(screen.getByRole("list", { name: "Pasos del pedido" })).toBeInTheDocument();
    await pickCustomerAndProducts();
    expect(screen.getByText("KIOSCO ONE")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Método de pago"), { target: { value: "2" } });
    const applyCash = screen.getByLabelText("Aplicar precio contado");
    expect(applyCash).not.toBeChecked();
    expect(screen.getByTestId("order-total")).toHaveTextContent("$44.000,00");

    fireEvent.click(applyCash);
    expect(applyCash).toBeChecked();
    // Cash prices: 11.000 -> 10.000 and 22.000 -> 20.000.
    expect(screen.getByTestId("order-total")).toHaveTextContent("$40.000,00");

    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));

    expect(await screen.findByRole("heading", { name: "Pedido N° 3261" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/orders/1");
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      customerId: kioscoOne.id,
      paymentMethodId: 2,
      priceMode: "CASH",
      items: [
        { productId: 11, quantity: 2 },
        { productId: 21, quantity: 1 },
      ],
    });
  });

  it("defaults to cash prices for a cash payment method and omits priceMode", async () => {
    const fetchMock = stubApi(
      readRoutes([{ method: "POST", path: "/orders", status: 201, body: order }]),
    );
    await renderBuilder();
    await pickCustomerAndProducts();

    fireEvent.change(screen.getByLabelText("Método de pago"), { target: { value: "1" } });
    expect(screen.getByLabelText("Aplicar precio contado")).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));

    await screen.findByRole("heading", { name: "Pedido N° 3261" });
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).not.toHaveProperty("priceMode");
  });

  it("shows business errors from the API and lets the user retry", async () => {
    stubApi(
      readRoutes([
        {
          method: "POST",
          path: "/orders",
          status: 422,
          body: { error: { code: "CUSTOMER_UNAVAILABLE", message: "Customer 7 is archived" } },
        },
      ]),
    );
    await renderBuilder();
    await pickCustomerAndProducts();

    fireEvent.change(screen.getByLabelText("Método de pago"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "El cliente no existe o fue archivado.",
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Confirmar pedido" })).toBeEnabled(),
    );
  });

  it("retries a confirmation lost to the network with the same idempotency key", async () => {
    const fetchMock = failFirstPost(
      stubApi(readRoutes([{ method: "POST", path: "/orders", status: 201, body: order }])),
    );
    const router = await renderBuilder();
    await pickCustomerAndProducts();
    fireEvent.change(screen.getByLabelText("Método de pago"), { target: { value: "2" } });

    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No pudimos confirmar si el pedido se guardó. Reintentá: no se va a duplicar.",
    );
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar pedido" }));

    expect(await screen.findByRole("heading", { name: "Pedido N° 3261" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/orders/1");
    const keys = postedIdempotencyKeys(fetchMock);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[1]).toBe(keys[0]);
  });

  it("retries with the same idempotency key when the confirmation answer is unreadable", async () => {
    // The server saved the order but the 2xx body failed validation (e.g. mangled by a proxy).
    const fetchMock = interceptFirstPost(
      stubApi(readRoutes([{ method: "POST", path: "/orders", status: 200, body: order }])),
      async () => Response.json({ unexpected: true }, { status: 201 }),
    );
    const router = await renderBuilder();
    await pickCustomerAndProducts();
    fireEvent.change(screen.getByLabelText("Método de pago"), { target: { value: "2" } });

    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No pudimos confirmar si el pedido se guardó. Reintentá: no se va a duplicar.",
    );
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar pedido" }));

    expect(await screen.findByRole("heading", { name: "Pedido N° 3261" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/orders/1");
    const keys = postedIdempotencyKeys(fetchMock);
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });

  it("uses a new idempotency key when the draft changes after a failure", async () => {
    const fetchMock = failFirstPost(
      stubApi(readRoutes([{ method: "POST", path: "/orders", status: 201, body: order }])),
    );
    await renderBuilder();
    await pickCustomerAndProducts();
    fireEvent.change(screen.getByLabelText("Método de pago"), { target: { value: "2" } });

    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));
    await screen.findByRole("alert");
    fireEvent.change(screen.getByLabelText("Observación"), { target: { value: "Otro pedido" } });
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar pedido" }));

    await screen.findByRole("heading", { name: "Pedido N° 3261" });
    const keys = postedIdempotencyKeys(fetchMock);
    expect(keys).toHaveLength(2);
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("asks to confirm again with a new key when the API rejects a reused key", async () => {
    const fetchMock = interceptFirstPost(
      stubApi(readRoutes([{ method: "POST", path: "/orders", status: 201, body: order }])),
      async () =>
        Response.json(
          { error: { code: "IDEMPOTENCY_KEY_REUSED", message: "Key reused" } },
          { status: 422 },
        ),
    );
    await renderBuilder();
    await pickCustomerAndProducts();
    fireEvent.change(screen.getByLabelText("Método de pago"), { target: { value: "2" } });

    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Este pedido ya se había enviado con otros datos. Revisalo y confirmá de nuevo.",
    );
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar pedido" }));

    await screen.findByRole("heading", { name: "Pedido N° 3261" });
    const keys = postedIdempotencyKeys(fetchMock);
    expect(keys).toHaveLength(2);
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("lets the user change the selected customer", async () => {
    stubApi(readRoutes());
    await renderBuilder();

    fireEvent.change(screen.getByLabelText("Buscar cliente"), { target: { value: "kiosco" } });
    fireEvent.click(await screen.findByRole("button", { name: /KIOSCO ONE/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Cambiar cliente" }));

    expect(screen.getByLabelText("Buscar cliente")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: /KIOSCO EL SOL/ }));
    expect(await screen.findByText("KIOSCO EL SOL")).toBeInTheDocument();
  });
});
