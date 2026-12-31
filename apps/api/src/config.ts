export const DEFAULT_PORT = 3000;

const MAX_PORT = 65535;

/**
 * Parses the PORT environment variable, failing fast on anything that is not a TCP port.
 */
export function parsePort(value: string | undefined): number {
  const trimmed = value?.trim();
  if (!trimmed) return DEFAULT_PORT;

  const port = /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
  if (!Number.isInteger(port) || port < 1 || port > MAX_PORT) {
    throw new Error(`Invalid PORT "${value}": expected an integer between 1 and ${MAX_PORT}`);
  }
  return port;
}

/** Production chain: Traefik -> nginx (web) -> API. */
export const DEFAULT_TRUST_PROXY_HOPS = 2;

/**
 * `TRUST_PROXY`: how many reverse proxies in front of the API to trust for `X-Forwarded-For`, so
 * the login rate limit sees the real client IP. The API is reachable only through them.
 */
export function parseTrustProxy(value: string | undefined): number {
  const trimmed = value?.trim();
  if (!trimmed) return DEFAULT_TRUST_PROXY_HOPS;
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Invalid TRUST_PROXY "${value}": expected a number of proxy hops`);
  }
  return Number(trimmed);
}
