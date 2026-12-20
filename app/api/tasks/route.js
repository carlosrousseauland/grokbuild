import { createDemoTask } from "../../../lib/demo-store.js";
import { createMondayTask, hasMondayToken } from "../../../lib/monday.js";
import { fail, json, readJson, withViewer } from "../../../lib/api.js";
import { parseCreateBody } from "../../../lib/validate.js";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const identity = await withViewer(request);
  if (identity instanceof Response) return identity;

  const parsed = parseCreateBody(await readJson(request));
  if (parsed.error) return fail(parsed.error);

  try {
    const task = hasMondayToken() ? await createMondayTask(parsed) : createDemoTask(parsed);
    return json({ task }, 201);
  } catch {
    return fail("Could not add the task", 502);
  }
}
