import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { gridoBarranqueras, receipt3260Order } from "../../../test/receipt-3260";
import { downloadReceipt, REVOKE_DELAY_MS } from "./download-receipt";
import { renderReceiptPdf } from "./render-receipt";

vi.mock("./render-receipt", () => ({
  renderReceiptPdf: vi.fn(async () => new Blob(["%PDF-1.3"], { type: "application/pdf" })),
}));

let clicked: HTMLAnchorElement[];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  clicked = [];
  vi.stubGlobal("URL", {
    ...URL,
    createObjectURL: vi.fn(() => "blob:receipt"),
    revokeObjectURL: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicked.push(this);
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.mocked(renderReceiptPdf).mockClear();
});

describe("downloadReceipt", () => {
  it("renders the receipt with the logo and saves it as recibo-<number>.pdf", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("png", { status: 200 })),
    );

    await downloadReceipt(receipt3260Order, gridoBarranqueras);

    expect(renderReceiptPdf).toHaveBeenCalledWith(
      receipt3260Order,
      gridoBarranqueras,
      expect.stringContaining("grido-logo"),
    );
    expect(clicked).toHaveLength(1);
    expect(clicked[0]?.download).toBe("recibo-3260.pdf");
    expect(clicked[0]?.href).toBe("blob:receipt");
    expect(clicked[0]?.isConnected).toBe(false);

    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(REVOKE_DELAY_MS);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:receipt");
  });

  it("falls back to the text header when the logo cannot be loaded", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404 })),
    );

    await downloadReceipt(receipt3260Order, gridoBarranqueras);

    expect(renderReceiptPdf).toHaveBeenCalledWith(receipt3260Order, gridoBarranqueras, null);
  });

  it("propagates rendering failures without downloading", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("png", { status: 200 })),
    );
    vi.mocked(renderReceiptPdf).mockRejectedValueOnce(new Error("font failed"));

    await expect(downloadReceipt(receipt3260Order, gridoBarranqueras)).rejects.toThrow(
      "font failed",
    );
    expect(clicked).toHaveLength(0);
  });
});
