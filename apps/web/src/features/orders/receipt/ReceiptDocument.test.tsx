// @vitest-environment node
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";

import { extractPdfText, type PdfTextRun } from "../../../test/pdf-text";
import { gridoBarranqueras, receipt3260Order } from "../../../test/receipt-3260";
import { ReceiptDocument } from "./ReceiptDocument";

const logoPath = fileURLToPath(new URL("./assets/grido-logo.png", import.meta.url));

/** Number of `/Type /Page` objects in a PDF (excluding the `/Pages` tree node). */
function countPages(pdf: Buffer): number {
  return pdf.toString("latin1").match(/\/Type\s*\/Page(?!s)/g)?.length ?? 0;
}

/** A 130-character product name: wraps to three lines in the DETALLE DE PRODUCTOS column. */
const LONG_NAME =
  "HELADO PREMIUM DULCE DE LECHE GRANIZADO CON SALSA DE CHOCOLATE AMARGO Y ALMENDRAS TOSTADAS EN POTE TERMICO FAMILIAR DE TRES LITROS";

/** Receipt 3260 with `count` lines cycling over its products, optionally renamed. */
function orderWithLines(count: number, productName?: (index: number) => string) {
  const items = Array.from({ length: count }, (_, index) => {
    const item = receipt3260Order.items[index % receipt3260Order.items.length]!;
    return { ...item, id: index + 1, productName: productName?.(index) ?? item.productName };
  });
  return { ...receipt3260Order, items };
}

function render(order: typeof receipt3260Order) {
  return renderToBuffer(
    <ReceiptDocument order={order} profile={gridoBarranqueras} logoSrc={logoPath} />,
  );
}

/** Joins wrapped lines back into one string: drops hyphenation breaks and collapses spaces. */
function joinLines(runs: ReadonlyArray<PdfTextRun>): string {
  return runs
    .map((run) => run.text.trim())
    .join(" ")
    .replace(/- /g, "")
    .replace(/\s+/g, " ");
}

/** Left edge of the DETALLE DE PRODUCTOS column: 26pt page margin + 68pt ART. column. */
const DESCRIPTION_LEFT = 26 + 68;

interface PrintedRow {
  readonly code: PdfTextRun;
  /** Wrapped lines of the product name, top to bottom. */
  readonly lines: PdfTextRun[];
}

/**
 * Table rows as drawn: each ART. code run (left of the description column) followed by the runs of
 * its description, which react-pdf draws right after the code.
 */
function printedRows(runs: ReadonlyArray<PdfTextRun>, codes: ReadonlySet<string>): PrintedRow[] {
  const rows: PrintedRow[] = [];
  runs.forEach((run, index) => {
    if (run.x >= DESCRIPTION_LEFT - 10 || !codes.has(run.text)) return;
    const lines: PdfTextRun[] = [];
    for (const next of runs.slice(index + 1)) {
      if (next.page !== run.page || next.x >= DESCRIPTION_LEFT + 248) break;
      lines.push(next);
    }
    rows.push({ code: run, lines });
  });
  return rows;
}

/** All the text of one page, in drawing order. */
function pageText(runs: ReadonlyArray<PdfTextRun>, page: number): string {
  return runs
    .filter((run) => run.page === page)
    .map((run) => run.text)
    .join("");
}

