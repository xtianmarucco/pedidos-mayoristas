import {
  authUserSchema,
  type AuthUserResponse,
  type ChangePasswordRequest,
  type LoginRequest,
} from "@pedidos/shared";
import { z } from "zod";

import { apiRequest } from "../../shared/api/client";

/** `GET /auth/me`: the session user; 401 (an `ApiError`) without a session. */
export function getCurrentUser(signal?: AbortSignal): Promise<AuthUserResponse> {
  return apiRequest("/auth/me", authUserSchema, signal ? { signal } : {});
}

/** `POST /auth/login`: the API sets the httpOnly session cookie. A 401 means wrong credentials. */
export function login(request: LoginRequest): Promise<AuthUserResponse> {
  return apiRequest("/auth/login", authUserSchema, {
    method: "POST",
    body: request,
    expectUnauthorized: true,
  });
}

/** `POST /auth/logout`: ends the session and clears its cookie (204). */
export async function logout(): Promise<void> {
  await apiRequest("/auth/logout", z.undefined(), { method: "POST" });
}

/** `POST /auth/change-password`: answers the user with `mustChangePassword` cleared. */
export function changePassword(request: ChangePasswordRequest): Promise<AuthUserResponse> {
  return apiRequest("/auth/change-password", authUserSchema, { method: "POST", body: request });
}
