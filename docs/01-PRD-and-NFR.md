# Product Requirements Document (PRD) & NFR Specification

**Project:** University Interview & Placement Platform (Internal Codename: _GradAgora_)

**Document Version:** 1.0 (Baseline)

**Status:** Draft for Stakeholder Review

---

## 1. Executive Summary & Scope

### 1.1 Product Vision

Build a closed-network, university-exclusive platform that combines a **structured interview preparation knowledge base** with an **automated Corporate Resource Centre (CRC) placement portal**. The platform gives students frictionless access to verified, company-specific interview experiences while giving CRC and Faculty full governance over job drives, eligibility, and content integrity.

### 1.2 In-Scope (Release 1.0)

- University-domain-restricted Single Sign-On (SSO) and 4-tier Role-Based Access Control (RBAC).
- Structured interview experience submission, rich Markdown/code editing, and faceted search.
- CRC placement drive management with automated student eligibility matching.
- Faculty verification, content moderation queues, and immutable audit logging.

### 1.3 Out-of-Scope (Deferred to Release 2.0+)

- Built-in online code execution/compiler (IDE) or proctored coding tests.
- Direct resume parsing via AI or automated ATS scoring.
- External recruiter self-service portals (CRC acts as the sole proxy for external companies in v1.0).

---

## 2. User Personas

| Persona                                                 | Primary Goals                                                                                                                                                 | Key Pain Points Solved                                                                                         |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Student** _(Undergraduate / Postgraduate)_            | Prepare for upcoming campus drives using past university-specific questions; check drive eligibility instantly; share experiences (optionally anonymously).   | Scattered WhatsApp/Telegram messages; outdated generic prep sites; unclear eligibility rules for CRC drives.   |
| **Faculty** _(Technical Trainers / Department Mentors)_ | Verify technical accuracy of student-posted solutions; pin high-value prep guides; tag posts by curriculum/DSA topics; moderate discussions.                  | No centralized repository to direct students for company-specific prep; misinformation in peer-to-peer groups. |
| **CRC Officer** _(Placement Cell)_                      | Publish job/internship drives with strict eligibility criteria; broadcast targeted alerts; track student interest/applications; link drives to prep material. | Manual spreadsheet filtering for CGPA/branch/backlogs; repetitive student queries about eligibility.           |
| **Super Admin** _(IT / Platform Owner)_                 | Manage role assignments; onboard/archive graduating batches; monitor system health; review audit logs and handle escalations.                                 | Lack of accountability on anonymous forums; manual user lifecycle management every academic year.              |

---

## 3. Functional Requirements (FRD)

### EPIC-01: Identity, SSO & Access Control

| ID         | Requirement                            | Acceptance Criteria (Given / When / Then)                                                                                                                                                                                                                                                    |
| ---------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **FR-1.1** | **University SSO Gating**              | **Given** an unauthenticated user, **when** they attempt to log in via OIDC/OAuth2 (Microsoft Entra ID or Google Workspace), **then** only accounts matching the approved university email domain(s) are permitted; all other domains are rejected with an explicit error.                   |
| **FR-1.2** | **4-Tier RBAC Enforcement**            | **Given** an authenticated user, **when** they call any API endpoint, **then** the backend validates their role (`STUDENT`, `FACULTY`, `CRC`, `SUPER_ADMIN`) and returns `403 Forbidden` if unauthorized.                                                                                    |
| **FR-1.3** | **Student Academic Profile**           | **Given** a logged-in Student, **when** they access their profile, **then** their core academic metadata (`Roll Number`, `Branch`, `Batch Year`, `Current CGPA`, `Active Backlogs`) is displayed. Academic fields are read-only for students and updated only via Admin/CRC bulk CSV import. |
| **FR-1.4** | **Batch Archival / Alumni Transition** | **Given** a Super Admin, **when** an academic year ends, **then** they can bulk-transition a graduating batch from `STUDENT` to `ALUMNI` (read/post interview experiences enabled; CRC campus drive applications disabled).                                                                  |

### EPIC-02: Interview Discussion & Prep Hub

| ID         | Requirement                             | Acceptance Criteria (Given / When / Then)                                                                                                                                                                                                                                                                                               |
| ---------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **FR-2.1** | **Structured Submission Wizard**        | **Given** a Student or Alumni, **when** they click "Share Experience," **then** they complete a structured form capturing: `Company`, `Role`, `Drive Type` (On-Campus/Off-Campus), `Verdict` (Selected/Rejected/Waitlisted), `Difficulty` (1–5), `Topic Tags`, and dynamic `Round-by-Round` entries (OA, Technical, System Design, HR). |
| **FR-2.2** | **Rich Editor & Media Upload**          | **Given** a user authoring a post or comment, **when** they write content, **then** the editor supports Markdown, syntax-highlighted code blocks, LaTeX math, and image uploads (max 5MB/image, PNG/JPG/WebP) uploaded directly to object storage via presigned URLs.                                                                   |
| **FR-2.3** | **Accountable Anonymity**               | **Given** a Student submitting an experience, **when** they enable "Post Anonymously," **then** the UI displays "Anonymous Student" to peers, while `Faculty` and `Super Admin` views retain the actual `author_id` for accountability.                                                                                                 |
| **FR-2.4** | **Faceted Search & Filtering**          | **Given** any authenticated user, **when** they search the hub, **then** they can combine full-text search with filters for `Company`, `Role`, `Topic Tag`, `Verdict`, `Difficulty`, `Batch Year`, and `Faculty Verified Only`, with results paginated.                                                                                 |
| **FR-2.5** | **Community Engagement & Verification** | **Given** a published post, **when** users interact, **then** they can upvote, bookmark, and post nested comments. **When** a `FACULTY` user clicks "Verify," **then** the post displays a "Faculty Verified" badge with the verifier's name and timestamp.                                                                             |

