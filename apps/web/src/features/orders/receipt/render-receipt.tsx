import type { BusinessProfileResponse, OrderResponse } from "@pedidos/shared";
import { pdf } from "@react-pdf/renderer";

import { ReceiptDocument } from "./ReceiptDocument";

/**
 * Renders the receipt PDF. This module pulls in `@react-pdf/renderer`, so it is only ever loaded
 * with a dynamic `import()` (see `download-receipt.ts`) to keep it out of the main bundle.
 */
export function renderReceiptPdf(
  order: OrderResponse,
  profile: BusinessProfileResponse,
  logoSrc: string | null,
): Promise<Blob> {
  return pdf(<ReceiptDocument order={order} profile={profile} logoSrc={logoSrc} />).toBlob();
}
