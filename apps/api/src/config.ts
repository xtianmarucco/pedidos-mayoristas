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
