# Feature: customers-crud

## Objective

Manage customers from the app: list and search, create, edit, and archive or restore them.

## Problem

Today customers only exist through the seed and can only be searched inside the order form (`GET /customers`). New customers, address or phone changes, and customers who stop buying cannot be handled from the app.

## Why

Sellers meet new customers while taking orders, and customer data changes over time. Without a management screen every change needs a developer and a database edit.

## Decisions (owner, 2026-12-30)

- **Sellers and admins** can create and edit customers.
- **Only admins** can archive and restore customers.
- "Delete" means **archive** (`archivedAt`): orders reference customers, so they are never hard-deleted. Archived customers disappear from the order customer search; their past orders keep showing them.

## Scope

- API (`apps/api/src/customers`): paginated list with text search and an archived filter (archived visible to admins only), `GET /customers/:id`, `POST /customers`, `PATCH /customers/:id` (name, address, phone, locality, notes), admin-only `POST /customers/:id/archive` and `POST /customers/:id/restore`; `GET /localities` for the locality picker. The existing order-form search keeps returning active customers only and keeps its current contract.
- Shared zod schemas in `@pedidos/shared` for create/update inputs and responses.
- Web: "Clientes" page in the app shell (list with search, create, edit, archive/restore for admins only), using the existing UI building blocks.

Out of scope: creating new localities from the app, customer merge/dedupe, import/export, customer portal.

## Constraints

- Hexagonal / screaming architecture per feature; zod schemas in `@pedidos/shared`.
- Code in English, UI in Spanish (voseo, as the rest of the app).
- All routes require a session (seller-auth); archive/restore require `ADMIN`.
- Test-first where a runnable deterministic test exists.
- Integration tests must not destroy unrelated data in the dev database.

## Acceptance criteria

- A seller can create a customer and edit its name, address, phone, locality and notes; the customer then appears in the order form search.
- A seller cannot archive or restore (403); an admin can, and an archived customer no longer appears in the order form search while its past orders still show it.
- Name is required; validation errors are shown next to the form.
- The list searches by name and paginates.

## Delivery strategy

`ask-on-risk`. Forecast ~1,000–1,400 authored changed lines across 2 tasks. Chain strategy: **stacked-to-main** (project convention chosen by the owner on 2026-12-30).

| PR  | Branch                       | Base (while open)                         | Tasks |
| --- | ---------------------------- | ----------------------------------------- | ----- |
| 1   | `feat/customers-crud-01-api` | `main`                                    | C1    |
| 2   | `feat/customers-crud-02-web` | `feat/customers-crud-01-api`, then `main` | C2    |

## Tasks

- [x] C1 API: shared schemas, list/detail/create/update, admin-only archive/restore, `GET /localities`, tests
- [x] C2 Web: "Clientes" page (list + search + pagination, create/edit form with locality picker, archive/restore for admins), nav entry, tests
- [x] C2b Review follow-ups: pagination past total, failed archive/restore tests

## Progress / evidence

| Task | Route                                                                                   | Commit               | Checks                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Review                                                                       |
| ---- | --------------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| C1   | delegated (writer trigger: 2+ non-trivial files across shared and api)                  | `6d1bf94`, `f2d2f95` | RED observed (shared 9 failing, router 21 failing) then GREEN; `pnpm typecheck` ok, `pnpm lint` ok, `pnpm test` ok (shared 87, api 188, web 154 + 1 skipped), `test:int` ok (35, fixtures removed), `pnpm build` ok                                                                                                                                                                                                                                              | medium, granted, approved and acknowledged (lineage review-e0a1cdfdf8a0706a) |
| C2   | delegated (writer trigger: 2+ non-trivial files across web pages, components and tests) | `faf7613`            | RED observed (customers-admin 15 failing, then 1 for the last-page archive) then GREEN (16); `pnpm typecheck` ok, `pnpm lint` ok, `pnpm test` ok (shared 87, api 188, web 170 + 1 skipped), `pnpm build` ok; smoke through the Vite proxy with a throwaway admin and seller (create, unknown locality 400, edit, seller archive 403, admin archive, seller 404, order search hides it, admin archived list, restore), smoke customer, users and sessions deleted | medium, granted, approved and acknowledged (lineage review-331fab5a4bb30507) |
| C2b  | delegated (follow-up to C2 advisory review)                                             | `b7bc5bf`, `87e8ab2` | Fix 1: RED observed (shrunk-list test failed: "21–40 de 40" not found) then GREEN; the total-0 empty-state test passed immediately. Fix 2: failed archive (403) and restore (404) tests passed immediately, no bug. `pnpm typecheck` ok, `pnpm lint` ok, `pnpm test` ok (shared 87, api 188, web 174 + 1 skipped), `pnpm build` ok; customers-admin 20/20 on 10 consecutive runs                                                                                 | medium, not due: under the 400-line slice budget (147 lines)                 |

## C1 API notes

- `GET /customers?q=&status=&limit=&offset=` serves both the order form and the customers screen. With only `q` it keeps the order-form contract: active customers, name/address search, first 50, `customers` array (the response adds `total`, `limit`, `offset`, `notes`, `archivedAt`, which the web schema ignores).
- `status` is `active` (default), `archived` or `all`; a seller asking for anything but `active` gets 403. A seller also gets 404 for `GET`/`PATCH` of an archived customer.
- Archive keeps the first archive date when repeated; restore is idempotent. Unknown `localityId` answers 400 `VALIDATION_ERROR` on `localityId`.
- `GET /localities` lists localities by name for the picker (new `localities` module).

## Open assumptions

- Duplicate customer names are allowed (real wholesale customers can share names); no dedupe.
- Phone is free text (as in the seed), no format validation.

## Next step

C2 implemented on `feat/customers-crud-02-web` (`faf7613`); C2 reviewed and approved. C2b fixed both C2 advisory warnings (`b7bc5bf`, `87e8ab2`); its review is pending, then PR 2 against `main`. The C2 diff is about 1,150 authored lines (about 420 of them tests), above the 400-line advisory budget; it stays one work unit because the list, form and routes only make sense together.

### C2 web notes

- Routes `/customers`, `/customers/new` and `/customers/:id/edit`; "Clientes" nav entry for every signed-in user. Save and cancel go back to the list.
- The list asks 20 per page and sends `status` only when an admin picks Archivados or Todos; sellers never send it.
- `TextField` gained an optional `error` (and a `Field` wrapper for selects and textareas) linked through `aria-describedby`.

### Advisory review findings (non-blocking, C1)

- Two concurrent archive requests can both see `archivedAt = null` and the second overwrites the first archive date (`apps/api/src/customers/application/manage-customers.ts:117-121`).
- A seller PATCH checks visibility and updates in separate steps, so an archive in between still lets the edit apply to an archived customer (`apps/api/src/customers/application/manage-customers.ts:100-106`).

### Advisory review findings (non-blocking, C2)

- Pagination shows an inverted range (e.g. "41–40 de 40") when the list shrinks below the current offset, for example after another session archives customers (`apps/web/src/features/customers/pages/CustomersPage.tsx:156-175`). Fixed in `b7bc5bf`: a page past the end moves to the last page with customers, and the range never inverts.
- No test covers a failed archive or restore (error alert, buttons re-enabled, no reload) (`apps/web/src/features/customers/pages/CustomersPage.tsx:76-78`). Fixed in `87e8ab2`: tests added; the behavior was already correct.
- Suggestions only: search, filter and paging stay active while an archive is pending; a localities load failure uses customer-specific error text.
