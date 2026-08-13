#!/usr/bin/env bash
set -euo pipefail

: "${GOOGLE_CLOUD_PROJECT:?Set GOOGLE_CLOUD_PROJECT first}"
: "${APP_ORIGIN:?Set APP_ORIGIN to the PWA origin first}"

gcloud run deploy x-media-downloader-api \
  --project "$GOOGLE_CLOUD_PROJECT" \
  --region asia-southeast1 \
  --source . \
  --allow-unauthenticated \
  --port 8080 \
  --cpu 2 \
  --memory 2Gi \
  --concurrency 3 \
  --timeout 300 \
  --no-cpu-throttling \
  --update-env-vars "APP_ORIGIN=$APP_ORIGIN,TEMP_FILE_TTL_MS=1200000,MAX_MEDIA_SIZE_BYTES=524288000,MAX_CONCURRENT_CONVERSIONS=3,JOB_TIMEOUT_MS=300000" \
  --set-secrets "X_BEARER_TOKEN=x-media-x-bearer-token:latest"
