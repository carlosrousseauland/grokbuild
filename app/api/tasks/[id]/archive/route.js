import { archiveDemoTask } from "../../../../../lib/demo-store.js";
import { archiveMondayTask, hasMondayToken } from "../../../../../lib/monday.js";
import { fail, json, withViewer } from "../../../../../lib/api.js";
import { isSafeId } from "../../../../../lib/validate.js";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  const identity = await withViewer(request);
  if (identity instanceof Response) return identity;

  const { id } = await params;
  if (!isSafeId(id)) return fail("Invalid task");

  try {
    if (!hasMondayToken()) {
      const archived = archiveDemoTask(id);
      if (!archived) return fail("Task not found", 404);
      return json({ ok: true });
    }
    await archiveMondayTask(id);
    return json({ ok: true });
  } catch {
    return fail("Could not archive the task", 502);
  }
}
