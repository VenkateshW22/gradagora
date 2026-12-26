#!/usr/bin/env bash
set -euo pipefail

# GradAgora — Cloud Run Deployment Script (asia-south1)
# Required environment variables:
#   GCP_PROJECT_ID, NEXT_PUBLIC_API_URL, ALLOWED_EMAIL_DOMAINS, CORS_ORIGIN
#
# Optional infrastructure variables (omit for $0/mo free-tier external Postgres/Redis/R2):
#   CLOUDSQL_INSTANCE, VPC_NETWORK, VPC_SUBNET
#   API_MIN_INSTANCES (default: 0), API_MAX_INSTANCES (default: 10)
#   API_NO_CPU_THROTTLING (default: false)
#   S3_ENDPOINT, S3_BUCKET, S3_REGION, S3_FORCE_PATH_STYLE
#   OIDC_ISSUER_URL, OIDC_CLIENT_ID, OIDC_REDIRECT_URI

: "${GCP_PROJECT_ID:?GCP_PROJECT_ID is required}"
: "${NEXT_PUBLIC_API_URL:?NEXT_PUBLIC_API_URL is required}"
: "${ALLOWED_EMAIL_DOMAINS:?ALLOWED_EMAIL_DOMAINS is required}"
: "${CORS_ORIGIN:?CORS_ORIGIN is required}"

GCP_REGION="${GCP_REGION:-asia-south1}"
ARTIFACT_REPO="${ARTIFACT_REPO:-gradagora}"
CLOUDSQL_INSTANCE="${CLOUDSQL_INSTANCE:-}"
VPC_NETWORK="${VPC_NETWORK:-}"
VPC_SUBNET="${VPC_SUBNET:-}"
API_MIN_INSTANCES="${API_MIN_INSTANCES:-0}"
API_MAX_INSTANCES="${API_MAX_INSTANCES:-10}"
API_NO_CPU_THROTTLING="${API_NO_CPU_THROTTLING:-false}"
WEB_APP_URL="${WEB_APP_URL:-$CORS_ORIGIN}"
S3_ENDPOINT="${S3_ENDPOINT:-https://storage.googleapis.com}"
S3_REGION="${S3_REGION:-auto}"
S3_BUCKET="${S3_BUCKET:-gradagora-media}"
S3_FORCE_PATH_STYLE="${S3_FORCE_PATH_STYLE:-true}"
OIDC_ISSUER_URL="${OIDC_ISSUER_URL:-}"
OIDC_CLIENT_ID="${OIDC_CLIENT_ID:-}"
OIDC_REDIRECT_URI="${OIDC_REDIRECT_URI:-}"

GIT_SHA="$(git rev-parse --short HEAD)"
REGISTRY="${GCP_REGION}-docker.pkg.dev/${GCP_PROJECT_ID}/${ARTIFACT_REPO}"
API_IMAGE_SHA="${REGISTRY}/gradagora-api:${GIT_SHA}"
API_IMAGE_LATEST="${REGISTRY}/gradagora-api:latest"
WEB_IMAGE_SHA="${REGISTRY}/gradagora-web:${GIT_SHA}"
WEB_IMAGE_LATEST="${REGISTRY}/gradagora-web:latest"

echo "==> [1/4] Building & pushing Docker images (${GIT_SHA}) to ${REGISTRY}"
gcloud auth configure-docker "${GCP_REGION}-docker.pkg.dev" --quiet

docker build \
  --platform linux/amd64 \
  -f apps/api/Dockerfile \
  -t "${API_IMAGE_SHA}" \
  -t "${API_IMAGE_LATEST}" \
  .
docker push "${API_IMAGE_SHA}"
docker push "${API_IMAGE_LATEST}"

docker build \
  --platform linux/amd64 \
  -f apps/web/Dockerfile \
  --build-arg "NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}" \
  -t "${WEB_IMAGE_SHA}" \
  -t "${WEB_IMAGE_LATEST}" \
  .
docker push "${WEB_IMAGE_SHA}"
docker push "${WEB_IMAGE_LATEST}"

echo "==> [2/4] Updating & executing gradagora-migrate Cloud Run Job"
MIGRATE_EXTRA_ARGS=()
if [[ -n "${CLOUDSQL_INSTANCE}" ]]; then
  MIGRATE_EXTRA_ARGS+=(--set-cloudsql-instances="${CLOUDSQL_INSTANCE}")
