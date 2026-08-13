export type MediaVariant = { format: string; quality?: string; bitrate?: number; mimeType?: string; url: string };
export type MediaItem = {
  id: string; type: "video" | "photo" | "animated"; thumbnail?: string;
  width?: number; height?: number; durationMs?: number; variants?: MediaVariant[];
};
export type ResolvedPost = {
  platform: "x"; postId: string; author?: { username?: string; displayName?: string };
  text?: string; demo?: boolean; media: MediaItem[];
};
export type NormalizedXUrl = { platform: "x"; postId: string; username?: string; normalizedUrl: string };