### EPIC-03: CRC Placement & Eligibility Engine

| ID         | Requirement                       | Acceptance Criteria (Given / When / Then)                                                                                                                                                                                                                                                                        |
| ---------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **FR-3.1** | **Drive Creation & Lifecycle**    | **Given** a `CRC` user, **when** they create a placement drive, **then** they define `Company`, `Role`, `CTC/Stipend`, `Job Description (PDF/Markdown)`, `Application Deadline`, and `Status` (`DRAFT`, `OPEN`, `CLOSED`, `RESULTS_PUBLISHED`).                                                                  |
| **FR-3.2** | **Rule-Based Eligibility Engine** | **Given** a CRC drive with structured rules (`min_cgpa`, `allowed_branches[]`, `max_active_backlogs`, `target_batches[]`), **when** a Student views the drive, **then** the system evaluates their profile in real time and displays either **"Eligible"** or **"Not Eligible"** with the exact unmet criterion. |
| **FR-3.3** | **Drive-to-Prep Auto-Linking**    | **Given** an active CRC drive for Company X, **when** a Student opens the drive details, **then** a dedicated "Prepare for Company X" tab automatically surfaces all published interview experiences and top-tagged questions for Company X.                                                                     |
| **FR-3.4** | **Targeted Drive Notifications**  | **Given** a CRC officer publishing a drive (`DRAFT` → `OPEN`), **when** the state transitions, **then** an async background worker dispatches in-app and email notifications exclusively to students who meet the drive's eligibility criteria.                                                                  |

### EPIC-04: Governance, Moderation & Auditability

| ID         | Requirement                     | Acceptance Criteria (Given / When / Then)                                                                                                                                                                                                                                                                                              |
| ---------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **FR-4.1** | **Content Flagging & Takedown** | **Given** any user, **when** they flag a post/comment (reasons: _NDA/Leaked Test Paper_, _Abusive Content_, _Spam_, _Inaccurate_), **then** the item enters the Faculty/Admin Moderation Queue. A moderator can `Approve`, `Request Edit`, or `Archive/Hide` the post with a mandatory reason.                                         |
| **FR-4.2** | **Immutable Audit Trail**       | **Given** any state-changing action by `FACULTY`, `CRC`, or `SUPER_ADMIN` (role change, post takedown, drive edit, bulk student import), **when** the action succeeds, **then** an append-only record is written to `audit_logs` capturing `actor_id`, `role`, `action`, `entity_type`, `entity_id`, `metadata_diff`, and `timestamp`. |

---

## 4. Non-Functional Requirements (NFR) Specification

### 4.1 Security & Privacy

- **NFR-SEC-01 (Zero-Trust API):** Every API route (except `/health` and `/auth/callback`) requires a valid, short-lived JWT access token (15-min expiry) paired with an `HttpOnly`, `Secure`, `SameSite=Strict` refresh token.
- **NFR-SEC-02 (Data Protection):** All traffic must use TLS 1.3. Database storage and object storage buckets must use AES-256 encryption at rest. Student PII (Roll Numbers, CGPA, emails) must comply with India's Digital Personal Data Protection (DPDP) Act—never exposed in public endpoints or unmasked application logs.
- **NFR-SEC-03 (Input Sanitization):** All Markdown and rich text inputs must be sanitized server-side and client-side to prevent Stored XSS. All database queries must use parameterized queries/ORM bindings to prevent SQL Injection.
- **NFR-SEC-04 (Rate Limiting):** Enforce Redis-backed rate limiting (e.g., 100 requests/min per user for standard reads; 10 requests/min for post/comment creation and file uploads).

### 4.2 Performance & Scalability

- **NFR-PERF-01 (API Latency):** 95th percentile (p95) response time must be under `200ms` for standard CRUD endpoints and under `150ms` for cached company/feed queries.
- **NFR-PERF-02 (Search Performance):** Full-text and faceted search across 50,000+ interview posts must return within `250ms` using PostgreSQL GIN indexes (with a clean abstraction layer to swap in Meilisearch if needed).
- **NFR-PERF-03 (Concurrency):** The platform must sustain `2,000` concurrent active users during peak placement drive announcements without degrading response times.

### 4.3 Availability & Reliability

- **NFR-REL-01 (Uptime):** Target `99.9%` availability during peak placement season (August–December).
- **NFR-REL-02 (Backup & Recovery):** Automated daily PostgreSQL snapshots with Point-in-Time Recovery (PITR) enabled. Recovery Point Objective (RPO) under 15 minutes; Recovery Time Objective (RTO) under 1 hour.
- **NFR-REL-03 (Graceful Degradation):** If Redis or the email notification worker is temporarily unavailable, core read/write flows (viewing drives, reading posts) must remain operational without crashing.

### 4.4 Observability & Maintainability

- **NFR-OBS-01 (Structured Logging):** All backend services must emit structured JSON logs with a `correlation_id` per request to trace errors end-to-end.
- **NFR-OBS-02 (Health & Metrics):** Expose `/health/live`, `/health/ready`, and Prometheus-compatible `/metrics` endpoints tracking HTTP error rates, request duration, and queue depth.

---
