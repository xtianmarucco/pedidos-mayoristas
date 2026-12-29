import { describe, expect, it } from "vitest";
import { DEFAULT_PORT, parsePort } from "./config.js";

describe("parsePort", () => {
  it("falls back to the default port when unset or blank", () => {
    expect(parsePort(undefined)).toBe(DEFAULT_PORT);
    expect(parsePort("  ")).toBe(DEFAULT_PORT);
  });

  it("parses a valid port", () => {
    expect(parsePort("8080")).toBe(8080);
    expect(parsePort(" 65535 ")).toBe(65535);
  });

  it.each(["abc", "0", "-1", "65536", "3000.5", "1e3", "80abc"])(
    "rejects invalid port %j",
    (value) => {
      expect(() => parsePort(value)).toThrow(/Invalid PORT/);
    },
  );
});
