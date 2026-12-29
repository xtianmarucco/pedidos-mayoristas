import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { order } from "../../../test/fixtures";
import { gridoBarranqueras } from "../../../test/receipt-3260";
import { loadBusinessProfile } from "../../business-profile/api";
import { downloadReceipt } from "./download-receipt";
import { RECEIPT_ERROR_MESSAGE, useReceiptDownload } from "./use-receipt-download";

vi.mock("../../business-profile/api", () => ({ loadBusinessProfile: vi.fn() }));
vi.mock("./download-receipt", () => ({ downloadReceipt: vi.fn() }));

afterEach(() => {
  vi.resetAllMocks();
});

describe("useReceiptDownload", () => {
  it("ignores a second download while one is being generated", async () => {
    let finish: () => void = () => {};
    vi.mocked(loadBusinessProfile).mockResolvedValue(gridoBarranqueras);
    vi.mocked(downloadReceipt).mockImplementation(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    const { result } = renderHook(() => useReceiptDownload());

    let first: Promise<void> = Promise.resolve();
    let second: Promise<void> = Promise.resolve();
    act(() => {
      first = result.current.download(order);
      second = result.current.download({ ...order, id: 2 });
    });
    await act(() => second);

    expect(result.current.pendingOrderId).toBe(order.id);
    await vi.waitFor(() => expect(downloadReceipt).toHaveBeenCalledTimes(1));

    await act(async () => {
      finish();
      await first;
    });
    expect(result.current.pendingOrderId).toBeNull();
    expect(downloadReceipt).toHaveBeenCalledWith(order, gridoBarranqueras);

    // Once idle, the next download runs again.
    vi.mocked(downloadReceipt).mockResolvedValue();
    await act(() => result.current.download(order));
    expect(downloadReceipt).toHaveBeenCalledTimes(2);
  });

  it("remembers which order the last failure belongs to and clears it on the next attempt", async () => {
    vi.mocked(loadBusinessProfile).mockResolvedValue(gridoBarranqueras);
    vi.mocked(downloadReceipt).mockRejectedValueOnce(new Error("boom"));
    const { result } = renderHook(() => useReceiptDownload());

    await act(() => result.current.download(order));
    expect(result.current.error).toBe(RECEIPT_ERROR_MESSAGE);
    expect(result.current.errorOrderId).toBe(order.id);

    vi.mocked(downloadReceipt).mockResolvedValueOnce();
    await act(() => result.current.download(order));
    expect(result.current.error).toBeNull();
    expect(result.current.errorOrderId).toBeNull();
  });
});
