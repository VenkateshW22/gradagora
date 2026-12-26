<p align="left">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/brand/logo-wordmark-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="apps/web/public/brand/logo-wordmark-light.svg" />
    <img src="apps/web/public/brand/logo-wordmark-light.svg" alt="GradAgora" width="280" />
  </picture>
</p>

# GradAgora

A closed-network, university-exclusive **interview preparation hub** and **automated Corporate Resource Centre (CRC) placement portal**.

GradAgora combines verified, company-specific interview experiences with rule-based campus drive eligibility matching, accountable anonymity, Faculty/Admin moderation, immutable audit logging, and asynchronous eligible-student notifications.

---

## Table of Contents

- [Core Features](#core-features)
- [Architecture](#architecture)
- [Monorepo Structure](#monorepo-structure)
- [Tech Stack](#tech-stack)
- [Local Quick Start](#local-quick-start)
- [Development Roles & Seed Data](#development-roles--seed-data)
- [API Overview](#api-overview)
- [Security, Privacy & Observability](#security-privacy--observability)
- [Testing & Quality Gates](#testing--quality-gates)
- [Performance Benchmark](#performance-benchmark)
- [Cloud Run Deployment (`asia-south1`)](#cloud-run-deployment-asia-south1)
- [Documentation](#documentation)

---

## Core Features

| Area | Capabilities | Spec Ref |
| --- | --- | --- |
| **Identity & Access Control** | University OIDC SSO with strict email domain whitelisting (`ALLOWED_EMAIL_DOMAINS`), 5-role RBAC (`STUDENT`, `ALUMNI`, `FACULTY`, `CRC`, `SUPER_ADMIN`), 15-min JWT access tokens, SHA-256 hashed refresh token rotation with reuse detection, bulk student CSV import (5,000-row cap), and graduating batch archival to `ALUMNI`. | `FR-1.1` – `FR-1.4`, `NFR-SEC-01` |
| **Interview Hub & Prep** | Multi-step Share Experience wizard, dynamic round-by-round Markdown editor with syntax-highlighted code blocks & KaTeX math, server-side XSS sanitization, direct-to-storage presigned image uploads (max 5 MB, private bucket with presigned `GET` reads), accountable anonymity, PostgreSQL `TSVECTOR` + GIN faceted search, atomic upvotes, bookmarks, nested comments, and Faculty Verification badges. | `FR-2.1` – `FR-2.5`, `NFR-PERF-02`, `NFR-SEC-03` |
| **CRC Placement Portal** | Drive lifecycle state machine (`DRAFT → OPEN → CLOSED → RESULTS_PUBLISHED`), JD PDF presigned uploads (max 10 MB, `CRC`/`SUPER_ADMIN` only), pure rule-based Eligibility Engine (`minCgpa`, `maxActiveBacklogs`, `allowedBranches`, `targetBatches`), idempotent `STUDENT`-only applications, and Drive-to-Prep auto-linking ("Prepare for [Company]"). | `FR-3.1` – `FR-3.3` |
| **Async Notifications** | `DrivePublished` domain event enqueues BullMQ jobs on Redis (`notifications-queue`) with exponential backoff retries, batched eligible student lookup (200/batch), swappable `EmailProvider` (console mock in dev, zero PII in logs), graceful degradation when Redis is unavailable, and in-app notification bell inbox. | `FR-3.4`, `ADR-005`, `NFR-REL-03` |
| **Governance & Audit** | Content flagging (`POST`/`COMMENT`) with duplicate `OPEN` flag protection (`409`), Faculty/Admin moderation queue (Approve/Hide with mandatory resolution note), and filterable read-only immutable `audit_logs` viewer (`SUPER_ADMIN`). | `FR-4.1`, `FR-4.2` |
| **Observability** | Structured JSON logs with `correlation_id` and automatic PII redaction, `/api/v1/health/live` & `/api/v1/health/ready`, and Prometheus `/api/v1/metrics` (`http_requests_total`, `http_request_duration_seconds`, `bullmq_queue_jobs`, with `route: 'UNMATCHED'` cardinality guardrail). | `NFR-OBS-01`, `NFR-OBS-02` |

---

## Architecture

GradAgora is a **containerized Modular Monolith** behind a reverse proxy, keeping synchronous API requests decoupled from asynchronous notification workloads.

```mermaid
flowchart LR
  Web["Next.js 15 (apps/web)"] -->|"REST + HttpOnly Refresh Cookie"| API["NestJS 11 Modular Monolith (apps/api)"]
  Web -->|"Presigned PUT / GET"| S3["MinIO (local) / GCS S3-Interop (prod)"]
  API --> PG["PostgreSQL 16 (Relational + JSONB + FTS)"]
  API --> Redis["Redis 7 (Rate Limit + BullMQ)"]
  API --> Worker["BullMQ Worker (notifications-queue)"]
  Worker --> PG
  API -->|"Presigned URLs"| S3
```

### Strict Domain Module Boundaries (`HLD §2`)

The NestJS backend (`apps/api/src/modules/`) is partitioned into **five isolated domain modules**. Modules never query, join, or mutate another module's tables directly—all cross-module calls go through exported NestJS services or internal domain events:

| Module | Owned Database Tables |
| --- | --- |
| `identity` | `users`, `student_profiles`, `refresh_tokens` |
| `discussion` | `companies`, `interview_posts`, `tags`, `post_tags`, `comments`, `votes`, `bookmarks` |
| `placement` | `crc_drives`, `drive_applications` |
| `moderation` | `content_flags`, `audit_logs` |
| `notification` | `notifications` |

---

## Monorepo Structure

```text
gradagora/
├── apps/
│   ├── api/                  # NestJS Modular Monolith, raw SQL migrations, BullMQ worker, Prometheus metrics
│   │   ├── db/
│   │   │   ├── migrations/   # Verbatim PostgreSQL 16 DDL (0001_initial_schema.sql)
│   │   │   ├── migrate.ts    # Checksummed transactional migration runner
│   │   │   └── seed.ts       # Idempotent dev seed (5 roles, 5 companies, 7 tags)
│   │   ├── src/
│   │   │   ├── common/       # Guards, decorators, RFC 7807 filter, JSON logger, correlation ID, DB/Redis
│   │   │   ├── health/       # /api/v1/health/live & /api/v1/health/ready
│   │   │   ├── metrics/      # Prometheus /api/v1/metrics & HTTP interceptor
│   │   │   └── modules/      # identity, discussion, placement, moderation, notification, media
│   │   └── Dockerfile        # 3-stage node:24-alpine image (serves API & migration job)
│   └── web/                  # Next.js 15 App Router, React 19, Tailwind CSS v4 (standalone output)
│       ├── src/app/          # /login, /profile, /interviews, /drives, /crc/drives/new, /moderation, /admin
│       ├── src/components/   # MarkdownRenderer, NotificationBell, FlagModal
│       └── Dockerfile        # 3-stage node:24-alpine standalone image
├── packages/
│   └── contracts/            # Shared Zod schemas, DTOs, enums, RFC 7807 error types
├── docs/                     # Source-of-truth PRD, HLD/ADRs, LLD, UAT checklist, Cloud Run runbook
├── scripts/
│   ├── load-test.mjs         # autocannon benchmark against NFR-PERF-01 (< 200ms p95)
│   └── deploy-cloud-run.sh   # Artifact Registry + Cloud Run Migration Job + API/Web deploy
├── .github/workflows/ci.yml  # Lint, typecheck, build, test, and DB migration idempotency CI
└── docker-compose.yml        # Local PostgreSQL 16, Redis 7, MinIO + auto bucket init
```

---

## Tech Stack

- **Monorepo:** Turborepo + pnpm workspaces (`pnpm@12.31.0`, Node.js 24)
- **Frontend:** Next.js 15 (App Router, `output: 'standalone'`), React 19, TypeScript (strict), Tailwind CSS v4, `react-markdown`, `remark-math`, `rehype-katex`, `rehype-highlight`
- **Backend:** NestJS 11, TypeScript (strict), Zod validation, `@nestjs/jwt`, `@nestjs/event-emitter`, BullMQ, `prom-client`, OpenAPI/Swagger
- **Data & Infra:** PostgreSQL 16 (`pg` + raw SQL migrations + `TSVECTOR` GIN FTS), Redis 7 (`ioredis` + BullMQ), MinIO (`cgr.dev/chainguard/minio`) locally / GCS S3-Interop in production

---

## Local Quick Start

### Prerequisites

- Node.js `>= 22` (tested on `v24.18.0`)
- pnpm (`corepack enable pnpm`)
- Docker Desktop (running)

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Configure Environment Files (optional for defaults)

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

> Default local templates set `COOKIE_SECURE=false` for `http://localhost`. Always keep `COOKIE_SECURE=true` in staging and production.

### 3. Start Local Infrastructure

```bash
docker compose up -d --wait
```

Starts:
- **PostgreSQL 16** on `localhost:5432`
- **Redis 7** on `localhost:6379`
- **MinIO** API on `localhost:9000` & Console on `localhost:9001` (auto-creates private bucket `gradagora-media` via `minio-init`)

### 4. Run Database Migrations & Seed

```bash
pnpm db:migrate
pnpm db:seed
```

Both commands are idempotent and safe to run repeatedly.

### 5. Start the Apps

```bash
pnpm dev
```

- **Web App:** http://localhost:3000
- **API Base:** http://localhost:3001/api/v1
- **Swagger Docs (non-prod):** http://localhost:3001/api/docs
- **Health Probes:** http://localhost:3001/api/v1/health/live · http://localhost:3001/api/v1/health/ready
- **Prometheus Metrics:** http://localhost:3001/api/v1/metrics

---

## Development Roles & Seed Data

When `NODE_ENV=development`, `/login` renders a **Development Role Switcher** backed by `POST /api/v1/auth/sso/dev-login` (returns `404` in production). The seed script populates:

- **5 users** across all roles: `STUDENT` (`DEMO-CSE-2027-001`, CSE, Batch `2027`, CGPA `8.45`, `0` backlogs), `ALUMNI`, `FACULTY`, `CRC`, and `SUPER_ADMIN`
- **5 synthetic companies** (`Acme Cloud Systems`, `Northstar Payments`, `Vertex Robotics`, `Meridian Analytics`, `Cobalt Networks`)
- **7 interview topic tags** (`Dynamic Programming`, `Graphs & Trees`, `System Design`, `Operating Systems`, `DBMS & SQL`, `Computer Networks`, `Behavioral / HR`)

---

## API Overview

All routes are prefixed with `/api/v1` and protected by global `JwtAuthGuard` + `RolesGuard` (except `@Public()` routes: `/health/*`, `/metrics`, `/auth/sso/*`, and cookie-authenticated `/auth/refresh`). Errors follow RFC 7807: `{ statusCode, error, message, correlationId }`.

| Domain | Endpoints |
| --- | --- |
| **Auth & Identity** | `GET /auth/sso/login`, `GET /auth/sso/callback`, `POST /auth/sso/dev-login` *(dev only)*, `POST /auth/refresh`, `POST /auth/logout`, `GET /users/me`, `POST /admin/students/import` (`CRC`/`SUPER_ADMIN`), `POST /admin/batches/archive` (`SUPER_ADMIN`) |
| **Media** | `POST /media/presign` (images ≤ 5 MB for authenticated users; `application/pdf` ≤ 10 MB strictly for `CRC`/`SUPER_ADMIN`; rejects `multipart/form-data` with `415`) |
| **Discussion** | `GET /companies`, `GET /tags`, `GET /posts`, `POST /posts`, `GET /posts/:id`, `PATCH /posts/:id`, `POST /posts/:id/vote`, `POST /posts/:id/bookmark`, `GET/POST /posts/:id/comments`, `POST /posts/:id/verify` (`FACULTY`/`SUPER_ADMIN`) |
| **Placement** | `GET /drives`, `GET /drives/:id`, `POST /drives` (`CRC`/`SUPER_ADMIN`), `PATCH /drives/:id/status` (`CRC`/`SUPER_ADMIN`), `POST /drives/:id/apply` (`STUDENT`) |
| **Notifications** | `GET /notifications`, `PATCH /notifications/:id/read` |
| **Moderation & Audit** | `POST /flags`, `GET /moderation/queue` (`FACULTY`/`SUPER_ADMIN`), `PATCH /moderation/flags/:id` (`FACULTY`/`SUPER_ADMIN`), `GET /admin/audit-logs` (`SUPER_ADMIN`) |
| **System** | `GET /health/live`, `GET /health/ready`, `GET /metrics` |

---

## Security, Privacy & Observability

- **Accountable Anonymity:** When `is_anonymous = true`, `authorId` is omitted and `displayName` is masked to `"Anonymous Student"` for `STUDENT`, `ALUMNI`, and `CRC` callers. Full attribution is preserved strictly for `FACULTY` and `SUPER_ADMIN`.
- **No PII in Logs:** Structured JSON logs attach `correlation_id` per request and recursively redact `email`, `roll_number`, `cgpa`, `token`, `refreshToken`, `password`, and `authorization` headers.
- **Direct-to-Storage Uploads:** Zero file binaries pass through the NestJS API; private bucket reads use short-lived presigned `GET` URLs.
- **Rate Limiting:** Redis-backed `@RateLimit(10, 60)` on `/media/presign`, `/posts`, `/posts/:id/comments`, and `/flags` with graceful degradation if Redis is temporarily unavailable.
- **Production Hardening:** `NODE_ENV=production` disables `dev-login` (`404`) and Swagger `/api/docs` (`404`), and `METRICS_BEARER_TOKEN` optionally protects `/api/v1/metrics`.

---

## Testing & Quality Gates

```bash
pnpm lint                                    # ESLint across all packages
pnpm typecheck                               # Strict tsc --noEmit across all packages
pnpm build                                   # Build contracts, api, and web (standalone)
pnpm test                                    # 14 unit test suites (39 tests, Redis/DB-free)
pnpm --filter @gradagora/api test:integration # 6 live PG + Redis + MinIO + BullMQ suites (7 tests)
pnpm load-test                               # autocannon benchmark asserting p95 < 200ms
```

---

## Performance Benchmark

Measured locally with `pnpm load-test` (25 concurrent connections, 10s per endpoint, `autocannon`):

| Endpoint | Avg Req/sec | p50 | p95~ | p99 | Errors | Target (`NFR-PERF-01`) |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `GET /api/v1/posts` | 838 | 23ms | 67ms | 80ms | 0 | `< 200ms` p95 ✅ |
| `GET /api/v1/drives` | 1,143 | 16ms | 63ms | 119ms | 0 | `< 200ms` p95 ✅ |

---

## Cloud Run Deployment (`asia-south1`)

Production containers run as non-root (`UID 1001`) on `node:24-alpine` listening on `0.0.0.0:8080`. The same `gradagora-api` image powers both the HTTP service and the `gradagora-migrate` Cloud Run Job.

```bash
# Local container builds
docker build -f apps/api/Dockerfile -t gradagora-api:local .
docker build -f apps/web/Dockerfile \
  --build-arg NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1 \
  -t gradagora-web:local .

# Deploy to GCP Cloud Run (requires GCP env vars — see docs/05-Cloud-Run-Deployment.md)
./scripts/deploy-cloud-run.sh
```

---

## Documentation

- [docs/01-PRD-and-NFR.md](docs/01-PRD-and-NFR.md) — Functional Requirements (`FR-*`), Personas & NFRs
- [docs/02-HLD-and-ADRs.md](docs/02-HLD-and-ADRs.md) — System Topology, Module Boundaries & ADRs
- [docs/03-LLD-Schema-and-API.md](docs/03-LLD-Schema-and-API.md) — PostgreSQL 16 Schema, State Machines & REST API Contracts
- [docs/04-UAT-and-Release-Checklist.md](docs/04-UAT-and-Release-Checklist.md) — Stakeholder UAT Scripts & Production Checklist
- [docs/05-Cloud-Run-Deployment.md](docs/05-Cloud-Run-Deployment.md) — One-Time GCP Setup & Cloud Run Deployment Runbook
- [AGENTS.md](AGENTS.md) — Workspace rules, module boundaries & spec-driven development conventions
