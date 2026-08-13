export const runtime = "edge";
export async function GET() { return Response.json({ ok: true, service: "x-media-downloader-api", version: "1.0.0" }); }
