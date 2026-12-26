# Workspace Rules: GradAgora

## 1. Source of Truth (Strict Spec-Driven Development)

All architecture, schema, and API decisions are locked in `/docs/`:

- `/docs/01-PRD-and-NFR.md` — Functional Requirements (`FR-*`), Personas, and NFRs (`NFR-*`).
- `/docs/02-HLD-and-ADRs.md` — System Topology, Modular Monolith Boundaries, and ADRs.
- `/docs/03-LLD-Schema-and-API.md` — PostgreSQL 16 Schema, State Machines, and REST API Contracts.

**Hard Rule:** Never invent database tables, columns, enums, or API endpoints that do not exist in `/docs/03-LLD-Schema-and-API.md`. If a requirement is ambiguous or missing, pause and ask for a spec update before writing code.

## 2. Tech Stack & Monorepo Structure

- **Monorepo:** Turborepo with pnpm workspaces.
  - `apps/web` — Next.js (App Router, TypeScript strict mode, Tailwind CSS).
  - `apps/api` — NestJS (Modular Monolith, TypeScript strict mode, OpenAPI/Swagger).
  - `packages/contracts` — Shared Zod schemas, TypeScript DTOs, Enums, and RFC 7807 error types.
- **Data & Infra:** PostgreSQL 16 (primary store + FTS), Redis 7 (cache, rate limiting, BullMQ), MinIO/S3 (presigned URLs only).

## 3. Modular Monolith Boundaries (`HLD Section 2`)

The backend (`apps/api/src/modules/`) is strictly partitioned into five modules:

1. `identity`
2. `discussion`
3. `placement`
4. `moderation`
5. `notification`

**Boundary Rule:** A module may NEVER query, join, or mutate another module's database tables directly. Cross-module interaction must occur strictly through exported NestJS Service interfaces or internal Domain Events.

## 4. Security, Privacy & Governance (`NFR-SEC-*`)

- **Zero-Trust RBAC:** Every controller route (except `/health/*` and `/auth/sso/*`) must apply `JwtAuthGuard` and `RolesGuard`.
- **Accountable Anonymity:** When `is_anonymous = true` on a post or comment, strip/mask `author_id` and `author_name` in API responses for `STUDENT` and `ALUMNI` roles. Preserve attribution only for `FACULTY` and `SUPER_ADMIN`.
- **Immutable Audit Logs:** Every state-changing action by `FACULTY`, `CRC`, or `SUPER_ADMIN` must write an append-only record to `audit_logs` via `ModerationModule`.
- **No PII in Logs:** Never log emails, roll numbers, CGPA, JWTs, or refresh tokens. Use structured JSON logs with a `correlation_id` per request.
- **Direct-to-Storage Uploads:** Never accept file binaries (`multipart/form-data`) on the NestJS API. Use `POST /api/v1/media/presign` for S3/MinIO presigned `PUT` URLs.

## 5. API & Validation Standards

- Validate all incoming payloads against Zod schemas imported from `packages/contracts`.
- Return all errors in RFC 7807 format: `{ statusCode, error, message, correlationId }`.
- Enforce state machine transitions defined in `/docs/03-LLD-Schema-and-API.md` Section 2. Reject invalid transitions with `409 Conflict`.

## 6. Execution & Verification Protocol

- Always produce an **Implementation Plan** tied to specific `FR-*`/`NFR-*` IDs before modifying files.
- After code changes, run `pnpm lint`, `pnpm typecheck`, and relevant unit/integration tests before marking a task complete.
