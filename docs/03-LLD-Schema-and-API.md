# Low-Level Design (LLD): Database Schema, State Machines & API Contracts

**Project:** University Interview & Placement Platform (_GradAgora_)

**Document Version:** 1.0 (Baseline)

**Traces To:** `/docs/01-PRD-and-NFR.md`, `/docs/02-HLD-and-ADRs.md`

---

## 1. PostgreSQL 16 Database Schema

All tables use `UUID` primary keys (`gen_random_uuid()`), `TIMESTAMPTZ` for all timestamps, and strict foreign keys. Tables are grouped by their owning module per `HLD Section 2`.

### 1.1 Enums

```sql
CREATE TYPE user_role AS ENUM ('STUDENT', 'ALUMNI', 'FACULTY', 'CRC', 'SUPER_ADMIN');
CREATE TYPE drive_type AS ENUM ('ON_CAMPUS', 'OFF_CAMPUS', 'POOL_CAMPUS');
CREATE TYPE interview_verdict AS ENUM ('SELECTED', 'REJECTED', 'WAITLISTED', 'PENDING');
CREATE TYPE post_status AS ENUM ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'FLAGGED', 'ARCHIVED');
CREATE TYPE drive_status AS ENUM ('DRAFT', 'OPEN', 'CLOSED', 'RESULTS_PUBLISHED');
CREATE TYPE flag_reason AS ENUM ('NDA_LEAK', 'ABUSIVE', 'SPAM', 'INACCURATE');
CREATE TYPE flag_status AS ENUM ('OPEN', 'RESOLVED_APPROVED', 'RESOLVED_HIDDEN');

```

### 1.2 `IdentityModule` Tables

```sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  role user_role NOT NULL DEFAULT 'STUDENT',
  sso_provider VARCHAR(50) NOT NULL,
  sso_subject_id VARCHAR(255) UNIQUE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE student_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  roll_number VARCHAR(50) UNIQUE NOT NULL,
  branch VARCHAR(50) NOT NULL,               -- e.g., 'CSE', 'IT', 'ECE'
  batch_year SMALLINT NOT NULL,              -- e.g., 2027
  current_cgpa NUMERIC(4,2) NOT NULL CHECK (current_cgpa >= 0.00 AND current_cgpa <= 10.00),
  active_backlogs SMALLINT NOT NULL DEFAULT 0 CHECK (active_backlogs >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(255) UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_student_eligibility ON student_profiles (batch_year, branch, current_cgpa, active_backlogs);
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens (user_id) WHERE revoked_at IS NULL;

```

### 1.3 `DiscussionModule` Tables

```sql
CREATE TABLE companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(150) UNIQUE NOT NULL,
  slug VARCHAR(150) UNIQUE NOT NULL,
  logo_url TEXT,
  industry VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE interview_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES users(id),
  company_id UUID NOT NULL REFERENCES companies(id),
  role_title VARCHAR(150) NOT NULL,
  drive_type drive_type NOT NULL DEFAULT 'ON_CAMPUS',
  batch_year SMALLINT NOT NULL,
  verdict interview_verdict NOT NULL,
  difficulty SMALLINT NOT NULL CHECK (difficulty BETWEEN 1 AND 5),
  is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
  status post_status NOT NULL DEFAULT 'PUBLISHED',
  summary TEXT NOT NULL,
  rounds JSONB NOT NULL,                     -- Validated against RoundSchema (Section 1.7)
  upvote_count INT NOT NULL DEFAULT 0,
  verified_by UUID REFERENCES users(id),     -- Faculty verifier (FR-2.5)
  verified_at TIMESTAMPTZ,
  search_vector TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(role_title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(summary, '')), 'B')
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(60) UNIQUE NOT NULL,          -- e.g., 'Dynamic Programming', 'Spring Boot'
  slug VARCHAR(60) UNIQUE NOT NULL
);

CREATE TABLE post_tags (
  post_id UUID NOT NULL REFERENCES interview_posts(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);

CREATE TABLE comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES interview_posts(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id),
  parent_id UUID REFERENCES comments(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
  is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE votes (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id UUID NOT NULL REFERENCES interview_posts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, post_id)
);

CREATE TABLE bookmarks (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id UUID NOT NULL REFERENCES interview_posts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, post_id)
);

-- Indexes for Faceted Search & Feeds (NFR-PERF-02)
CREATE INDEX idx_posts_search_gin ON interview_posts USING GIN (search_vector);
CREATE INDEX idx_posts_company_status ON interview_posts (company_id, status, created_at DESC);
CREATE INDEX idx_posts_filters ON interview_posts (status, verdict, difficulty, batch_year);
CREATE INDEX idx_comments_post ON comments (post_id, created_at ASC);

```

### 1.4 `PlacementModule` Tables

