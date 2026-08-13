import type { ResolvedPost } from "../types.js";

type RegisteredMedia = { id: string; url: string; format: string; createdAt: number };

export class MediaRegistry {
  private readonly records = new Map<string, RegisteredMedia>();

  register(post: ResolvedPost) {
    const now = Date.now();
    for (const media of post.media) {
      const best = media.variants?.[0];
      if (best) this.records.set(media.id, { id: media.id, url: best.url, format: best.format, createdAt: now });
    }
  }

  get(mediaId: string) { return this.records.get(mediaId); }

  cleanup(ttlMs: number) {
    const cutoff = Date.now() - ttlMs;
    for (const [id, record] of this.records) if (record.createdAt < cutoff) this.records.delete(id);
  }
}
