// @vitest-environment node
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";

import { gridoBarranqueras, receipt3260Order } from "../../../test/receipt-3260";
import { ReceiptDocument } from "./ReceiptDocument";

const logoPath = fileURLToPath(new URL("./assets/grido-logo.png", import.meta.url));

/** Number of `/Type /Page` objects in a PDF (excluding the `/Pages` tree node). */
function countPages(pdf: Buffer): number {
  return pdf.toString("latin1").match(/\/Type\s*\/Page(?!s)/g)?.length ?? 0;
}

describe("ReceiptDocument", () => {
  it("renders receipt 3260 on a single page", async () => {
    const pdf = await renderToBuffer(
      <ReceiptDocument order={receipt3260Order} profile={gridoBarranqueras} logoSrc={logoPath} />,
    );

    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(countPages(pdf)).toBe(1);
  });

  it("renders the text header when the logo is unavailable", async () => {
    const pdf = await renderToBuffer(
      <ReceiptDocument order={receipt3260Order} profile={gridoBarranqueras} logoSrc={null} />,
    );

    expect(countPages(pdf)).toBe(1);
  });

  it("continues long orders on further pages", async () => {
    const items = Array.from({ length: 120 }, (_, index) => ({
      ...receipt3260Order.items[index % receipt3260Order.items.length]!,
      id: index + 1,
    }));
    const pdf = await renderToBuffer(
      <ReceiptDocument
        order={{ ...receipt3260Order, items }}
        profile={gridoBarranqueras}
        logoSrc={logoPath}
      />,
    );

    expect(countPages(pdf)).toBeGreaterThan(1);
  });

  // Visual check helper: `RECEIPT_PREVIEW_PATH=/abs/out.pdf pnpm vitest run ReceiptDocument`.
  const previewPath = process.env["RECEIPT_PREVIEW_PATH"];
  it.runIf(previewPath)("writes a preview of receipt 3260", async () => {
    const pdf = await renderToBuffer(
      <ReceiptDocument order={receipt3260Order} profile={gridoBarranqueras} logoSrc={logoPath} />,
    );
    await writeFile(previewPath ?? "", pdf);
  });
});