```sql
CREATE TABLE crc_drives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id),
  created_by UUID NOT NULL REFERENCES users(id),
  role_title VARCHAR(150) NOT NULL,
  compensation_text VARCHAR(150) NOT NULL,   -- e.g., '12 LPA CTC' or '40k/mo Stipend'
  description_md TEXT NOT NULL,
  jd_object_key TEXT,                        -- S3/R2 key for attached PDF
  application_deadline TIMESTAMPTZ NOT NULL,
  status drive_status NOT NULL DEFAULT 'DRAFT',
  -- Structured Eligibility Rules (FR-3.2)
  min_cgpa NUMERIC(4,2) NOT NULL DEFAULT 0.00,
  max_active_backlogs SMALLINT NOT NULL DEFAULT 0,
  allowed_branches TEXT[] NOT NULL,          -- e.g., ARRAY['CSE', 'IT']
  target_batches SMALLINT[] NOT NULL,        -- e.g., ARRAY[2027]
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE drive_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  drive_id UUID NOT NULL REFERENCES crc_drives(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id),
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (drive_id, student_id)
);

CREATE INDEX idx_drives_status_deadline ON crc_drives (status, application_deadline DESC);
CREATE INDEX idx_drives_branches_gin ON crc_drives USING GIN (allowed_branches);

```

### 1.5 `ModerationModule` Tables

```sql
CREATE TABLE content_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id),
  entity_type VARCHAR(20) NOT NULL CHECK (entity_type IN ('POST', 'COMMENT')),
  entity_id UUID NOT NULL,
  reason flag_reason NOT NULL,
  details TEXT,
  status flag_status NOT NULL DEFAULT 'OPEN',
  resolved_by UUID REFERENCES users(id),
  resolution_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

-- Append-only immutable audit log (FR-4.2)
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL REFERENCES users(id),
  actor_role user_role NOT NULL,
  action VARCHAR(100) NOT NULL,              -- e.g., 'DRIVE_PUBLISHED', 'POST_ARCHIVED'
  entity_type VARCHAR(50) NOT NULL,
  entity_id UUID NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_flags_status ON content_flags (status, created_at ASC);
CREATE INDEX idx_audit_entity ON audit_logs (entity_type, entity_id, created_at DESC);

```

### 1.6 `NotificationModule` Tables

```sql
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL,                 -- e.g., 'NEW_ELIGIBLE_DRIVE', 'POST_VERIFIED'
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  action_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_unread ON notifications (user_id, created_at DESC) WHERE is_read = FALSE;

```

### 1.7 `interview_posts.rounds` JSONB Contract

Validated via Zod in `packages/contracts` before database insertion:

```json
[
  {
    "roundNumber": 1,
    "type": "ONLINE_ASSESSMENT",
    "durationMinutes": 90,
    "contentMarkdown": "Two DSA problems: 1) Sliding window... 2) Dijkstra variant...",
    "mediaObjectKeys": ["uploads/posts/uuid-diagram.png"]
  }
]
```

---

## 2. State Machines

### 2.1 Interview Post Lifecycle (`post_status`)

| Current State    | Allowed Next States           | Permitted Roles                      | Trigger / Side Effects                                                                   |
| ---------------- | ----------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------- |
| `DRAFT`          | `PUBLISHED`, `PENDING_REVIEW` | Author (`STUDENT`, `ALUMNI`)         | Submit post; anonymous posts can optionally route to `PENDING_REVIEW` via system config. |
| `PENDING_REVIEW` | `PUBLISHED`, `ARCHIVED`       | `FACULTY`, `SUPER_ADMIN`             | Moderator approves or rejects; writes to `audit_logs`.                                   |
| `PUBLISHED`      | `FLAGGED`, `ARCHIVED`         | Any (Flag) / Author or Mod (Archive) | Flagging moves to moderation queue if threshold met; archiving hides from public feed.   |
| `FLAGGED`        | `PUBLISHED`, `ARCHIVED`       | `FACULTY`, `SUPER_ADMIN`             | Moderator resolves flag; writes to `audit_logs`.                                         |

### 2.2 CRC Drive Lifecycle (`drive_status`)

| Current State | Allowed Next States | Permitted Roles                   | Trigger / Side Effects                                                                    |
| ------------- | ------------------- | --------------------------------- | ----------------------------------------------------------------------------------------- |
| `DRAFT`       | `OPEN`              | `CRC`, `SUPER_ADMIN`              | Emits `DrivePublished` event → BullMQ notifies eligible students; writes to `audit_logs`. |
| `OPEN`        | `CLOSED`            | `CRC`, `SUPER_ADMIN`, System Cron | Stops new student applications once `application_deadline` passes.                        |
| `CLOSED`      | `RESULTS_PUBLISHED` | `CRC`, `SUPER_ADMIN`              | Marks drive complete; prompts selected students to share interview experiences.           |

