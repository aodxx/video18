export function getBackendBase() {
  const value = process.env.BACKEND_API_URL?.trim().replace(/\/$/, "");
  if (!value) return null;
  const url = new URL(value);
  if (url.protocol !== "https:" && process.env.NODE_ENV === "production") throw new Error("BACKEND_API_URL must use HTTPS");
  return url.toString().replace(/\/$/, "");
}

export async function proxyJson(path: string, init?: RequestInit) {
  const base = getBackendBase();
  if (!base) return null;
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(310_000),
  });
  return new Response(await response.text(), {
    status: response.status,
    headers: { "Content-Type": response.headers.get("content-type") ?? "application/json" },
  });
}
