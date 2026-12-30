import { z } from "zod";

import { emailSchema, userRoleSchema } from "../auth/schemas.js";

const userNameSchema = z.string().trim().min(1).max(100);

/**
 * `POST /users` (admin only). The server generates the temporary password and answers it once;
 * the user must change it on the first login.
 */
export const createUserRequestSchema = z.object({
  email: emailSchema,
  name: userNameSchema,
  role: userRoleSchema,
});

/** `PATCH /users/:id` (admin only): `active: false` deactivates and logs the user out. */
export const updateUserRequestSchema = z
  .strictObject({
    name: userNameSchema.optional(),
    role: userRoleSchema.optional(),
    active: z.boolean().optional(),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: "Nothing to update",
  });

/** A user account as admins see it. */
export const userSchema = z.object({
  id: z.number(),
  email: z.string(),
  name: z.string(),
  role: userRoleSchema,
  active: z.boolean(),
  mustChangePassword: z.boolean(),
  createdAt: z.iso.datetime(),
});

export const userListResponseSchema = z.object({ users: z.array(userSchema) });

/** `POST /users` and `POST /users/:id/reset-password`: shown once, never stored in clear. */
export const userWithTemporaryPasswordSchema = z.object({
  user: userSchema,
  temporaryPassword: z.string(),
});

export type CreateUserRequest = z.infer<typeof createUserRequestSchema>;
export type UpdateUserRequest = z.infer<typeof updateUserRequestSchema>;
export type UserResponse = z.infer<typeof userSchema>;
export type UserListResponse = z.infer<typeof userListResponseSchema>;
export type UserWithTemporaryPasswordResponse = z.infer<typeof userWithTemporaryPasswordSchema>;
