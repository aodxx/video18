import Fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import archiver from "archiver";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { config } from "./config.js";
import { normalizeError } from "./errors.js";
import { XApiResolver } from "./adapters/x-api-resolver.js";
import { MediaRegistry } from "./services/media-registry.js";
import { JobStore } from "./services/job-store.js";
import { downloadMedia } from "./services/safe-download.js";
import { convertToMp3 } from "./services/converter.js";

await mkdir(config.tempDir, { recursive: true, mode: 0o700 });

const app = Fastify({
  logger: { level: config.nodeEnv === "production" ? "info" : "debug" },
  bodyLimit: 64 * 1024,
  requestTimeout: config.jobTimeoutMs + 5_000,
  genReqId: () => randomUUID(),
});

await app.register(cors, { origin: config.appOrigin, methods: ["GET", "POST"] });
await app.register(rateLimit, { max: config.resolveRateLimit, timeWindow: "1 minute" });

const resolver = new XApiResolver(config.xBearerToken);
const registry = new MediaRegistry();
const jobs = new JobStore();
let activeConversions = 0;
const conversionWaiters: Array<() => void> = [];

async function acquireConversionSlot() {
  if (activeConversions < config.maxConcurrentConversions) { activeConversions += 1; return; }
  await new Promise<void>((resolve) => conversionWaiters.push(resolve));
  activeConversions += 1;
}

function releaseConversionSlot() {
  activeConversions = Math.max(0, activeConversions - 1);
  conversionWaiters.shift()?.();
}

function tempPath(prefix: string, extension: string) {
  const safeExtension = extension.replace(/[^a-z0-9]/gi, "").slice(0, 8) || "bin";
  return path.join(config.tempDir, `${prefix}-${randomUUID()}.${safeExtension}`);
}

async function runConversion(jobId: string, mediaId: string) {
  const media = registry.get(mediaId);
  if (!media) { jobs.update(jobId, { status: "failed", errorCode: "MEDIA_EXPIRED" }); return; }
  await acquireConversionSlot();
  const inputPath = tempPath("source", media.format);
  const outputPath = tempPath("audio", "mp3");
  jobs.update(jobId, { status: "processing" });
  try {
    await downloadMedia(media.url, inputPath, config.maxMediaSizeBytes);
    await convertToMp3(inputPath, outputPath, config.jobTimeoutMs);
    jobs.update(jobId, { status: "completed", outputPath });
  } catch (error) {
    const normalized = normalizeError(error);
    jobs.update(jobId, { status: "failed", errorCode: normalized.code });
    await unlink(outputPath).catch(() => undefined);
  } finally {
    await unlink(inputPath).catch(() => undefined);
    releaseConversionSlot();
  }
}

app.get("/api/health", async () => ({
  ok: true,
  service: "x-media-downloader-api",
  version: "1.0.0",
  resolverConfigured: Boolean(config.xBearerToken),
  ffmpeg: true,
}));

app.post<{ Body: { url?: string } }>("/api/resolve", async (request, reply) => {
  try {
    if (!request.body?.url || request.body.url.length > 500) throw new Error("INVALID_URL");
    const post = await resolver.resolve(request.body.url);
    registry.register(post);
    return { ok: true, data: post };
  } catch (error) {
    const normalized = normalizeError(error);
    return reply.code(normalized.status).send({ ok: false, error: { code: normalized.code, message: normalized.message } });
  }
});

app.post<{ Body: { mediaId?: string; format?: string } }>("/api/convert/audio", async (request, reply) => {
  const { mediaId, format } = request.body ?? {};
  if (!mediaId || format !== "mp3") return reply.code(400).send({ ok: false, error: { code: "INVALID_REQUEST", message: "ต้องระบุ mediaId และ format=mp3" } });
  if (!registry.get(mediaId)) return reply.code(410).send({ ok: false, error: { code: "MEDIA_EXPIRED", message: "กรุณาวิเคราะห์โพสต์ใหม่" } });
  const job = jobs.create(mediaId);
  setImmediate(() => void runConversion(job.id, mediaId));
  return reply.code(202).send({ ok: true, data: { jobId: job.id, status: job.status } });
});

