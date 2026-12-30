import { Router } from "express";
import {
  createUserRequestSchema,
  idParamsSchema,
  updateUserRequestSchema,
  type UserListResponse,
  type UserResponse,
  type UserWithTemporaryPasswordResponse,
} from "@pedidos/shared";

import { requireRole } from "../../auth/infrastructure/session-middleware.js";
import { parseRequest } from "../../common/http/validation.js";
import type {
  CreateUser,
  ListUsers,
  ResetUserPassword,
  UpdateUser,
  UserWithTemporaryPassword,
} from "../application/manage-users.js";
import type { UserAccount } from "../domain/user-account.js";

export interface UserUseCases {
  readonly listUsers: ListUsers;
  readonly createUser: CreateUser;
  readonly updateUser: UpdateUser;
  readonly resetUserPassword: ResetUserPassword;
}

/** Account administration; admins only, regardless of `AUTH_REQUIRED`. */
export function usersRouter({
  listUsers,
  createUser,
  updateUser,
  resetUserPassword,
}: UserUseCases): Router {
  const router = Router();
  router.use(requireRole("ADMIN"));

  router.get("/", async (_req, res) => {
    const body: UserListResponse = { users: (await listUsers.execute()).map(toUserResponse) };
    res.json(body);
  });

  router.post("/", async (req, res) => {
    const input = parseRequest(createUserRequestSchema, req.body);
    const created = await createUser.execute(input);
    res
      .status(201)
      .location(`/users/${created.user.id}`)
      .json(toTemporaryPasswordResponse(created));
  });

  router.patch("/:id", async (req, res) => {
    const { id } = parseRequest(idParamsSchema, req.params);
    const changes = parseRequest(updateUserRequestSchema, req.body);
    res.json(toUserResponse(await updateUser.execute(id, changes)));
  });

  router.post("/:id/reset-password", async (req, res) => {
    const { id } = parseRequest(idParamsSchema, req.params);
    res.json(toTemporaryPasswordResponse(await resetUserPassword.execute(id)));
  });

  return router;
}

function toUserResponse(user: UserAccount): UserResponse {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    active: user.active,
    mustChangePassword: user.mustChangePassword,
    createdAt: user.createdAt.toISOString(),
  };
}

function toTemporaryPasswordResponse({
  user,
  temporaryPassword,
}: UserWithTemporaryPassword): UserWithTemporaryPasswordResponse {
  return { user: toUserResponse(user), temporaryPassword };
}
