import { afterEach, describe, expect, it, vi } from "vitest";

import { stubApi } from "../../test/fetch-stub";
import { gridoBarranqueras } from "../../test/receipt-3260";
import { loadBusinessProfile, resetBusinessProfileCache } from "./api";

afterEach(() => {
  resetBusinessProfileCache();
  vi.unstubAllGlobals();
});

describe("loadBusinessProfile", () => {
  it("fetches the profile once per session", async () => {
    const fetchMock = stubApi([{ path: "/business-profile", body: gridoBarranqueras }]);

    expect(await loadBusinessProfile()).toEqual(gridoBarranqueras);
    expect(await loadBusinessProfile()).toEqual(gridoBarranqueras);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries after a failure instead of caching it", async () => {
    stubApi([]);
    await expect(loadBusinessProfile()).rejects.toMatchObject({ code: "NOT_FOUND" });

    stubApi([{ path: "/business-profile", body: gridoBarranqueras }]);
    expect(await loadBusinessProfile()).toEqual(gridoBarranqueras);
  });
});
