import { z } from "zod";

/** Shortest password accepted when one is set or changed. */
export const MIN_PASSWORD_LENGTH = 10;
/** Longest password accepted anywhere: hashing cost must stay bounded. */
export const MAX_PASSWORD_LENGTH = 256;

export const userRoleSchema = z.enum(["ADMIN", "SELLER"]);

/** Emails are compared and stored trimmed and lowercased. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

/** A password as typed at login: any non-empty text within the length limit. */
const typedPasswordSchema = z.string().min(1).max(MAX_PASSWORD_LENGTH);

/** A password being set: long enough, within the length limit. */
export const newPasswordSchema = z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH);

/** `POST /auth/login`. */
export const loginRequestSchema = z.object({
  email: emailSchema,
  password: typedPasswordSchema,
});

/** `POST /auth/change-password`: the new password must differ from the current one. */
export const changePasswordRequestSchema = z
  .object({
    currentPassword: typedPasswordSchema,
    newPassword: newPasswordSchema,
  })
  .refine(({ currentPassword, newPassword }) => currentPassword !== newPassword, {
    path: ["newPassword"],
    message: "The new password must differ from the current one",
  });

/**
 * The logged-in user (`POST /auth/login`, `GET /auth/me`). While `mustChangePassword` is true the
 * API only allows `/auth/me`, `/auth/change-password` and `/auth/logout`.
 */
export const authUserSchema = z.object({
  id: z.number(),
  email: z.string(),
  name: z.string(),
  role: userRoleSchema,
  mustChangePassword: z.boolean(),
});

export type UserRole = z.infer<typeof userRoleSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;
export type AuthUserResponse = z.infer<typeof authUserSchema>;
