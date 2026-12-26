-- GradAgora Initial Schema Migration (0001_initial_schema.sql)
-- Source of Truth: /docs/03-LLD-Schema-and-API.md Sections 1.1 - 1.6
-- Note: Preserves exact enums, tables, JSONB columns, TSVECTOR generated column, and indexes.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1.1 Enums
CREATE TYPE user_role AS ENUM ('STUDENT', 'ALUMNI', 'FACULTY', 'CRC', 'SUPER_ADMIN');
CREATE TYPE drive_type AS ENUM ('ON_CAMPUS', 'OFF_CAMPUS', 'POOL_CAMPUS');
CREATE TYPE interview_verdict AS ENUM ('SELECTED', 'REJECTED', 'WAITLISTED', 'PENDING');
CREATE TYPE post_status AS ENUM ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'FLAGGED', 'ARCHIVED');
CREATE TYPE drive_status AS ENUM ('DRAFT', 'OPEN', 'CLOSED', 'RESULTS_PUBLISHED');
CREATE TYPE flag_reason AS ENUM ('NDA_LEAK', 'ABUSIVE', 'SPAM', 'INACCURATE');
CREATE TYPE flag_status AS ENUM ('OPEN', 'RESOLVED_APPROVED', 'RESOLVED_HIDDEN');

-- 1.2 IdentityModule Tables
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
  branch VARCHAR(50) NOT NULL,
  batch_year SMALLINT NOT NULL,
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

-- 1.3 DiscussionModule Tables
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
  rounds JSONB NOT NULL,
  upvote_count INT NOT NULL DEFAULT 0,
  verified_by UUID REFERENCES users(id),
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
  name VARCHAR(60) UNIQUE NOT NULL,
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

CREATE INDEX idx_posts_search_gin ON interview_posts USING GIN (search_vector);
CREATE INDEX idx_posts_company_status ON interview_posts (company_id, status, created_at DESC);
CREATE INDEX idx_posts_filters ON interview_posts (status, verdict, difficulty, batch_year);
CREATE INDEX idx_comments_post ON comments (post_id, created_at ASC);

-- 1.4 PlacementModule Tables
CREATE TABLE crc_drives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id),
  created_by UUID NOT NULL REFERENCES users(id),
  role_title VARCHAR(150) NOT NULL,
  compensation_text VARCHAR(150) NOT NULL,
  description_md TEXT NOT NULL,
  jd_object_key TEXT,
  application_deadline TIMESTAMPTZ NOT NULL,
  status drive_status NOT NULL DEFAULT 'DRAFT',
  min_cgpa NUMERIC(4,2) NOT NULL DEFAULT 0.00,
  max_active_backlogs SMALLINT NOT NULL DEFAULT 0,
  allowed_branches TEXT[] NOT NULL,
  target_batches SMALLINT[] NOT NULL,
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

-- 1.5 ModerationModule Tables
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

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL REFERENCES users(id),
  actor_role user_role NOT NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id UUID NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_flags_status ON content_flags (status, created_at ASC);
CREATE INDEX idx_audit_entity ON audit_logs (entity_type, entity_id, created_at DESC);

-- 1.6 NotificationModule Tables
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  action_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_unread ON notifications (user_id, created_at DESC) WHERE is_read = FALSE;
