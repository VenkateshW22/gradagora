# High-Level Design (HLD) & Architecture Decision Records

**Project:** University Interview & Placement Platform (_GradAgora_)

**Document Version:** 1.0 (Baseline)

**Traces To:** `/docs/01-PRD-and-NFR.md`

---

## 1. System Topology

The platform is deployed as a **containerized Modular Monolith** behind a reverse proxy, separating synchronous user traffic from asynchronous background workloads.

| Tier                 | Component                    | Responsibility                                                                                                                                      |
| -------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Edge / Gateway**   | **Nginx / Cloudflare**       | TLS 1.3 termination (`NFR-SEC-02`), static asset caching, DDoS protection, and routing (`/api/*` → Backend, `/*` → Frontend).                       |
| **Presentation**     | **Next.js (App Router)**     | Server-Side Rendered (SSR) pages, structured submission wizard, Markdown/code renderer, and CRC eligibility dashboards.                             |
| **Application Core** | **NestJS Modular Monolith**  | Stateless REST API, OIDC SSO integration, RBAC guards, Eligibility Engine, and domain business logic.                                               |
| **Async Workers**    | **BullMQ Workers (Node.js)** | Processes background queues for targeted CRC drive emails, in-app notifications, and batch CSV student imports (`FR-3.4`).                          |
| **Primary Data**     | **PostgreSQL 16**            | System of record for users, companies, drives, posts, comments, and immutable audit logs. Handles Full-Text Search via GIN indexes (`NFR-PERF-02`). |
| **Cache & Broker**   | **Redis 7**                  | Hot-read caching (company feeds, leaderboards), distributed rate limiting (`NFR-SEC-04`), and BullMQ job queue backing.                             |
| **Object Storage**   | **AWS S3 / Cloudflare R2**   | Encrypted storage for interview whiteboard diagrams and CRC Job Description PDFs via presigned URLs (`FR-2.2`).                                     |
| **Observability**    | **Prometheus + Grafana**     | Scrapes `/metrics` for HTTP latency (p95), error rates, and BullMQ queue depth (`NFR-OBS-02`).                                                      |

---

## 2. Modular Monolith Domain Boundaries

To prevent "spaghetti monolith" decay, the backend is partitioned into **five isolated domain modules**.

**Strict Boundary Rule:** A module may **never** directly query or mutate another module's database tables. Cross-module communication happens _only_ through exported Service interfaces or internal Domain Events.

| Module                   | Owned Database Tables                                                    | Exposed Internal Interface                                       | Key Events Emitted                   |
| ------------------------ | ------------------------------------------------------------------------ | ---------------------------------------------------------------- | ------------------------------------ |
| **`IdentityModule`**     | `users`, `student_profiles`, `refresh_tokens`                            | `getUserById()`, `getStudentAcademicProfile()`, `validateRole()` | `UserRoleChanged`, `BatchArchived`   |
| **`DiscussionModule`**   | `companies`, `interview_posts`, `comments`, `votes`, `bookmarks`, `tags` | `getCompanyPrepSummary()`, `getPostsByCompany()`                 | `PostCreated`, `PostVerified`        |
| **`PlacementModule`**    | `crc_drives`, `drive_applications`                                       | `evaluateEligibility(studentId, driveId)`, `getActiveDrives()`   | `DrivePublished`, `DriveClosed`      |
| **`ModerationModule`**   | `content_flags`, `audit_logs`                                            | `logAuditEvent(payload)`, `isContentHidden()`                    | `ContentFlagged`, `ContentTakenDown` |
| **`NotificationModule`** | `notifications`, `notification_preferences`                              | `enqueueNotification()` _(consumes events from other modules)_   | _(None — leaf consumer)_             |

---

## 3. Core Architectural Flows

### 3.1 Authentication & RBAC Flow (`FR-1.1`, `NFR-SEC-01`)

1. User clicks **Sign in with University SSO** on Next.js.
2. Browser redirects to the university Identity Provider (Microsoft Entra ID / Google Workspace) via OIDC.
3. On callback, `IdentityModule` validates the ID token and enforces the approved university email domain whitelist.
4. `IdentityModule` issues a short-lived **JWT Access Token (15 min)** containing `userId` and `role`, plus an `HttpOnly`, `Secure`, `SameSite=Strict` **Refresh Token** stored hashed in PostgreSQL.
5. Every protected API route passes through `JwtAuthGuard` → `RolesGuard` before executing controller logic.

### 3.2 Direct-to-Storage File Upload Flow (`FR-2.2`, `NFR-PERF-01`)

1. User selects an image (max 5MB) or CRC uploads a JD PDF in the browser.
2. Frontend requests a presigned upload URL from `POST /api/v1/media/presign` (validated for MIME type and file size).
3. Backend returns a 60-second S3/R2 presigned `PUT` URL and the final `objectKey`.
4. Browser uploads the binary directly to S3/R2—zero file bytes pass through the NestJS API server.
5. Frontend submits the `objectKey` inside the interview post or CRC drive payload.

