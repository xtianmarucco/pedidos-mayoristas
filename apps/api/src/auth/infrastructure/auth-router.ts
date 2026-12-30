import { type Request, Router } from "express";
import {
  type AuthUserResponse,
  changePasswordRequestSchema,
  loginRequestSchema,
} from "@pedidos/shared";

import { parseRequest } from "../../common/http/validation.js";
import type { ChangePassword } from "../application/change-password.js";
import type { Login } from "../application/login.js";
import type { Logout } from "../application/sessions.js";
import type { AuthenticatedUser } from "../domain/authenticated-user.js";
import { clearSessionCookie, setSessionCookie } from "./session-cookie.js";
import { requiredSession, requireSession } from "./session-middleware.js";

export interface AuthUseCases {
  readonly login: Login;
  readonly logout: Logout;
  readonly changePassword: ChangePassword;
}

export function authRouter(
  { login, logout, changePassword }: AuthUseCases,
  secureCookies: boolean,
): Router {
  const router = Router();

  router.post("/login", async (req, res) => {
    const { email, password } = parseRequest(loginRequestSchema, req.body);
    const result = await login.execute({ email, password, clientIp: clientIp(req) });
    setSessionCookie(res, result.token, result.expiresAt, secureCookies);
    res.json(toAuthUserResponse(result.user));
  });

  router.post("/logout", requireSession, async (_req, res) => {
    await logout.execute(requiredSession(res).tokenHash);
    clearSessionCookie(res, secureCookies);
    res.status(204).end();
  });

  router.get("/me", requireSession, (_req, res) => {
    res.json(toAuthUserResponse(requiredSession(res).user));
  });

  router.post("/change-password", requireSession, async (req, res) => {
    const { user, tokenHash } = requiredSession(res);
    const input = parseRequest(changePasswordRequestSchema, req.body);
    const updated = await changePassword.execute({
      userId: user.id,
      currentTokenHash: tokenHash,
      clientIp: clientIp(req),
      ...input,
    });
    res.json(toAuthUserResponse(updated));
  });

  return router;
}

/** Client address resolved through the trusted proxies (`trust proxy`). */
function clientIp(req: Request): string {
  return req.ip ?? "unknown";
}

function toAuthUserResponse(user: AuthenticatedUser): AuthUserResponse {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
}
