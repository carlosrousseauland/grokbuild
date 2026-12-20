import { completeDemoTask } from "../../../../../lib/demo-store.js";
import { completeMondayTask, hasMondayToken } from "../../../../../lib/monday.js";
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
      const task = completeDemoTask(id);
      if (!task) return fail("Task not found", 404);
      return json({ task });
    }
    await completeMondayTask(id);
    return json({ ok: true });
  } catch {
    return fail("Could not complete the task", 502);
  }
}