app.get<{ Params: { jobId: string } }>("/api/jobs/:jobId", async (request, reply) => {
  const job = jobs.get(request.params.jobId);
  if (!job) return reply.code(404).send({ ok: false, error: { code: "JOB_NOT_FOUND", message: "ไม่พบงานนี้หรือหมดอายุแล้ว" } });
  return {
    ok: true,
    data: {
      status: job.status,
      errorCode: job.errorCode,
      downloadUrl: job.status === "completed" ? `/api/download/${job.id}` : undefined,
    },
  };
});

app.get<{ Params: { jobId: string } }>("/api/download/:jobId", async (request, reply) => {
  const job = jobs.get(request.params.jobId);
  if (!job?.outputPath || job.status !== "completed") return reply.code(410).send({ ok: false, error: { code: "MEDIA_EXPIRED", message: "ไฟล์ยังไม่พร้อมหรือหมดอายุแล้ว" } });
  const file = await stat(job.outputPath).catch(() => null);
  if (!file) return reply.code(410).send({ ok: false, error: { code: "MEDIA_EXPIRED", message: "ไฟล์หมดอายุแล้ว" } });
  reply.header("Content-Type", "audio/mpeg");
  reply.header("Content-Length", file.size);
  reply.header("Content-Disposition", `attachment; filename="x-media-${job.mediaId.replace(/[^a-zA-Z0-9_-]/g, "_")}.mp3"`);
  return reply.send(createReadStream(job.outputPath));
});

app.post<{ Body: { mediaIds?: string[] } }>("/api/download/bundle", async (request, reply) => {
  const ids = [...new Set(request.body?.mediaIds ?? [])].slice(0, 20);
  if (ids.length < 2) return reply.code(400).send({ ok: false, error: { code: "INVALID_REQUEST", message: "เลือกอย่างน้อย 2 รายการ" } });
  const records = ids.map((id) => registry.get(id));
  if (records.some((record) => !record)) return reply.code(410).send({ ok: false, error: { code: "MEDIA_EXPIRED", message: "สื่อบางรายการหมดอายุแล้ว" } });
  const zipPath = tempPath("bundle", "zip");
  const downloaded: string[] = [];
  try {
    const output = createWriteStream(zipPath, { flags: "wx", mode: 0o600 });
    const archive = archiver("zip", { zlib: { level: 0 } });
    const completion = pipeline(archive, output);
    for (const record of records) {
      if (!record) continue;
      const sourcePath = tempPath("bundle-item", record.format);
      downloaded.push(sourcePath);
      await downloadMedia(record.url, sourcePath, config.maxMediaSizeBytes);
      archive.file(sourcePath, { name: `x-media-${record.id.replace(/[^a-zA-Z0-9_-]/g, "_")}.${record.format}` });
    }
    await archive.finalize();
    await completion;
    const file = await stat(zipPath);
    reply.header("Content-Type", "application/zip");
    reply.header("Content-Length", file.size);
    reply.header("Content-Disposition", "attachment; filename=\"x-media-download.zip\"");
    return reply.send(createReadStream(zipPath));
  } catch (error) {
    const normalized = normalizeError(error);
    return reply.code(normalized.status).send({ ok: false, error: { code: normalized.code, message: normalized.message } });
  } finally {
    for (const file of downloaded) await unlink(file).catch(() => undefined);
    setTimeout(() => void unlink(zipPath).catch(() => undefined), 60_000).unref();
  }
});

setInterval(() => {
  registry.cleanup(config.tempFileTtlMs);
  void jobs.cleanup(config.tempFileTtlMs);
}, Math.min(config.tempFileTtlMs, 60_000)).unref();

app.addHook("onResponse", async (request, reply) => {
  request.log.info({ requestId: request.id, endpoint: request.routeOptions.url, status: reply.statusCode, durationMs: reply.elapsedTime });
});

await app.listen({ host: "0.0.0.0", port: config.port });
