/**
 * Session helpers for HTTP tests: every route except `/health` and `/auth/login` needs a session,
 * so route tests log in first and send the session cookie with their requests.
 */
import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";

import type { UserRole } from "@pedidos/shared";
import request from "supertest";

import { SESSION_COOKIE_NAME } from "../auth/infrastructure/session-cookie.js";
import { FakePasswordHasher, type InMemoryUserStore } from "./in-memory.js";

type HttpHandler = (req: IncomingMessage, res: ServerResponse) => void;

/** Logs in through `POST /auth/login` and returns the `Cookie` header value carrying the session. */
export async function logIn(app: HttpHandler, email: string, password: string): Promise<string> {
  const response = await request(app).post("/auth/login").send({ email, password });
  const setCookie = ([] as string[]).concat(response.headers["set-cookie"] ?? []);
  const cookie = setCookie.find((value) => value.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (response.status !== 200 || !cookie) {
    throw new Error(`Login as ${email} failed with ${response.status}`);
  }
  return cookie.split(";")[0]!;
}

/** Wraps `app` so every request that carries no `Cookie` header sends `cookie`. */
export function withSessionCookie(app: HttpHandler, cookie: string): RequestListener {
  return (req, res) => {
    req.headers.cookie ??= cookie;
    app(req, res);
  };
}

/**
 * Adds an active user (a seller unless `role` says otherwise) to the in-memory store, logs in and
 * returns `app` wrapped so every request runs with that session.
 */
export async function signedIn(
  app: HttpHandler,
  store: InMemoryUserStore,
  { name = "Test Seller", role = "SELLER" }: { name?: string; role?: UserRole } = {},
): Promise<RequestListener> {
  const email = `signed-in-${store.users.length + 1}@example.com`;
  const password = "signed-in-password";
  await store.addUser({
    email,
    name,
    role,
    passwordHash: await new FakePasswordHasher().hash(password),
    mustChangePassword: false,
  });
  return withSessionCookie(app, await logIn(app, email, password));
}
