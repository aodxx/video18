import type { NormalizedXUrl } from "./media";

const supportedHosts = new Set(["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"]);

export function normalizeXUrl(input: string): NormalizedXUrl {
  let parsed: URL;
  try { parsed = new URL(input.trim()); } catch { throw new Error("INVALID_URL"); }
  if (parsed.protocol !== "https:" || !supportedHosts.has(parsed.hostname.toLowerCase())) throw new Error("UNSUPPORTED_PLATFORM");
  const match = parsed.pathname.match(/^\/([^/]+)\/status\/(\d{1,20})(?:\/|$)/i);
  if (!match) throw new Error("INVALID_URL");
  return { platform: "x", username: match[1], postId: match[2], normalizedUrl: `https://x.com/i/status/${match[2]}` };
}
