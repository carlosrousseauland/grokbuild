import { errorResponse, jsonResponse, publicErrorMessage, rateLimitWrites, rejectCrossSite, requireViewer } from "@/lib/guard";
import { reopenItem } from "@/lib/store";
import { parseItemId, parseReopenInput } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const limited = rateLimitWrites(viewer.sub);
  if (limited) return limited;

  const { id: rawId } = await context.params;
  const id = parseItemId(rawId);
  if (!id) return errorResponse("Item id is not valid.", 400);

  let body: unknown = {};
  const text = await request.text();
  if (text.trim()) {
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      return errorResponse("Request body must be JSON.", 400);
    }
  }

  const parsed = parseReopenInput(body);
  if (typeof parsed === "string") return errorResponse(parsed, 400);

  try {
    const item = await reopenItem(id, parsed.groupId, parsed.status);
    return jsonResponse({ item });
  } catch (error) {
    const message = publicErrorMessage(error);
    return errorResponse(message, message === "Item not found." ? 404 : 502);
  }
}