### 3.3 Targeted CRC Drive Notification Flow (`FR-3.4`, `NFR-REL-03`)

1. CRC Officer transitions a drive from `DRAFT` → `OPEN`.
2. `PlacementModule` commits the status change to PostgreSQL, writes to `audit_logs`, and emits a `DrivePublished` event.
3. `NotificationModule` catches the event and pushes a job to the Redis-backed **BullMQ** queue.
4. Background worker queries eligible students in batches (e.g., 200 at a time), creates in-app notification records, and dispatches emails via SMTP/SES. If Redis/SMTP fails, the drive remains live and the job retries with exponential backoff.

---

## 4. Environment & Deployment Strategy

| Environment     | Hosting / Runtime                                           | Database & Data Policy                                               | Purpose                                                              |
| --------------- | ----------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **Local / Dev** | Docker Compose (`web`, `api`, `postgres`, `redis`, `minio`) | Seeded with synthetic students, companies, and drives.               | Day-to-day feature development and Antigravity browser verification. |
| **Staging**     | Single VM / Cloud Container                                 | Isolated PostgreSQL + R2 bucket; mirrors Prod migrations.            | Faculty and CRC User Acceptance Testing (UAT) before release.        |
| **Production**  | Managed Containers + Managed PostgreSQL (PITR enabled)      | Live university data; automated daily backups; zero manual DB edits. | Live campus deployment.                                              |

---

## 5. Architecture Decision Records (ADRs)

### ADR-001: Modular Monolith over Microservices

- **Status:** Accepted
- **Context:** The platform has five distinct domains, a small engineering footprint, and a target peak of 2,000 concurrent users (`NFR-PERF-03`).
- **Decision:** Build a single deployable Modular Monolith with strict internal module boundaries.
- **Consequences:** Eliminates distributed transaction complexity, network hops, and DevOps overhead. If a specific module (e.g., `NotificationModule` or `DiscussionModule`) later requires independent scaling, its isolated tables and service interfaces allow clean extraction.

### ADR-002: Full-Stack TypeScript Monorepo (Next.js + NestJS + Turborepo)

- **Status:** Accepted
- **Context:** We need strict API contracts between frontend and backend, strong RBAC/DI patterns, and fast iteration with Google Antigravity agents.
- **Decision:** Use **Turborepo** with **Next.js (App Router)** for `apps/web`, **NestJS** for `apps/api`, and a shared `packages/contracts` library for Zod/TypeScript DTOs and enums.
- **Alternatives Considered:** Spring Boot (Java) backend. While enterprise-proven, a dual-language repo duplicates DTO/validation definitions across Java and TypeScript, increasing friction for automated code generation.
- **Consequences:** Single language across the entire stack; compile-time type safety from database schema to React components.

### ADR-003: PostgreSQL (Relational + JSONB + FTS) as Sole Primary Store

- **Status:** Accepted
- **Context:** The platform requires strict relational integrity for RBAC, academic profiles, and audit logs, alongside flexible round-by-round interview structures (`FR-2.1`) and fast faceted search (`NFR-PERF-02`).
- **Decision:** Use PostgreSQL 16 with normalized tables for core entities, `JSONB` for dynamic interview round arrays, and native `tsvector` + GIN indexes for full-text search.
- **Alternatives Considered:** MongoDB (weak relational guarantees for CRC eligibility/audit) or adding Elasticsearch in v1.0 (unnecessary operational overhead for under 50k posts).
- **Consequences:** One database to back up, secure, and monitor. Search logic is wrapped in a `SearchService` interface so Meilisearch can be swapped in later without touching controllers.

### ADR-004: Presigned URLs for All Media & Document Uploads

- **Status:** Accepted
- **Context:** Students upload whiteboard images and CRC uploads JD PDFs (`FR-2.2`, `FR-3.1`).
- **Decision:** Stream all uploads directly from the client to S3/R2 using short-lived presigned URLs. Use MinIO locally in Docker Compose to mirror S3 behavior.
- **Consequences:** Prevents API server memory exhaustion during peak upload traffic and keeps PostgreSQL lean.

### ADR-005: Redis + BullMQ for Async Jobs and Rate Limiting

- **Status:** Accepted
- **Context:** Publishing a CRC drive can trigger notifications to 1,000+ eligible students (`FR-3.4`), and public-facing forms require rate limiting (`NFR-SEC-04`).
- **Decision:** Use Redis 7 for both sliding-window rate limiting and BullMQ persistent job queues.
- **Consequences:** Keeps HTTP request latency under 200ms (`NFR-PERF-01`) and provides built-in retry/dead-letter handling for failed emails.

---
