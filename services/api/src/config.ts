import path from "node:path";

function positiveInt(name: string, fallback: number) {
  const value = Number(process.env[name] ?? fallback);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

export const config = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: positiveInt("PORT", 8080),
  appOrigin: process.env.APP_ORIGIN ?? "http://localhost:3000",
  xBearerToken: process.env.X_BEARER_TOKEN ?? "",
  tempDir: path.resolve(process.env.TEMP_DIR ?? "/tmp/x-media-downloader"),
  tempFileTtlMs: positiveInt("TEMP_FILE_TTL_MS", 20 * 60_000),
  maxMediaSizeBytes: positiveInt("MAX_MEDIA_SIZE_BYTES", 500 * 1024 * 1024),
  maxConcurrentConversions: positiveInt("MAX_CONCURRENT_CONVERSIONS", 3),
  resolveRateLimit: positiveInt("RESOLVE_RATE_LIMIT", 30),
  jobTimeoutMs: positiveInt("JOB_TIMEOUT_MS", 5 * 60_000),
};
