import type { OrderResponse } from "@pedidos/shared";
import { useCallback, useRef, useState } from "react";

import { ApiError, describeApiError } from "../../../shared/api/client";
import { loadBusinessProfile } from "../../business-profile/api";
import { getOrder } from "../api";
import { downloadReceipt } from "./download-receipt";

export const RECEIPT_ERROR_MESSAGE = "No se pudo generar el recibo PDF. Intentá de nuevo.";

export interface ReceiptDownload {
  /** Downloads the receipt of a loaded order, or of the order with this id (fetched first). */
  readonly download: (target: OrderResponse | number) => Promise<void>;
  /** Id of the order whose receipt is being generated, `null` when idle. */
  readonly pendingOrderId: number | null;
  /** Spanish message of the last failure, cleared on the next attempt. */
  readonly error: string | null;
  /** Id of the order whose download failed with `error`, so a page shows it only for that order. */
  readonly errorOrderId: number | null;
}

/** Receipt download state for containers; one download at a time. */
export function useReceiptDownload(): ReceiptDownload {
  const [pendingOrderId, setPendingOrderId] = useState<number | null>(null);
  const [failure, setFailure] = useState<{ orderId: number; message: string } | null>(null);
  const busy = useRef(false);

  const download = useCallback(async (target: OrderResponse | number) => {
    if (busy.current) return;
    busy.current = true;
    const orderId = typeof target === "number" ? target : target.id;
    setPendingOrderId(orderId);
    setFailure(null);
    try {
      const [order, profile] = await Promise.all([
        typeof target === "number" ? getOrder(target) : target,
        loadBusinessProfile(),
      ]);
      await downloadReceipt(order, profile);
    } catch (error) {
      const message = error instanceof ApiError ? describeApiError(error) : RECEIPT_ERROR_MESSAGE;
      setFailure({ orderId, message });
    } finally {
      busy.current = false;
      setPendingOrderId(null);
    }
  }, []);

  return {
    download,
    pendingOrderId,
    error: failure?.message ?? null,
    errorOrderId: failure?.orderId ?? null,
  };
}
