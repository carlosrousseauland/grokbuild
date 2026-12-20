import { requireIdentity } from "../../cursor/identity";

const WRITE_WINDOW_MS = 60_000;
const WRITE_LIMIT = 80;
const writeHits = new Map<string, number[]>();

export async function requireViewer(request: Request): Promise<Response | { sub: string }> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  return { sub: identity.sub };
}

export function rejectCrossSite(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return Response.json({ error: "Forbidden" }, { status: 403, headers: privateHeaders() });
  }
  return null;
}

export function rateLimitWrites(sub: string): Response | null {
  const now = Date.now();
  const recent = (writeHits.get(sub) ?? []).filter((stamp) => now - stamp < WRITE_WINDOW_MS);
  if (recent.length >= WRITE_LIMIT) {
    writeHits.set(sub, recent);
    return Response.json(
      { error: "Too many updates. Wait a moment and try again." },
      { status: 429, headers: privateHeaders() },
    );
  }
  recent.push(now);
  writeHits.set(sub, recent);
  return null;
}

export function privateHeaders(): HeadersInit {
  return { "cache-control": "private, no-store" };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: privateHeaders() });
}

export function errorResponse(message: string, status: number): Response {
  return jsonResponse({ error: message }, status);
}

export function publicErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message.replace(/Bearer\s+\S+/gi, "[redacted]").slice(0, 500);
  }
  return "Something went wrong.";
}
