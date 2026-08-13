import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import type { ConversionJob } from "../types.js";

export class JobStore {
  private readonly jobs = new Map<string, ConversionJob>();

  create(mediaId: string) {
    const now = Date.now();
    const job: ConversionJob = { id: `job_${randomUUID()}`, mediaId, status: "queued", createdAt: now, updatedAt: now };
    this.jobs.set(job.id, job);
    return job;
  }
  get(id: string) { return this.jobs.get(id); }
  update(id: string, patch: Partial<ConversionJob>) {
    const job = this.jobs.get(id);
    if (!job) return;
    Object.assign(job, patch, { updatedAt: Date.now() });
  }
  async cleanup(ttlMs: number) {
    const cutoff = Date.now() - ttlMs;
    for (const [id, job] of this.jobs) {
      if (job.createdAt >= cutoff) continue;
      if (job.outputPath) await unlink(job.outputPath).catch(() => undefined);
      job.status = "expired";
      this.jobs.delete(id);
    }
  }
}
