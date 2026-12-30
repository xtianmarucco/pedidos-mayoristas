import { describe, expect, it } from "vitest";
import {
  DEFAULT_PORT,
  DEFAULT_TRUST_PROXY_HOPS,
  parseAuthRequired,
  parsePort,
  parseTrustProxy,
} from "./config.js";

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

describe("parseAuthRequired", () => {
  it("is off unless explicitly enabled", () => {
    expect(parseAuthRequired(undefined)).toBe(false);
    expect(parseAuthRequired(" ")).toBe(false);
    expect(parseAuthRequired("false")).toBe(false);
    expect(parseAuthRequired("TRUE")).toBe(true);
  });

  it.each(["yes", "1", "on"])("rejects ambiguous value %j", (value) => {
    expect(() => parseAuthRequired(value)).toThrow(/Invalid AUTH_REQUIRED/);
  });
});

describe("parseTrustProxy", () => {
  it("defaults to the two production proxies (Traefik -> nginx)", () => {
    expect(parseTrustProxy(undefined)).toBe(DEFAULT_TRUST_PROXY_HOPS);
    expect(DEFAULT_TRUST_PROXY_HOPS).toBe(2);
  });

  it("parses a hop count, 0 included", () => {
    expect(parseTrustProxy("0")).toBe(0);
    expect(parseTrustProxy(" 1 ")).toBe(1);
  });

  it.each(["-1", "abc", "1.5", "true"])("rejects invalid value %j", (value) => {
    expect(() => parseTrustProxy(value)).toThrow(/Invalid TRUST_PROXY/);
  });
});