---

## 3. REST API Contracts (`/api/v1`)

### 3.1 Standard Response & Error Format

- **Success:** `{ "data": ..., "meta": { "page": 1, "limit": 20, "total": 145 } }`
- **Error (RFC 7807):** `{ "statusCode": 403, "error": "FORBIDDEN", "message": "CGPA requirement (7.50) not met", "correlationId": "req_9f8a..." }`

### 3.2 Endpoint Specification

| Module         | Method & Path                        | Allowed Roles                  | Description                                                                                               |
| -------------- | ------------------------------------ | ------------------------------ | --------------------------------------------------------------------------------------------------------- |
| **Identity**   | `GET /auth/sso/login`                | Public                         | Redirects to University OIDC provider.                                                                    |
| **Identity**   | `GET /auth/sso/callback`             | Public                         | Validates domain, sets `HttpOnly` refresh cookie, returns JWT.                                            |
| **Identity**   | `POST /auth/refresh`                 | Authenticated                  | Rotates refresh token and issues new 15-min JWT.                                                          |
| **Identity**   | `GET /users/me`                      | Authenticated                  | Returns user info + read-only `student_profile` (if Student).                                             |
| **Identity**   | `POST /admin/students/import`        | `CRC`, `SUPER_ADMIN`           | Bulk CSV upload to upsert student CGPA/backlogs/branch (`FR-1.3`).                                        |
| **Identity**   | `POST /admin/batches/archive`        | `SUPER_ADMIN`                  | Transitions a graduating `batch_year` to `ALUMNI` (`FR-1.4`).                                             |
| **Discussion** | `GET /companies`                     | Authenticated                  | Lists companies with post counts and active drive counts.                                                 |
| **Discussion** | `GET /posts`                         | Authenticated                  | Faceted search (`?q=&companyId=&tag=&verdict=&difficulty=&verifiedOnly=&page=`).                          |
| **Discussion** | `POST /posts`                        | `STUDENT`, `ALUMNI`, `FACULTY` | Creates structured interview post (`FR-2.1`).                                                             |
| **Discussion** | `GET /posts/:id`                     | Authenticated                  | Fetches post details. Masks `author` if `is_anonymous=true` for non-Faculty/Admin (`FR-2.3`).             |
| **Discussion** | `POST /posts/:id/verify`             | `FACULTY`, `SUPER_ADMIN`       | Marks post as Faculty Verified (`FR-2.5`) + audit log.                                                    |
| **Discussion** | `POST /posts/:id/vote`               | Authenticated                  | Toggles upvote on a post.                                                                                 |
| **Discussion** | `POST /posts/:id/comments`           | Authenticated                  | Adds a top-level or nested comment (`parent_id`).                                                         |
| **Placement**  | `GET /drives`                        | Authenticated                  | Lists `OPEN` drives; computes real-time `eligibility: { isEligible, reasons[] }` for Students (`FR-3.2`). |
| **Placement**  | `GET /drives/:id`                    | Authenticated                  | Returns drive details + linked company interview posts (`FR-3.3`).                                        |
| **Placement**  | `POST /drives`                       | `CRC`, `SUPER_ADMIN`           | Creates a new drive in `DRAFT` status (`FR-3.1`).                                                         |
| **Placement**  | `PATCH /drives/:id/status`           | `CRC`, `SUPER_ADMIN`           | Transitions drive status (`DRAFT` → `OPEN` triggers notifications).                                       |
| **Placement**  | `POST /drives/:id/apply`             | `STUDENT`                      | Re-validates eligibility server-side and records application.                                             |
| **Moderation** | `POST /flags`                        | Authenticated                  | Flags a post or comment (`FR-4.1`).                                                                       |
| **Moderation** | `GET /moderation/queue`              | `FACULTY`, `SUPER_ADMIN`       | Lists `OPEN` flags and `PENDING_REVIEW` posts.                                                            |
| **Moderation** | `PATCH /moderation/flags/:id`        | `FACULTY`, `SUPER_ADMIN`       | Resolves flag (`RESOLVED_APPROVED` or `RESOLVED_HIDDEN`) + audit log.                                     |
| **Moderation** | `GET /admin/audit-logs`              | `SUPER_ADMIN`                  | Paginated, filterable view of immutable `audit_logs` (`FR-4.2`).                                          |
| **Media**      | `POST /media/presign`                | Authenticated                  | Returns 60s S3/R2 presigned `PUT` URL after MIME/size check (`ADR-004`).                                  |
| **System**     | `GET /health/live` & `/health/ready` | Public                         | Liveness/readiness probes (checks PostgreSQL & Redis connectivity).                                       |

---
