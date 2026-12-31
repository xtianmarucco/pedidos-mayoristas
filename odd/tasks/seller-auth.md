# Feature: seller-auth

## Objective

Sellers log in with their own account, and every order records which seller took it. Replaces the shared nginx basic-auth password added for the first deployment.

## Problem

Today anyone who knows the shared basic-auth password can do everything, and orders do not say who created them. The owner needs per-seller accountability and a way to manage seller accounts.

## Why

Accountability per order (and on the printed receipt), revocable access per person, and a real access gate for an app that holds customer personal data.

## Decisions (owner, 2026-12-30)

- Roles (option C): `ADMIN` creates, edits, deactivates sellers and resets their passwords; `SELLER` creates orders. **Both roles see all orders.**
- Login with **email + password**. No self-signup: accounts are created by an admin.
- Forgotten password: **the admin resets it** to a temporary password; the user must change it on next login. No email sending in this version.
- The **receipt PDF shows the seller** ("VENDEDOR: …").
- The nginx **basic auth is removed** once login exists (single login); the login endpoint gets brute-force protection.

## Scope

- Data: `User` (email unique case-insensitive, name, password hash, role, must-change-password flag, active flag/deactivation, timestamps), server-side `Session` (hashed random token, user, expiry), `Order.createdByUserId` + seller name snapshot. Existing orders keep a null seller.
- API: `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password`; admin-only `GET/POST /users`, `PATCH /users/:id`, `POST /users/:id/reset-password`. Every other route except `/health` and `/auth/login` requires a session; a user flagged must-change-password can only call `/auth/me`, `/auth/change-password` and `/auth/logout`.
- Security: argon2id (or bcrypt if argon2 is impractical) password hashing; `httpOnly`, `SameSite=Lax`, `Secure` (in production) session cookie; CSRF protection for state-changing requests (Origin / Sec-Fetch-Site check); login rate limiting per IP and per email with generic error messages; `trust proxy` configured for Traefik → nginx → API; deactivating a user or resetting the password revokes their sessions.
- Orders record the logged-in seller (snapshot name); list, detail and receipt PDF show it.
- Web: login page, session-aware app shell (user name, role, logout), forced password change screen, admin "Vendedores" page (list, create with temporary password, edit name/role, deactivate/reactivate, reset password), route guards.
- Bootstrap: a CLI command to create the first admin inside the API container (password not echoed nor stored in shell history where avoidable).
- Deployment: remove nginx basic auth and the `BASIC_AUTH_*` variables; README updates (create first admin, seed command with `cd /app/apps/api`, removed basic auth).

Out of scope: email-based recovery, customer portal (V5), audit log of state changes, 2FA.

## Constraints

- Hexagonal / screaming architecture per feature (`apps/api/src/auth`, `apps/api/src/users`); zod schemas in `@pedidos/shared`.
- Code in English, UI in Spanish.
- Test-first where a runnable deterministic test exists.
- Integration tests must not destroy unrelated data in the dev database (the owner tests locally).

## Acceptance criteria

- Without a session every protected API route answers 401 and the web redirects to the login page.
- An admin can create a seller with a temporary password; the seller logs in, is forced to change it, then can create orders; the order, its detail, the list and the PDF show the seller's name.
- A deactivated seller cannot log in and their open sessions stop working immediately.
- Brute-force attempts on `/auth/login` are throttled; error messages never reveal whether the email exists.
- Production stack works behind Traefik/nginx without basic auth, with secure cookies over HTTPS.

## Delivery strategy

`ask-on-risk`. Forecast ~2,000–2,500 authored changed lines across ~7 tasks. Chain strategy chosen by the owner: **stacked-to-main** (2026-12-30, replacing an earlier feature-branch-chain choice). Each PR merges into `main` as soon as it is reviewed.

Because every slice reaches `main` and production on its own, **session enforcement stays off until the last PR**: PR 1 ships the auth endpoints, users admin and seller attribution, but existing routes do not require a session yet (orders created without a session keep a null seller). PR 3 turns enforcement on and removes nginx basic auth in the same change. Between PR 2 and PR 3, production may ask for both basic auth and login; deploy them close together.

