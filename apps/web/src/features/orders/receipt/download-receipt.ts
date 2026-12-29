import type { BusinessProfileResponse, OrderResponse } from "@pedidos/shared";

import logoUrl from "./assets/grido-logo.png";
import { toReceiptViewModel } from "./receipt-view-model";

/**
 * Generates the receipt PDF in the browser and saves it as `recibo-<number>.pdf`. The PDF
 * renderer is loaded on first use so it never weighs on the initial page load.
 */
export async function downloadReceipt(
  order: OrderResponse,
  profile: BusinessProfileResponse,
): Promise<void> {
  const [{ renderReceiptPdf }, logoSrc] = await Promise.all([
    import("./render-receipt"),
    resolveLogo(),
  ]);
  const blob = await renderReceiptPdf(order, profile, logoSrc);
  saveBlob(blob, toReceiptViewModel(order, profile).fileName);
}

/** The bundled logo URL, or `null` (text header) when it cannot be fetched. */
async function resolveLogo(): Promise<string | null> {
  try {
    const response = await fetch(logoUrl);
    return response.ok ? logoUrl : null;
  } catch {
    return null;
  }
}

/**
 * Some browsers (Firefox) cancel a download whose object URL is revoked right after the click, so
 * the URL is released later, as FileSaver.js does.
 */
export const REVOKE_DELAY_MS = 40_000;

function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}
