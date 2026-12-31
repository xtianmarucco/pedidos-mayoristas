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

- [ ] C1 API: shared schemas, list/detail/create/update, admin-only archive/restore, `GET /localities`, tests
- [ ] C2 Web: "Clientes" page (list + search + pagination, create/edit form with locality picker, archive/restore for admins), nav entry, tests

## Progress / evidence

| Task | Route | Commit | Checks | Review |
| ---- | ----- | ------ | ------ | ------ |

## Open assumptions

- Duplicate customer names are allowed (real wholesale customers can share names); no dedupe.
- Phone is free text (as in the seed), no format validation.

## Next step

C1 on `feat/customers-crud-01-api` with a delegated writer.
