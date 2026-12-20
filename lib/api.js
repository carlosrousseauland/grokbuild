import { requireIdentity } from "../cursor/identity.js";

export async function withViewer(request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  return identity;
}

export function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export function fail(message, status = 400) {
  return json({ error: message }, status);
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
