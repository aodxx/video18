export type MediaVariant = {
  format: string;
  quality?: string;
  bitrate?: number;
  mimeType?: string;
  url: string;
};

export type MediaItem = {
  id: string;
  type: "video" | "photo" | "animated";
  thumbnail?: string;
  width?: number;
  height?: number;
  durationMs?: number;
  variants?: MediaVariant[];
};

export type ResolvedPost = {
  platform: "x";
  postId: string;
  author?: { username?: string; displayName?: string };
  text?: string;
  media: MediaItem[];
};

export type ConversionJob = {
  id: string;
  mediaId: string;
  status: "queued" | "processing" | "completed" | "failed" | "expired";
  createdAt: number;
  updatedAt: number;
  outputPath?: string;
  errorCode?: string;
};
