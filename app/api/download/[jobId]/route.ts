import { getBackendBase } from "../../../../lib/backend";

export const runtime = "edge";

export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await context.params;
  const base = getBackendBase();
  if (!base) return Response.json({ ok: false, error: { code: "BACKEND_NOT_CONFIGURED", message: "ยังไม่ได้เชื่อม Cloud Run backend" } }, { status: 503 });
  const response = await fetch(`${base}/api/download/${encodeURIComponent(jobId)}`, { signal: AbortSignal.timeout(310_000) });
  const headers = new Headers();
  for (const name of ["content-type", "content-length", "content-disposition"]) {
    const value = response.headers.get(name); if (value) headers.set(name, value);
  }
  return new Response(response.body, { status: response.status, headers });
}
