# GradAgora v1.0 — UAT & Release Checklist

**Document Version:** 1.0 (Sprint 4 Baseline)  
**Traces To:** [01-PRD-and-NFR.md](file:///Users/venkateshk22/Documents/gradagora/docs/01-PRD-and-NFR.md), [02-HLD-and-ADRs.md](file:///Users/venkateshk22/Documents/gradagora/docs/02-HLD-and-ADRs.md), [03-LLD-Schema-and-API.md](file:///Users/venkateshk22/Documents/gradagora/docs/03-LLD-Schema-and-API.md)

---

## 1. Stakeholder UAT Sign-Off Scripts

### 1.1 Student Persona (`STUDENT`)
- [ ] Sign in via University SSO (`FR-1.1`) and confirm unauthorized email domains receive RFC 7807 `403 Forbidden`.
- [ ] Visit `/profile` and verify read-only academic metadata (`Roll Number`, `Branch`, `Batch Year`, `Current CGPA`, `Active Backlogs`) displays accurately (`FR-1.3`).
- [ ] Walk through `/interviews/new` 3-step wizard, attach a PNG diagram (< 5 MB) via presigned MinIO/S3 upload (`FR-2.2`), toggle **Post Anonymously**, and publish (`FR-2.1`).
- [ ] Confirm `/interviews/[id]` masks your identity as `"Anonymous Student"` (`FR-2.3`), renders code blocks & LaTeX math, and displays the uploaded image via presigned `GET`.
- [ ] Filter `/interviews` by keyword (`?q=`), company, verdict, difficulty, and `Faculty Verified Only` (`FR-2.4`).
- [ ] Toggle upvote & bookmark, post a nested reply comment, and flag a post/comment using **Flag / Report** (`FR-2.5`, `FR-4.1`).
- [ ] Open `/drives`, verify green **Eligible** and red **Not Eligible** (with exact unmet criteria) badges (`FR-3.2`).
- [ ] Click **Alerts** notification bell and confirm eligible drive alerts appear (`FR-3.4`).
- [ ] Open an eligible drive `/drives/[id]`, inspect the **Prepare for [Company]** tab (`FR-3.3`), download the JD PDF, and click **Apply Now**.
- [ ] Confirm accessing `/admin`, `/crc/drives/new`, `/moderation`, or `/admin/audit-logs` returns `403 Forbidden` (`FR-1.2`).

### 1.2 Faculty Persona (`FACULTY`)
- [ ] Open an anonymous student post on `/interviews/[id]` and confirm real author attribution is preserved (`FR-2.3`).
- [ ] Click **Verify Post** and confirm the green **Faculty Verified** badge displays with verifier name (`FR-2.5`).
- [ ] Open `/moderation`, enter a mandatory resolution note, and test **Approve** and **Hide** on flagged items (`FR-4.1`).
- [ ] Confirm hidden posts disappear from `/interviews` search and hidden comments disappear from thread listings.

### 1.3 CRC Officer Persona (`CRC`)
- [ ] Import a synthetic student CSV via `POST /api/v1/admin/students/import` (verifying row-level error summary for invalid CGPA/backlogs, max 5,000 rows) (`FR-1.3`).
- [ ] Open `/crc/drives/new`, upload a JD PDF (< 10 MB, `application/pdf`), configure CGPA/backlog/branch/batch rules, save as `DRAFT`, and publish (`DRAFT -> OPEN`) (`FR-3.1`).
- [ ] Confirm eligible students receive an in-app notification via BullMQ and ineligible students do not (`FR-3.4`).
- [ ] Confirm invalid drive status transitions (e.g., `OPEN -> DRAFT`) return `409 Conflict` (`LLD §2.2`).

### 1.4 Super Admin Persona (`SUPER_ADMIN`)
- [ ] Run batch archival (`POST /api/v1/admin/batches/archive`) on a graduating test batch and confirm users transition from `STUDENT` to `ALUMNI` (`FR-1.4`).
- [ ] Open `/admin/audit-logs`, filter by `action`, `entityType`, and `actorRole`, and inspect expandable JSON `metadata` for `DRIVE_CREATED`, `DRIVE_STATUS_UPDATED`, `POST_VERIFIED`, `FLAG_RESOLVED_HIDDEN`, and `BATCH_ARCHIVED` (`FR-4.2`).
- [ ] Confirm zero raw PII (emails, roll numbers, CGPA, JWTs, refresh tokens) appears in structured API logs (`NFR-SEC-02`).

---

## 2. Production Deployment Checklist

- [ ] **Runtime Mode:** `NODE_ENV=production` (ensures `POST /api/v1/auth/sso/dev-login` returns `404` and Dev Role Switcher is not rendered).
- [ ] **Cookies & JWT:** `COOKIE_SECURE=true`, strong randomly generated `JWT_SECRET` (≥ 32 bytes), `CORS_ORIGIN` and `WEB_APP_URL` set to exact HTTPS production origins.
- [ ] **University OIDC SSO:** `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_REDIRECT_URI`, and exact `ALLOWED_EMAIL_DOMAINS` verified against staging IdP.
- [ ] **Observability:** `METRICS_BEARER_TOKEN` set; Prometheus scraping `GET /api/v1/metrics`; alerts configured for 5xx spike, p95 > 200ms (`NFR-PERF-01`), and `bullmq_queue_jobs{state="failed"} > 0`.
- [ ] **PostgreSQL 16:** Automated daily snapshots + Point-in-Time Recovery (PITR) enabled (`RPO < 15 min`, `RTO < 1 hr`, `NFR-REL-02`), AES-256 encryption at rest, `pnpm db:migrate` executed before API rollout.
- [ ] **Redis 7:** AOF persistence enabled (`--appendonly yes`), password/TLS configured, graceful degradation smoke-tested (`NFR-REL-03`).
- [ ] **Object Storage (S3 / Cloudflare R2):** Private bucket (no public ACL), AES-256 encryption at rest, CORS configured strictly for the production web origin (`PUT` and `GET`).
- [ ] **Edge / TLS:** TLS 1.3 enforced at reverse proxy/CDN (`NFR-SEC-02`); `/api/docs` disabled or restricted behind VPN/auth in production.
- [ ] **Performance Baseline:** `pnpm load-test` passes with `p95 < 200ms` and 0 errors (`NFR-PERF-01`).