| PR  | Branch                       | Base (while open)                      | Tasks |
| --- | ---------------------------- | -------------------------------------- | ----- |
| 1   | `feat/seller-auth-01-api`    | `main`                                 | A1–A4 |
| 2   | `feat/seller-auth-02-web`    | `feat/seller-auth-01-api`, then `main` | A5–A6 |
| 3   | `feat/seller-auth-03-deploy` | `feat/seller-auth-02-web`, then `main` | A7    |

When a PR merges, the next one is rebased onto `main` and retargeted to `main`. The local `feat/seller-auth` branch is no longer used.

## Tasks

- [x] A1 Schema + migration: `User`, `Session`, `Order.createdByUserId` + `sellerName` snapshot
- [x] A2 Auth core API: hashing, sessions, login/logout/me/change-password, `requireAuth` + must-change gate, CSRF check, login rate limit (enforcement on existing routes is wired but switched on only in A7)
- [x] A3 Users admin API (list/create/update/deactivate/reset-password, admin-only) + `create-admin` CLI
- [x] A4 Orders record the seller (API + shared schemas; list/detail expose it)
- [x] A4b Review follow-ups: throttle reservation, dummy-hash retry, atomic password change, admin unlock of the per-email login lockout
- [x] A5 Web: login, session handling, forced password change, logout, route guards
- [x] A6 Web: "Vendedores" admin page + seller in order list/detail/receipt PDF
- [x] A6b Review follow-ups: logout failure handling, unauthorized listeners, stable admin test
- [x] A7 Deploy: require a session on every protected route, remove nginx basic auth and `BASIC_AUTH_*`, secure cookie config, README (first admin, seed `cd`, auth)

## Progress / evidence

| Task | Route     | Commit  | Checks                                                                                                                                                                                                                                                                                                                                                                   | Review  |
| ---- | --------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| A1   | delegated | 99a9661 | RED→GREEN `auth-schema.int.test.ts` (4 failed → 4 passed); typecheck, lint, test, test:int (25 passed), build OK; migration matches schema (empty diff)                                                                                                                                                                                                                  | A1–A4 reviewed together: high (auth), granted, approved and acknowledged (lineage review-b59cb3c94e49dd09) |
| A2   | delegated | cc5bfe9 | RED (6 auth test files failing: missing modules) → GREEN (api 142 unit, shared 71); test:int 27 passed incl. `auth.int.test.ts` with real argon2id; typecheck, lint, build OK. ~1.9k lines (about half tests): exceeds the 400-line heuristic as one coherent auth unit                                                                                                  | A1–A4 reviewed together: high (auth), granted, approved and acknowledged (lineage review-b59cb3c94e49dd09) |
| A3   | delegated | 28b77a9 | RED (`users-router.test.ts` 8 failing: routes missing) → GREEN (api 151 unit, shared 75; shared users schema tests written with the code, no RED); test:int 30 passed incl. `users.int.test.ts`; CLI exercised against the dev DB (create, duplicate email, short password, mismatch; fixture removed) and built `npm run create-admin` boots; typecheck, lint, build OK | A1–A4 reviewed together: high (auth), granted, approved and acknowledged (lineage review-b59cb3c94e49dd09) |
| A4   | delegated | 15bac14 | RED (6 order tests failing) → GREEN (api 155 unit, shared 76); test:int 31 passed incl. seller recorded against the seeded DB; no leftover test users/sessions; typecheck, lint, build OK                                                                                                                                                                                | A1–A4 reviewed together: high (auth), granted, approved and acknowledged (lineage review-b59cb3c94e49dd09) |
| A4b  | delegated | a90e1fc, 7dc483f, bd6297d, cf2e89d | RED→GREEN per fix: parallel login/change-password attempts reached the hasher 6/2 and 7/5 times → 2 and 5; flaky dummy hash kept failing → retried; failed session revocation left the new password → rolled back; admin reset/reactivation left the seller at 429 → 200. api 164 unit; test:int 32 passed incl. Prisma `changePassword` (written after the change, no RED); typecheck, lint, test, build OK | high (auth), granted, approved and acknowledged (lineage review-62728101e395af6c) |
| A5   | delegated | e9eb209 | RED (client 5 + auth flow 11 failing) → GREEN (web 134 passed, 1 skipped); existing route tests now stub `GET /auth/me`; typecheck, lint, test (shared 76, api 164), build OK. Smoke through the Vite proxy: 401 without session, login, `Origin`-only write accepted (proxy keeps `Host`), `Sec-Fetch-Site: cross-site` rejected 403. ~966 lines (≈45% tests): over the 400-line heuristic as one coherent auth unit | A5–A6 reviewed together: high (auth), granted, approved and acknowledged (lineage review-666ace495ea26750) |
| A6   | delegated | 52f9e20 | RED (shared 2, orders 4, users admin 10 failing) → GREEN (shared 78, web 149 passed, 1 skipped); typecheck, lint, test (api 164), build OK; receipt with seller rendered and checked visually. Smoke (dev DB, `AUTH_REQUIRED=false`): `create-admin` → admin creates seller (temp password) → seller login, 403 `PASSWORD_CHANGE_REQUIRED` until changed → order 3264 shows `sellerName` in list and detail; smoke users 59/60 and order 348 deleted afterwards. ~857 lines (≈45% tests) | A5–A6 reviewed together: high (auth), granted, approved and acknowledged (lineage review-666ace495ea26750) |
| A6b  | delegated | 896f150, 2332fcf, 639cda7 | RED→GREEN: second unauthorized listener never notified (1 failing) → Set of listeners; logout pending/500/network tests failing (3) → session cleared only on success or 401, "Salir" disabled while pending, Spanish error shown. Pre-existing race fixed alongside: the logout test matched "Vendedor"/"Ana Pérez" in the orders table, now scoped to the app header. Admin deactivate/reactivate test now waits for enabled actions (no deterministic RED: timing race); users-admin 10/10 runs and auth-flow 8/8 runs green. typecheck, lint, test (shared 78, api 164, web 154 passed + 1 skipped), build OK | high (auth), granted, approved and acknowledged (lineage review-54701233e1f421e7) |
| A7   | delegated | bbdd261, 2778bb0 | RED (`auth-router.test.ts` session enforcement: 8 failing, `/orders`, `/orders/1`, `POST /orders`, `/customers`, `/products`, `/payment-methods`, `/business-profile`, `/nope` answered without a session) → GREEN after removing `AUTH_REQUIRED` (api 170 unit; route tests sign in through `test-support/session.ts`; read-endpoints int test uses an in-memory user store so it stays read-only). typecheck, lint, test (shared 78, api 170, web 154 + 1 skipped), test:int 32 passed, build OK; `docker compose ... config -q` OK. Images built: web without credentials `/healthz` 200, `/` 200, `/orders/new` 200, `nginx -t` OK; api image `NODE_ENV=production`, workdir `/app/apps/api`, `create-admin.js` present; check images removed | high (auth, shell), granted, approved and acknowledged (lineage review-646887f6bd2422df) |

