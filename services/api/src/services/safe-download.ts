import { createWriteStream } from "node:fs";
import { stat, unlink } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Readable, Transform } from "node:stream";

const productionHosts = new Set(["video.twimg.com", "pbs.twimg.com"]);

export function validateMediaUrl(input: string) {
  let url: URL;
  try { url = new URL(input); } catch { throw new Error("DOWNLOAD_FAILED"); }
  if (url.protocol !== "https:" || !productionHosts.has(url.hostname.toLowerCase())) throw new Error("UNSAFE_MEDIA_URL");
  return url;
}

async function fetchWithRedirects(start: URL, maxRedirects = 3): Promise<Response> {
  let current = start;
  for (let index = 0; index <= maxRedirects; index += 1) {
    const response = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(30_000) });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get("location");
    if (!location || index === maxRedirects) throw new Error("DOWNLOAD_FAILED");
    current = validateMediaUrl(new URL(location, current).toString());
  }
  throw new Error("DOWNLOAD_FAILED");
}

export async function downloadMedia(urlValue: string, outputPath: string, maxBytes: number) {
  const url = validateMediaUrl(urlValue);
  const response = await fetchWithRedirects(url);
  if (!response.ok || !response.body) throw new Error("DOWNLOAD_FAILED");
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw new Error("FILE_TOO_LARGE");
  let received = 0;
  const limiter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      received += chunk.length;
      if (received > maxBytes) callback(new Error("FILE_TOO_LARGE")); else callback(null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(response.body as never), limiter, createWriteStream(outputPath, { flags: "wx", mode: 0o600 }));
    const file = await stat(outputPath);
    return { bytes: file.size, contentType: response.headers.get("content-type") ?? "application/octet-stream" };
  } catch (error) {
    await unlink(outputPath).catch(() => undefined);
    throw error;
  }
}
