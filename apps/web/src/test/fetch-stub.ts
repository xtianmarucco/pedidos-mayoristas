import { vi } from "vitest";

export interface StubRoute {
  readonly method?: string;
  /** Matched against the path after `/api`, query string included. */
  readonly path: string | RegExp;
  readonly status?: number;
  /** Extra response headers (e.g. `Retry-After`). */
  readonly headers?: Readonly<Record<string, string>>;
  /** Static response body; use `respond` to compute it from the request instead. */
  readonly body?: unknown;
  readonly respond?: (request: { readonly url: string; readonly body: unknown }) => unknown;
}

/**
 * Replaces `fetch` with a tiny router over `routes` (first match wins). Unmatched requests
 * answer 404 with the API error envelope so a missing stub fails loudly.
 */
export function stubApi(routes: ReadonlyArray<StubRoute>) {
  const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const path = url.replace(/^\/api/, "");
    const route = routes.find(
      (candidate) =>
        (candidate.method ?? "GET") === method &&
        (typeof candidate.path === "string" ? candidate.path === path : candidate.path.test(path)),
    );
    if (!route) {
      return json(404, { error: { code: "NOT_FOUND", message: `No stub for ${method} ${url}` } });
    }
    const requestBody: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    const body = route.respond ? route.respond({ url, body: requestBody }) : route.body;
    return json(route.status ?? 200, body, route.headers);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function json(
  status: number,
  body: unknown,
  headers: Readonly<Record<string, string>> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}