## Open assumptions

- Hashing uses Node's built-in `crypto.argon2` (argon2id, m=19456 KiB, t=2, p=1); verified present in `node:24-bookworm-slim` (v24.24.0), so no native npm module or `allowBuilds` change. Requires Node >= 24.7.
- Since A7 there is no `AUTH_REQUIRED` switch: sessions are always enforced. `TRUST_PROXY` (default `2`, Traefik → nginx → API) is passed by `docker-compose.prod.yml` (`${TRUST_PROXY:-2}`, optional in `.env.prod.example`); compose also sets `NODE_ENV=production` (the API image already does) so the session cookie is `Secure`.
- A7 deploy order: removing basic auth and enforcing sessions ship together; until the first admin is created with `npm run create-admin` in `/app/apps/api`, nobody can log in.
- Temporary passwords are generated by the API (12 chars, no look-alikes) and returned once by `POST /users` and `POST /users/:id/reset-password`. `create-admin` sets the typed password without forcing a change. Production: `npm run create-admin` in `/app/apps/api` of the API container.
- `sellerName` / `createdByUserId` are required-but-nullable in `@pedidos/shared` since A6 (the API always sends both).
- Web: the session is read with `GET /auth/me`; any 401 (except wrong credentials at login) returns to `/login`, which then goes back to the requested page. The Vite dev proxy keeps the original `Host` (`changeOrigin: false`), like nginx, so the API's `Origin`/`Host` fallback check passes. UI copy keeps the existing voseo style.
- Web limitation: an admin editing their own name or role keeps the old values in the header until the next reload; demoting oneself makes later `/users` calls answer 403 (shown as a permission message).
- The A6 smoke test used order number 3264 in the local dev DB (order deleted afterwards).
- Session cookie is `pm_session`; login throttling: 5 failures per email (from any IP) and 20 per IP per 15 minutes (in memory). Each attempt is counted when it starts and given back on success, so parallel guesses cannot exceed the limits. Accepted tradeoff (owner): anyone who knows a seller's email can keep it locked out; an admin unlocks it by resetting the password or reactivating the account.

