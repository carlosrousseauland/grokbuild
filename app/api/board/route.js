import { listDemoTasks, resetDemoTasks } from "../../../lib/demo-store.js";
import { hasMondayToken, listMondayTasks } from "../../../lib/monday.js";
import { fail, json, withViewer } from "../../../lib/api.js";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const identity = await withViewer(request);
  if (identity instanceof Response) return identity;

  const refresh = new URL(request.url).searchParams.get("reset") === "1";

  try {
    if (!hasMondayToken()) {
      const tasks = refresh ? resetDemoTasks() : listDemoTasks();
      return json({ mode: "demo", tasks });
    }
    const tasks = await listMondayTasks();
    return json({ mode: "live", tasks });
  } catch {
    return fail("Could not load the checklist", 502);
  }
}
