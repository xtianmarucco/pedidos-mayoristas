import { describe, expect, it } from "vitest";
import { SHARED_PACKAGE_NAME } from "./index.js";

describe("@pedidos/shared", () => {
  it("exposes its package entry point", () => {
    expect(SHARED_PACKAGE_NAME).toBe("@pedidos/shared");
  });
});
