import { errorResponse, jsonResponse, publicErrorMessage, rateLimitWrites, rejectCrossSite, requireViewer } from "@/lib/guard";
import { createItem, listItems } from "@/lib/store";
import { parseCreateInput } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;

  try {
    return jsonResponse(await listItems());
  } catch (error) {
    return errorResponse(publicErrorMessage(error), 502);
  }
}

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const limited = rateLimitWrites(viewer.sub);
  if (limited) return limited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Request body must be JSON.", 400);
  }

  const parsed = parseCreateInput(body);
  if (typeof parsed === "string") return errorResponse(parsed, 400);

  try {
    const item = await createItem(parsed);
    return jsonResponse({ item }, 201);
  } catch (error) {
    return errorResponse(publicErrorMessage(error), 502);
  }
}
