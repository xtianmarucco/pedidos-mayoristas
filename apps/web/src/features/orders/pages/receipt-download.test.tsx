import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { routes } from "../../../routes";
import { stubApi } from "../../../test/fetch-stub";
import { order, orderSummary, sessionRoute } from "../../../test/fixtures";
import { gridoBarranqueras } from "../../../test/receipt-3260";
import { resetBusinessProfileCache } from "../../business-profile/api";
import { renderReceiptPdf } from "../receipt/render-receipt";

// The download service loads this module with a dynamic `import()`; the mock replaces it there.
vi.mock("../receipt/render-receipt", () => ({
  renderReceiptPdf: vi.fn(async () => new Blob(["%PDF-1.3"], { type: "application/pdf" })),
}));

const apiRoutes = [
  sessionRoute(),
  { path: "/orders", body: { orders: [orderSummary], limit: 50, offset: 0 } },
  { path: "/orders/1", body: order },
  { path: "/business-profile", body: gridoBarranqueras },
];

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  // A subclass keeps `new URL()` working for the router while faking the blob URL statics.
  vi.stubGlobal(
    "URL",
    Object.assign(class extends URL {}, {
      createObjectURL: vi.fn(() => "blob:x"),
      revokeObjectURL: vi.fn(),
    }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(() => {
  resetBusinessProfileCache();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.mocked(renderReceiptPdf).mockClear();
});

describe("receipt download", () => {
  it("downloads the receipt from the order detail page", async () => {
    stubApi(apiRoutes);
    renderAt("/orders/1");

    fireEvent.click(await screen.findByRole("button", { name: "Descargar PDF" }));

    await waitFor(() =>
      expect(renderReceiptPdf).toHaveBeenCalledWith(order, gridoBarranqueras, null),
    );
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("button", { name: "Descargar PDF" })).toBeEnabled();
  });

  it("shows a Spanish error when the PDF cannot be generated", async () => {
    stubApi(apiRoutes);
    vi.mocked(renderReceiptPdf).mockRejectedValueOnce(new Error("boom"));
    renderAt("/orders/1");

    fireEvent.click(await screen.findByRole("button", { name: "Descargar PDF" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudo generar el recibo PDF. Intentá de nuevo.",
    );
  });

  it("does not show the previous order's download error after navigating to another order", async () => {
    const otherOrder = { ...order, id: 2, number: 3262 };
    stubApi([...apiRoutes, { path: "/orders/2", body: otherOrder }]);
    vi.mocked(renderReceiptPdf).mockRejectedValueOnce(new Error("boom"));
    const router = renderAt("/orders/1");

    fireEvent.click(await screen.findByRole("button", { name: "Descargar PDF" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo generar el recibo PDF.");

    await act(() => router.navigate("/orders/2"));

    expect((await screen.findAllByText(/3262/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("explains a missing business profile", async () => {
    stubApi(apiRoutes.slice(0, 3));
    renderAt("/orders/1");

    fireEvent.click(await screen.findByRole("button", { name: "Descargar PDF" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se encontró el recurso solicitado.",
    );
    expect(renderReceiptPdf).not.toHaveBeenCalled();
  });

  it("loads the full order to download a receipt from the list", async () => {
    const fetchMock = stubApi(apiRoutes);
    renderAt("/orders");

    fireEvent.click(await screen.findByRole("button", { name: "Descargar PDF del pedido 3261" }));

    await waitFor(() =>
      expect(renderReceiptPdf).toHaveBeenCalledWith(order, gridoBarranqueras, null),
    );
    expect(fetchMock).toHaveBeenCalledWith("/api/orders/1", expect.anything());
  });
});
