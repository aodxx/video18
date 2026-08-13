import { normalizeXUrl } from "../../../lib/x-url";
import type { MediaItem, ResolvedPost } from "../../../lib/media";
import { proxyJson } from "../../../lib/backend";

export const runtime = "edge";
type XApiMedia = {
  media_key: string; type: "photo" | "video" | "animated_gif"; url?: string; preview_image_url?: string;
  width?: number; height?: number; duration_ms?: number;
  variants?: Array<{ bitrate?: number; content_type?: string; url: string }>;
};

const messages: Record<string, string> = {
  INVALID_URL: "รูปแบบลิงก์ไม่ถูกต้อง กรุณาใช้ลิงก์โพสต์ที่มี /status/ ตามด้วยหมายเลขโพสต์",
  UNSUPPORTED_PLATFORM: "รองรับเฉพาะลิงก์จาก x.com และ twitter.com เท่านั้น",
  POST_NOT_FOUND: "ไม่พบโพสต์นี้ หรือโพสต์อาจถูกลบแล้ว",
  POST_PRIVATE: "โพสต์นี้ไม่สามารถเข้าถึงแบบสาธารณะได้",
  NO_MEDIA_FOUND: "ไม่พบวิดีโอ รูปภาพ หรือ GIF ในโพสต์นี้",
  RESOLVE_FAILED: "ระบบ Resolver สำหรับ X จริงยังไม่ได้เชื่อมต่อ กรุณาใช้ปุ่มดูตัวอย่าง หรือตั้งค่า X_BEARER_TOKEN",
  RATE_LIMITED: "มีคำขอมากเกินไป กรุณารอสักครู่แล้วลองใหม่",
};
const requests = new Map<string, { count: number; resetAt: number }>();
function rateLimited(request: Request) {
  const ip = request.headers.get("cf-connecting-ip") || "local"; const now = Date.now(); const record = requests.get(ip);
  if (!record || now > record.resetAt) { requests.set(ip, { count: 1, resetAt: now + 60_000 }); return false; }
  record.count += 1; return record.count > 30;
}
function errorResponse(code: string, status = 400) {
  return Response.json({ ok: false, error: { code, message: messages[code] || "เกิดข้อผิดพลาดภายในระบบ" } }, { status });
}
function qualityFrom(media: XApiMedia, bitrate?: number) {
  if (!media.height) return bitrate ? `${Math.round(bitrate / 1000)} kbps` : "Auto"; return `${media.height}p`;
}
function normalizeMedia(media: XApiMedia): MediaItem {
  const directVariants = media.variants?.filter((variant) => variant.content_type === "video/mp4")
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))
    .map((variant) => ({ format: "mp4", quality: qualityFrom(media, variant.bitrate), bitrate: variant.bitrate, mimeType: variant.content_type, url: variant.url }));
  const photoVariant = media.url ? [{ format: media.url.includes("format=png") ? "png" : "jpg", quality: "Original", mimeType: "image/jpeg", url: media.url }] : undefined;
  return { id: media.media_key, type: media.type === "animated_gif" ? "animated" : media.type, thumbnail: media.preview_image_url || media.url,
    width: media.width, height: media.height, durationMs: media.duration_ms, variants: directVariants?.length ? directVariants : photoVariant };
}
function demoPost(postId: string): ResolvedPost {
  return { platform: "x", postId, demo: true, author: { username: "travelnotes", displayName: "Travel Notes" },
    text: "ทริปสั้น ๆ ที่เต็มไปด้วยวิวดี ๆ และความทรงจำ — เลือกดาวน์โหลดวิดีโอหรือรูปภาพที่ต้องการได้เลย",
    media: [
      { id: "demo-video", type: "video", thumbnail: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80",
        width: 1920, height: 1080, durationMs: 30000, variants: [
          { format: "mp4", quality: "1080p", bitrate: 2176000, mimeType: "video/mp4", url: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4" },
          { format: "mp4", quality: "720p", bitrate: 832000, mimeType: "video/mp4", url: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4" },
        ] },
      { id: "demo-photo", type: "photo", thumbnail: "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1200&q=80",
        width: 1600, height: 1067, variants: [{ format: "jpg", quality: "Original", mimeType: "image/jpeg", url: "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1600&q=90" }] },
    ] };
}
async function resolveWithXApi(postId: string, token: string): Promise<ResolvedPost> {
  const params = new URLSearchParams({ expansions: "author_id,attachments.media_keys", "tweet.fields": "text,attachments,author_id",
    "user.fields": "name,username", "media.fields": "media_key,type,url,preview_image_url,width,height,duration_ms,variants" });
  const response = await fetch(`https://api.x.com/2/tweets/${postId}?${params}`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 404) throw new Error("POST_NOT_FOUND");
  if (response.status === 401 || response.status === 403) throw new Error("POST_PRIVATE");
  if (response.status === 429) throw new Error("RATE_LIMITED");
  if (!response.ok) throw new Error("RESOLVE_FAILED");
  const payload = await response.json() as { data?: { id: string; text?: string }; includes?: { users?: Array<{ username?: string; name?: string }>; media?: XApiMedia[] } };
  const media = (payload.includes?.media || []).map(normalizeMedia).filter((item) => item.variants?.length);
  if (!media.length) throw new Error("NO_MEDIA_FOUND");
  const author = payload.includes?.users?.[0];
  return { platform: "x", postId, text: payload.data?.text, author: { username: author?.username, displayName: author?.name }, media };
}
export async function POST(request: Request) {
  if (rateLimited(request)) return errorResponse("RATE_LIMITED", 429);
  try {
    const body = await request.json() as { url?: string };
    if (!body.url || typeof body.url !== "string" || body.url.length > 500) return errorResponse("INVALID_URL");
    const normalized = normalizeXUrl(body.url);
    if (normalized.username?.toLowerCase() === "demo" && normalized.postId === "1234567890123456789") return Response.json({ ok: true, data: demoPost(normalized.postId) });
    const proxied = await proxyJson("/api/resolve", { method: "POST", body: JSON.stringify({ url: body.url }) });
    if (proxied) return proxied;
    const token = process.env.X_BEARER_TOKEN;
    if (!token) return errorResponse("RESOLVE_FAILED", 503);
    return Response.json({ ok: true, data: await resolveWithXApi(normalized.postId, token) });
  } catch (reason) {
    const code = reason instanceof Error && messages[reason.message] ? reason.message : "RESOLVE_FAILED";
    return errorResponse(code, code === "POST_NOT_FOUND" ? 404 : code === "RATE_LIMITED" ? 429 : 400);
  }
}