describe("ReceiptDocument", () => {
  it("renders receipt 3260 on a single page", async () => {
    const pdf = await renderToBuffer(
      <ReceiptDocument order={receipt3260Order} profile={gridoBarranqueras} logoSrc={logoPath} />,
    );

    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(countPages(pdf)).toBe(1);
  });

  it("keeps the 12.6pt row pitch of receipt 3260 for one-line rows", async () => {
    const runs = extractPdfText(await render(receipt3260Order));
    const rows = printedRows(
      runs,
      new Set(receipt3260Order.items.map((item) => item.productCode ?? "")),
    );

    expect(rows).toHaveLength(receipt3260Order.items.length);
    // First row baseline as printed before rows could grow (header bottom + 2pt padding).
    expect(rows[0]!.code.y).toBeCloseTo(282.95, 1);
    rows.slice(1).forEach((row, index) => {
      expect(row.lines).toHaveLength(1);
      expect(row.code.y - rows[index]!.code.y).toBeCloseTo(12.6, 1);
      expect(row.lines[0]!.y).toBeCloseTo(row.code.y, 1);
    });
  });

  it("prints the seller below the business address", async () => {
    const withSeller = { ...receipt3260Order, sellerName: "Juan Gomez", createdByUserId: 2 };

    expect(pageText(extractPdfText(await render(withSeller)), 1)).toContain("VENDEDOR: JUAN GOMEZ");
    expect(pageText(extractPdfText(await render(receipt3260Order)), 1)).not.toContain("VENDEDOR");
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

  it("wraps a long product name and pushes the next row below it", async () => {
    const order = orderWithLines(3, (index) =>
      index === 1 ? LONG_NAME : receipt3260Order.items[index]!.productName,
    );
    const runs = extractPdfText(await render(order));

    const rows = printedRows(runs, new Set(order.items.map((item) => item.productCode ?? "")));
    expect(rows).toHaveLength(3);
    const [first, long, next] = rows as [PrintedRow, PrintedRow, PrintedRow];

    expect(first.lines).toHaveLength(1);
    expect(long.lines.length).toBeGreaterThan(1);
    expect(joinLines(long.lines)).toBe(LONG_NAME);
    // Wrapped lines stack downwards and the next row starts a full text line below the last one.
    expect(long.lines[0]!.y).toBeGreaterThan(first.lines[0]!.y + 8.5);
    expect(next.lines[0]!.y - long.lines.at(-1)!.y).toBeGreaterThanOrEqual(8.5);
  });

  it("needs more pages for long product names and never splits a row across pages", async () => {
    const short = await render(orderWithLines(60));
    const long = await render(orderWithLines(60, () => LONG_NAME));

    expect(countPages(long)).toBeGreaterThan(countPages(short));
    const rows = printedRows(extractPdfText(long), new Set(["9206", "32", "16", "18", "9230"]));
    // Every row prints its whole name next to its code (`printedRows` stops at a page break).
    expect(rows.length).toBeGreaterThan(10);
    rows.forEach((row) => expect(joinLines(row.lines)).toBe(LONG_NAME));
  });

  it("repeats the receipt number and column headers on continuation pages", async () => {
    const pdf = await render(orderWithLines(120));
    const runs = extractPdfText(pdf);
    const totalPages = countPages(pdf);

    expect(totalPages).toBeGreaterThan(1);
    expect(pageText(runs, 1)).not.toContain("RECIBO N° 3260 - 28/12/2026");
    expect(pageText(runs, 1)).not.toContain("Página 1");
    for (let page = 2; page <= totalPages; page += 1) {
      const text = pageText(runs, page);
      expect(text).toContain("RECIBO N° 3260 - 28/12/2026");
      expect(text).toContain(`Página ${page} de ${totalPages}`);
      expect(text).toContain("DETALLE DE PRODUCTOS");
    }
  });

  // Visual check helper: `RECEIPT_PREVIEW_PATH=/abs/receipt.pdf pnpm vitest run ReceiptDocument`
  // writes receipt 3260 there and an order with a few long names to `/abs/receipt-long-names.pdf`.
  const previewPath = process.env["RECEIPT_PREVIEW_PATH"];
  it.runIf(previewPath)("writes previews of receipt 3260 and of long product names", async () => {
    await writeFile(previewPath ?? "", await render(receipt3260Order));
    const longNames = orderWithLines(24, (index) =>
      index % 4 === 1
        ? LONG_NAME
        : index % 4 === 3
          ? `${receipt3260Order.items[index % 17]!.productName} - EDICION ESPECIAL DE TEMPORADA`
          : receipt3260Order.items[index % 17]!.productName,
    );
    await writeFile(
      (previewPath ?? "").replace(/\.pdf$/, "") + "-long-names.pdf",
      await render(longNames),
    );
  });
});
