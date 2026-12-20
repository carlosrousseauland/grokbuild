import { reopenDemoTask } from "../../../../../lib/demo-store.js";
import { hasMondayToken, reopenMondayTask } from "../../../../../lib/monday.js";
import { fail, json, readJson, withViewer } from "../../../../../lib/api.js";
import { isSafeId, parseReopenBody } from "../../../../../lib/validate.js";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  const identity = await withViewer(request);
  if (identity instanceof Response) return identity;

  const { id } = await params;
  if (!isSafeId(id)) return fail("Invalid task");

  const { status, groupId } = parseReopenBody(await readJson(request));

  try {
    if (!hasMondayToken()) {
      const task = reopenDemoTask(id, status, groupId);
      if (!task) return fail("Task not found", 404);
      return json({ task });
    }
    await reopenMondayTask(id, status, groupId);
    return json({ ok: true });
  } catch {
    return fail("Could not reopen the task", 502);
  }
}
