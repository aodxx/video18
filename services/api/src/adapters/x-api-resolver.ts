import { normalizeXUrl } from "../url-parser.js";
import type { MediaItem, ResolvedPost } from "../types.js";
import type { MediaResolver } from "./media-resolver.js";

type XApiMedia = {
  media_key: string;
  type: "photo" | "video" | "animated_gif";
  url?: string;
  preview_image_url?: string;
  width?: number;
  height?: number;
  duration_ms?: number;
  variants?: Array<{ bitrate?: number; content_type?: string; url: string }>;
};

function normalizeMedia(media: XApiMedia): MediaItem {
  const videos = media.variants
    ?.filter((variant) => variant.content_type === "video/mp4")
    .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))
    .map((variant) => ({
      format: "mp4",
      quality: media.height ? `${media.height}p` : variant.bitrate ? `${Math.round(variant.bitrate / 1000)} kbps` : "Auto",
      bitrate: variant.bitrate,
      mimeType: variant.content_type,
      url: variant.url,
    }));
  const photos = media.url ? [{ format: "jpg", quality: "Original", mimeType: "image/jpeg", url: media.url }] : undefined;
  return {
    id: media.media_key,
    type: media.type === "animated_gif" ? "animated" : media.type,
    thumbnail: media.preview_image_url ?? media.url,
    width: media.width,
    height: media.height,
    durationMs: media.duration_ms,
    variants: videos?.length ? videos : photos,
  };
}

export class XApiResolver implements MediaResolver {
  constructor(private readonly bearerToken: string) {}

  canHandle(url: string) {
    try { normalizeXUrl(url); return true; } catch { return false; }
  }

  async resolve(url: string): Promise<ResolvedPost> {
    if (!this.bearerToken) throw new Error("RESOLVER_NOT_CONFIGURED");
    const { postId } = normalizeXUrl(url);
    const params = new URLSearchParams({
      expansions: "author_id,attachments.media_keys",
      "tweet.fields": "text,attachments,author_id",
      "user.fields": "name,username",
      "media.fields": "media_key,type,url,preview_image_url,width,height,duration_ms,variants",
    });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    let response: Response;
    try {
      response = await fetch(`https://api.x.com/2/tweets/${postId}?${params}`, {
        headers: { Authorization: `Bearer ${this.bearerToken}` }, signal: controller.signal,
      });
    } finally { clearTimeout(timeout); }
    if (response.status === 404) throw new Error("POST_NOT_FOUND");
    if (response.status === 401 || response.status === 403) throw new Error("POST_PRIVATE");
    if (response.status === 429) throw new Error("RATE_LIMITED");
    if (!response.ok) throw new Error("RESOLVE_FAILED");
    const payload = await response.json() as {
      data?: { id: string; text?: string };
      includes?: { users?: Array<{ username?: string; name?: string }>; media?: XApiMedia[] };
    };
    const media = (payload.includes?.media ?? []).map(normalizeMedia).filter((item) => item.variants?.length);
    if (!media.length) throw new Error("NO_MEDIA_FOUND");
    const author = payload.includes?.users?.[0];
    return { platform: "x", postId, text: payload.data?.text, author: { username: author?.username, displayName: author?.name }, media };
  }
}
