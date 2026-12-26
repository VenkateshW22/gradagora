# GradAgora — Cloud Run Deployment Runbook (`asia-south1`)

**Baseline:** `v1.0.0`  
**Traces To:** [02-HLD-and-ADRs.md](file:///Users/venkateshk22/Documents/gradagora/docs/02-HLD-and-ADRs.md), [04-UAT-and-Release-Checklist.md](file:///Users/venkateshk22/Documents/gradagora/docs/04-UAT-and-Release-Checklist.md)

---

## 1. One-Time GCP Prerequisites

Set your project and region variables:

```bash
export GCP_PROJECT_ID="your-gcp-project-id"
export GCP_REGION="asia-south1"
export ARTIFACT_REPO="gradagora"
```

### 1.1 Enable Required GCP APIs

```bash
gcloud services enable \
  run.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com \
  sqladmin.googleapis.com \
  redis.googleapis.com \
  compute.googleapis.com \
  --project="${GCP_PROJECT_ID}"
```

### 1.2 Artifact Registry Repository

```bash
gcloud artifacts repositories create "${ARTIFACT_REPO}" \
  --repository-format=docker \
  --location="${GCP_REGION}" \
  --description="GradAgora container images" \
  --project="${GCP_PROJECT_ID}"
```

### 1.3 Cloud SQL PostgreSQL 16 (PITR Enabled)

```bash
gcloud sql instances create gradagora-pg \
  --database-version=POSTGRES_16 \
  --region="${GCP_REGION}" \
  --tier=db-custom-2-7680 \
  --storage-type=SSD \
  --storage-size=50GB \
  --storage-auto-increase \
  --enable-point-in-time-recovery \
  --backup-start-time=20:30 \
  --project="${GCP_PROJECT_ID}"

gcloud sql databases create gradagora --instance=gradagora-pg --project="${GCP_PROJECT_ID}"
gcloud sql users create gradagora --instance=gradagora-pg --password="<STRONG_DB_PASSWORD>" --project="${GCP_PROJECT_ID}"
```

### 1.4 Memorystore Redis 7 (`noeviction` for BullMQ)

```bash
gcloud redis instances create gradagora-redis \
  --region="${GCP_REGION}" \
  --tier=standard \
  --size=1 \
  --redis-version=redis_7_2 \
  --redis-config=maxmemory-policy=noeviction \
  --network=default \
  --project="${GCP_PROJECT_ID}"
```

### 1.5 Private GCS Bucket (S3 Interoperability + CORS)

Create a private bucket and enable S3 Interoperability HMAC keys in **Cloud Storage → Settings → Interoperability**:

```bash
gcloud storage buckets create gs://gradagora-media-prod \
  --location="${GCP_REGION}" \
  --uniform-bucket-level-access \
  --public-access-prevention=enforced \
  --project="${GCP_PROJECT_ID}"
```

Apply bucket CORS so direct browser presigned `PUT`/`GET` requests work cleanly:

```json
[
  {
    "origin": ["https://gradagora.university.edu"],
    "method": ["GET", "PUT", "OPTIONS"],
    "responseHeader": ["Content-Type", "ETag"],
    "maxAgeSeconds": 3600
  }
]
```

```bash
gcloud storage buckets update gs://gradagora-media-prod --cors-file=cors.json
```

### 1.6 Secret Manager Secrets

```bash
for SECRET in JWT_SECRET DATABASE_URL REDIS_URL S3_ACCESS_KEY S3_SECRET_KEY OIDC_CLIENT_SECRET METRICS_BEARER_TOKEN SMTP_PASS; do
  gcloud secrets create "${SECRET}" --replication-policy="automatic" --project="${GCP_PROJECT_ID}"
done

# Example values (replace placeholders before running):
printf '%s' "$(openssl rand -base64 48)" | gcloud secrets versions add JWT_SECRET --data-file=-
printf '%s' "postgresql://gradagora:<DB_PASS>@/gradagora?host=/cloudsql/${GCP_PROJECT_ID}:${GCP_REGION}:gradagora-pg" | gcloud secrets versions add DATABASE_URL --data-file=-
printf '%s' "redis://<REDIS_PRIVATE_IP>:6379" | gcloud secrets versions add REDIS_URL --data-file=-
printf '%s' "<HMAC_ACCESS_KEY>" | gcloud secrets versions add S3_ACCESS_KEY --data-file=-
printf '%s' "<HMAC_SECRET_KEY>" | gcloud secrets versions add S3_SECRET_KEY --data-file=-
printf '%s' "<OIDC_CLIENT_SECRET>" | gcloud secrets versions add OIDC_CLIENT_SECRET --data-file=-
printf '%s' "$(openssl rand -base64 32)" | gcloud secrets versions add METRICS_BEARER_TOKEN --data-file=-
printf '%s' "<SMTP_APP_PASSWORD>" | gcloud secrets versions add SMTP_PASS --data-file=-
```

For production email alerts (`FR-3.4`), also set these Cloud Run env vars on `gradagora-api`:
- `EMAIL_PROVIDER=smtp`
- `SMTP_HOST`, `SMTP_PORT` (`587` or `465`), `SMTP_SECURE` (`false` or `true`), `SMTP_USER`, `SMTP_FROM`
- Bind `SMTP_PASS=SMTP_PASS:latest` via `--set-secrets` (defaults safely to `ConsoleEmailProvider` if `EMAIL_PROVIDER` is unset).

Grant the Cloud Run runtime service account `roles/secretmanager.secretAccessor` and `roles/cloudsql.client`.

---

## 2. Same-Origin Routing (`SameSite=Strict` Refresh Cookies)

Because `NFR-SEC-01` enforces `HttpOnly`, `Secure`, `SameSite=Strict` refresh cookies, serve both frontend and API under the **same domain** (e.g., `https://gradagora.university.edu`):

- `/api/*` → Cloud Run service `gradagora-api`
- `/*` → Cloud Run service `gradagora-web`

Configure this using either:
- **GCP Global External Application Load Balancer** with serverless NEGs + URL map path rules (`/api/*` → API NEG, default → Web NEG), or
- **Cloudflare** proxying `/api/*` to the `gradagora-api` Cloud Run URL and `/*` to `gradagora-web`.

---

## 3. Deploying Updates

```bash
export CLOUDSQL_INSTANCE="${GCP_PROJECT_ID}:${GCP_REGION}:gradagora-pg"
export VPC_NETWORK="default"
export VPC_SUBNET="default"
export NEXT_PUBLIC_API_URL="https://gradagora.university.edu/api/v1"
export ALLOWED_EMAIL_DOMAINS="university.edu"
export CORS_ORIGIN="https://gradagora.university.edu"
export WEB_APP_URL="https://gradagora.university.edu"
export S3_ENDPOINT="https://storage.googleapis.com"
export S3_BUCKET="gradagora-media-prod"
export S3_REGION="auto"
export OIDC_ISSUER_URL="https://accounts.google.com"
export OIDC_CLIENT_ID="<YOUR_CLIENT_ID>"
export OIDC_REDIRECT_URI="https://gradagora.university.edu/api/v1/auth/sso/callback"

./scripts/deploy-cloud-run.sh
```

The script automatically runs `gradagora-migrate` (`node apps/api/dist/db/migrate.js`) to completion **before** deploying the new `gradagora-api` revision.
