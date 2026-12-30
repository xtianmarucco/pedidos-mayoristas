import {
  userListResponseSchema,
  userSchema,
  userWithTemporaryPasswordSchema,
  type CreateUserRequest,
  type UpdateUserRequest,
  type UserResponse,
  type UserWithTemporaryPasswordResponse,
} from "@pedidos/shared";

import { apiRequest } from "../../shared/api/client";

/** `GET /users` (admins only). */
export async function listUsers(signal?: AbortSignal): Promise<UserResponse[]> {
  const { users } = await apiRequest("/users", userListResponseSchema, signal ? { signal } : {});
  return users;
}

/** `POST /users`: answers the server-generated temporary password, shown only once. */
export function createUser(request: CreateUserRequest): Promise<UserWithTemporaryPasswordResponse> {
  return apiRequest("/users", userWithTemporaryPasswordSchema, { method: "POST", body: request });
}

/** `PATCH /users/:id`: name, role, or `active` (deactivating logs the user out). */
export function updateUser(id: number, changes: UpdateUserRequest): Promise<UserResponse> {
  return apiRequest(`/users/${id}`, userSchema, { method: "PATCH", body: changes });
}

/** `POST /users/:id/reset-password`: a new temporary password; the user's sessions end. */
export function resetUserPassword(id: number): Promise<UserWithTemporaryPasswordResponse> {
  return apiRequest(`/users/${id}/reset-password`, userWithTemporaryPasswordSchema, {
    method: "POST",
  });
}
