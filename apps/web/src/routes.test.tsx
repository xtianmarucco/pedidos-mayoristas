import { render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { orderSummary, sessionRoute } from "./test/fixtures";
import { stubApi } from "./test/fetch-stub";
import { routes } from "./routes";

function renderAt(path: string) {
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("app routes", () => {
  it("redirects / to the order builder inside the app shell", async () => {
    stubApi([sessionRoute()]);
    renderAt("/");

    expect(await screen.findByRole("heading", { name: "Nuevo pedido" })).toBeInTheDocument();
    expect(screen.getByText("GRIDO BARRANQUERAS")).toBeInTheDocument();
    const nav = screen.getByRole("navigation");
    expect(within(nav).getByRole("link", { name: "Nuevo pedido" })).toHaveAttribute(
      "href",
      "/orders/new",
    );
    expect(within(nav).getByRole("link", { name: "Pedidos" })).toHaveAttribute("href", "/orders");
  });

  it("loads the order list at /orders", async () => {
    stubApi([
      sessionRoute(),
      { path: "/orders", body: { orders: [orderSummary], limit: 50, offset: 0 } },
    ]);
    renderAt("/orders");

    expect(await screen.findByRole("link", { name: "3261" })).toBeInTheDocument();
    expect(
      within(screen.getByRole("main")).getByRole("link", { name: "Nuevo pedido" }),
    ).toHaveAttribute("href", "/orders/new");
  });

  it("shows API errors on the order list", async () => {
    stubApi([
      sessionRoute(),
      {
        path: "/orders",
        status: 500,
        body: { error: { code: "INTERNAL_ERROR", message: "Unexpected server error" } },
      },
    ]);
    renderAt("/orders");

    expect(await screen.findByRole("alert")).toHaveTextContent("Error interno del servidor");
  });

  it("shows a not-found message for unknown orders", async () => {
    stubApi([sessionRoute()]);
    renderAt("/orders/999");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se encontró el recurso solicitado.",
    );
  });
});
