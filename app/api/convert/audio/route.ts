import { proxyJson } from "../../../../lib/backend";

export const runtime = "edge";

export async function POST(request: Request) {
  const body = await request.json() as { mediaId?: string; format?: string };
  if (body.mediaId === "demo-video" && body.format === "mp3") {
    return Response.json({ ok: true, data: { jobId: `demo_${Date.now()}`, status: "processing" } }, { status: 202 });
  }
  const proxied = await proxyJson("/api/convert/audio", { method: "POST", body: JSON.stringify(body) });
  if (proxied) return proxied;
  return Response.json({ ok: false, error: { code: "BACKEND_NOT_CONFIGURED", message: "ยังไม่ได้เชื่อม Cloud Run backend" } }, { status: 503 });
}