- Session lifetime: 7 days, refreshed on use; the owner can ask for shorter.
- Existing local/production orders (e.g. 3261) keep `createdByUserId = null` and show no seller.

## Next step

PR 1 (A1–A4b) and PR 2 (A5–A6b) merged. A7 committed on `feat/seller-auth-03-deploy` (bbdd261, 2778bb0): reviewed and approved, then PR 3 to `main`. After deploying it: create the first admin, verify, then remove `BASIC_AUTH_*` in Dokploy.

### Advisory review findings (non-blocking, A7)

- Rollback: the README tells operators to delete `BASIC_AUTH_*` before deploying, but reverting to the previous `docker-compose.prod.yml` requires them again (`${VAR:?}`), so a rollback would fail until they are restored (`README.md:281-284`). Fixed: the README now keeps the values until the release is confirmed.
- Suggestions only: orders-router tests assert `createdByUserId: 1` instead of the signed-in user id.

### Advisory review findings (non-blocking, A6b)

- "Salir" stays disabled with no timeout if `POST /auth/logout` hangs (`apps/web/src/app/AppShell.tsx:52`).
- The forced password-change page logout failure/pending path has no test of its own (`apps/web/src/features/auth/pages/ChangePasswordPage.tsx:43-48`).
- Suggestions only: `pending` contract and `logout` doc wording in `use-logout.ts`; the logout error alert stays visible across navigation.

### Advisory review findings (non-blocking, A5–A6)

- Fixed in 2332fcf: Logout swallows any failure of `POST /auth/logout` and clears only client state, so the server session can stay valid on a shared device (`apps/web/src/features/auth/session/use-logout.ts:13-19`).
- Fixed in 896f150: `onUnauthorized` stores a single module-level listener while reading like a subscription API (`apps/web/src/shared/api/client.ts:43-53`).
- Fixed in 639cda7: Deactivate/reactivate admin test can be flaky: it does not wait for the PATCH to settle before the next click (`apps/web/src/features/users/users-admin.test.tsx:202-215`).
- Suggestions only: receipt test selects routes by position; `VALIDATION_ERROR` always mentions name/email; a session expiry mid-order drops the order draft.

### Advisory review findings (non-blocking, A4b)

- Infrastructure errors (DB outage, hasher failure) during login stay counted as failed guesses against the email and IP, because attempts are reserved up front (`apps/api/src/auth/application/login.ts:40-41`). Reported by resilience and reliability.
- In-memory `changePassword` rollback keeps a reference to the sessions array instead of a copy (`apps/api/src/test-support/in-memory.ts:321-330`); test double only.
- Suggestions only: `PATCH active:true` on an already active user also unlocks; `recordSuccess` can decrement a newer IP window.

### Advisory review findings (non-blocking, A1–A4)

- Fixed in a90e1fc: Login throttle is check-then-act: parallel bursts pass `assertAllowed` before any `recordFailure` (`apps/api/src/auth/application/login.ts:40-48`). Reported by risk and reliability.
- Fixed in 7dc483f: Dummy-hash promise is cached even if it rejects, turning unknown-email logins into 500s until restart (`apps/api/src/auth/application/login.ts:64-67`).
- Fixed in bd6297d: Change password updates the hash and revokes sessions in two statements without a transaction (`apps/api/src/auth/application/change-password.ts:41-43`).
- Fixed in cf2e89d (admin unlock via reset-password and reactivation; per-email keying kept by owner decision): Per-email lockout lets anyone keep a seller locked out; admin has no unlock path (`apps/api/src/auth/application/login-rate-limiter.ts:37-49`).
- Suggestions only: duplicated argon2 version, duplicated email-taken message, must-change allowlist doc drift, nested ternary, integration test order coupling, untested session refresh cookie, login housekeeping coupling.