fi

if gcloud run jobs describe gradagora-migrate --project="${GCP_PROJECT_ID}" --region="${GCP_REGION}" >/dev/null 2>&1; then
  gcloud run jobs update gradagora-migrate \
    --project="${GCP_PROJECT_ID}" \
    --region="${GCP_REGION}" \
    --image="${API_IMAGE_SHA}" \
    --command="node" \
    --args="apps/api/dist/db/migrate.js" \
    --set-secrets="DATABASE_URL=DATABASE_URL:latest" \
    ${MIGRATE_EXTRA_ARGS[@]+"${MIGRATE_EXTRA_ARGS[@]}"}
else
  gcloud run jobs create gradagora-migrate \
    --project="${GCP_PROJECT_ID}" \
    --region="${GCP_REGION}" \
    --image="${API_IMAGE_SHA}" \
    --command="node" \
    --args="apps/api/dist/db/migrate.js" \
    --set-secrets="DATABASE_URL=DATABASE_URL:latest" \
    --max-retries=1 \
    --task-timeout=300s \
    ${MIGRATE_EXTRA_ARGS[@]+"${MIGRATE_EXTRA_ARGS[@]}"}
fi

gcloud run jobs execute gradagora-migrate \
  --project="${GCP_PROJECT_ID}" \
  --region="${GCP_REGION}" \
  --wait

echo "==> [3/4] Deploying gradagora-api to Cloud Run"
API_EXTRA_ARGS=()
if [[ "${API_NO_CPU_THROTTLING}" == "true" ]]; then
  API_EXTRA_ARGS+=(--no-cpu-throttling)
fi
if [[ -n "${CLOUDSQL_INSTANCE}" ]]; then
  API_EXTRA_ARGS+=(--add-cloudsql-instances="${CLOUDSQL_INSTANCE}")
fi
if [[ -n "${VPC_NETWORK}" && -n "${VPC_SUBNET}" ]]; then
  API_EXTRA_ARGS+=(--network="${VPC_NETWORK}" --subnet="${VPC_SUBNET}" --vpc-egress=private-ranges-only)
fi

gcloud run deploy gradagora-api \
  --project="${GCP_PROJECT_ID}" \
  --region="${GCP_REGION}" \
  --image="${API_IMAGE_SHA}" \
  --platform=managed \
  --port=8080 \
  --min-instances="${API_MIN_INSTANCES}" \
  --max-instances="${API_MAX_INSTANCES}" \
  --allow-unauthenticated \
  --set-env-vars="^@^NODE_ENV=production@COOKIE_SECURE=true@LOG_LEVEL=info@ALLOWED_EMAIL_DOMAINS=${ALLOWED_EMAIL_DOMAINS}@CORS_ORIGIN=${CORS_ORIGIN}@WEB_APP_URL=${WEB_APP_URL}@S3_ENDPOINT=${S3_ENDPOINT}@S3_REGION=${S3_REGION}@S3_BUCKET=${S3_BUCKET}@S3_FORCE_PATH_STYLE=${S3_FORCE_PATH_STYLE}@OIDC_ISSUER_URL=${OIDC_ISSUER_URL}@OIDC_CLIENT_ID=${OIDC_CLIENT_ID}@OIDC_REDIRECT_URI=${OIDC_REDIRECT_URI}" \
  --set-secrets="JWT_SECRET=JWT_SECRET:latest,DATABASE_URL=DATABASE_URL:latest,REDIS_URL=REDIS_URL:latest,S3_ACCESS_KEY=S3_ACCESS_KEY:latest,S3_SECRET_KEY=S3_SECRET_KEY:latest,OIDC_CLIENT_SECRET=OIDC_CLIENT_SECRET:latest" \
  ${API_EXTRA_ARGS[@]+"${API_EXTRA_ARGS[@]}"}

echo "==> [4/4] Deploying gradagora-web to Cloud Run"
gcloud run deploy gradagora-web \
  --project="${GCP_PROJECT_ID}" \
  --region="${GCP_REGION}" \
  --image="${WEB_IMAGE_SHA}" \
  --platform=managed \
  --port=8080 \
  --min-instances=0 \
  --max-instances=5 \
  --allow-unauthenticated \
  --set-env-vars="NODE_ENV=production"

echo "==> Deployment complete (${GIT_SHA})."
