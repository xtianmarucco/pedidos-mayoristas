import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { ApiError, apiRequest, describeApiError } from "./client";

const okSchema = z.object({ value: z.number() });

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function stubFetch(impl: (input: string, init?: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn(impl);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiRequest", () => {
  it("calls the API under /api and returns the parsed body", async () => {
    const fetchMock = stubFetch(async () => jsonResponse(200, { value: 1 }));

    await expect(apiRequest("/things?q=a", okSchema)).resolves.toEqual({ value: 1 });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/things?q=a",
      expect.objectContaining({ headers: expect.objectContaining({ Accept: "application/json" }) }),
    );
  });

  it("sends a JSON body", async () => {
    const fetchMock = stubFetch(async () => jsonResponse(201, { value: 2 }));

    await apiRequest("/things", okSchema, { method: "POST", body: { a: 1 } });

    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe('{"a":1}');
    expect(init?.headers).toMatchObject({ "Content-Type": "application/json" });
  });

  it("sends extra request headers", async () => {
    const fetchMock = stubFetch(async () => jsonResponse(201, { value: 2 }));

    await apiRequest("/things", okSchema, {
      method: "POST",
      body: {},
      headers: { "Idempotency-Key": "k-1" },
    });

    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({
      Accept: "application/json",
      "Content-Type": "application/json",
      "Idempotency-Key": "k-1",
    });
  });

  it("maps the error envelope to an ApiError", async () => {
    stubFetch(async () =>
      jsonResponse(422, {
        error: { code: "PRODUCT_UNAVAILABLE", message: "Some products...", details: { ids: [1] } },
      }),
    );

    const error = await apiRequest("/orders", okSchema).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      code: "PRODUCT_UNAVAILABLE",
      message: "Some products...",
      details: { ids: [1] },
    });
  });

  it("maps an error without envelope to HTTP_ERROR", async () => {
    stubFetch(async () => new Response("Bad gateway", { status: 502 }));

    await expect(apiRequest("/x", okSchema)).rejects.toMatchObject({
      status: 502,
      code: "HTTP_ERROR",
    });
  });

  it("maps a network failure to NETWORK_ERROR", async () => {
    stubFetch(async () => {
      throw new TypeError("Failed to fetch");
    });

    await expect(apiRequest("/x", okSchema)).rejects.toMatchObject({
      status: 0,
      code: "NETWORK_ERROR",
    });
  });

  it("rejects a body that does not match the schema with INVALID_RESPONSE", async () => {
    stubFetch(async () => jsonResponse(200, { value: "nope" }));

    await expect(apiRequest("/x", okSchema)).rejects.toMatchObject({
      status: 200,
      code: "INVALID_RESPONSE",
    });
  });

  it("lets aborts propagate untouched", async () => {
    stubFetch(async () => {
      throw new DOMException("Aborted", "AbortError");
    });

    await expect(apiRequest("/x", okSchema)).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("describeApiError", () => {
  it("translates known business codes to Spanish", () => {
    const error = new ApiError(422, "PRODUCT_WITHOUT_PRICE", "Some products have no price");
    expect(describeApiError(error)).toBe(
      "Algunos productos no tienen precio mayorista en la lista vigente.",
    );
  });

  it("summarizes validation errors", () => {
    const error = new ApiError(400, "VALIDATION_ERROR", "Request validation failed");
    expect(describeApiError(error)).toBe(
      "Los datos del pedido no son válidos. Revisá los campos e intentá de nuevo.",
    );
  });

  it("falls back to the server message for unknown codes", () => {
    expect(describeApiError(new ApiError(422, "SOMETHING_NEW", "Something new"))).toBe(
      "No se pudo completar la operación: Something new",
    );
  });

  it("describes unexpected errors generically", () => {
    expect(describeApiError(new Error("boom"))).toBe("Ocurrió un error inesperado.");
  });
});
