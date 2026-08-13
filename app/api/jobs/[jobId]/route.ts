import { proxyJson } from "../../../../lib/backend";

export const runtime = "edge";

export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await context.params;
  if (jobId.startsWith("demo_")) {
    return Response.json({ ok: true, data: { status: "completed", downloadUrl: "/demo-audio.mp3" } });
  }
  const proxied = await proxyJson(`/api/jobs/${encodeURIComponent(jobId)}`);
  if (!proxied) return Response.json({ ok: false, error: { code: "BACKEND_NOT_CONFIGURED", message: "ยังไม่ได้เชื่อม Cloud Run backend" } }, { status: 503 });
  const payload = await proxied.json() as { ok?: boolean; data?: { status?: string; downloadUrl?: string }; error?: unknown };
  if (payload.ok && payload.data?.status === "completed") payload.data.downloadUrl = `/api/download/${encodeURIComponent(jobId)}`;
  return Response.json(payload, { status: proxied.status });
}
