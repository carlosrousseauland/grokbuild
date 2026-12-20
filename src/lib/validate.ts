import {
  GROUP_IDS,
  SOURCES,
  URGENCIES,
  type CreateItemInput,
  type OpenGroupId,
  type ReopenStatus,
} from "./types";

const ITEM_ID = /^[A-Za-z0-9_-]{1,64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function parseItemId(value: string): string | null {
  return ITEM_ID.test(value) ? value : null;
}

export function isOpenGroupId(value: string): value is OpenGroupId {
  return value === GROUP_IDS.assignedToMe || value === GROUP_IDS.assignedByMe;
}

export function parseCreateInput(body: unknown): CreateItemInput | string {
  if (!body || typeof body !== "object") return "Request body must be a JSON object.";
  const input = body as Record<string, unknown>;
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) return "Title is required.";
  if (name.length > 255) return "Title must be 255 characters or fewer.";

  const groupId = typeof input.groupId === "string" ? input.groupId : "";
  if (!isOpenGroupId(groupId)) return "Choose Assigned to Me or Assigned by Me.";

  const statusRaw = typeof input.status === "string" ? input.status : groupId === GROUP_IDS.assignedByMe ? "Waiting" : "Open";
  if (statusRaw !== "Open" && statusRaw !== "Waiting") return "Status must be Open or Waiting.";

  const urgency = typeof input.urgency === "string" ? input.urgency.trim() : "";
  if (urgency && !(URGENCIES as readonly string[]).includes(urgency)) return "Urgency is not valid.";

  const source = typeof input.source === "string" && input.source.trim() ? input.source.trim() : "Monday";
  if (!(SOURCES as readonly string[]).includes(source)) return "Source is not valid.";

  const person = typeof input.person === "string" ? input.person.trim() : "";
  if (person.length > 200) return "Person must be 200 characters or fewer.";

  const dueDate = typeof input.dueDate === "string" ? input.dueDate.trim() : "";
  if (dueDate && !DATE.test(dueDate)) return "Due date must be YYYY-MM-DD.";

  const notes = typeof input.notes === "string" ? input.notes.trim() : "";
  if (notes.length > 2000) return "Notes must be 2000 characters or fewer.";

  return {
    name,
    groupId,
    status: statusRaw,
    urgency,
    source,
    person,
    dueDate,
    notes,
  };
}

export function parseReopenInput(body: unknown): { groupId: OpenGroupId; status: ReopenStatus } | string {
  const input = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const groupIdRaw = typeof input.groupId === "string" ? input.groupId : GROUP_IDS.assignedToMe;
  if (!isOpenGroupId(groupIdRaw)) return "Reopen target must be Assigned to Me or Assigned by Me.";

  const defaultStatus: ReopenStatus = groupIdRaw === GROUP_IDS.assignedByMe ? "Waiting" : "Open";
  const statusRaw = typeof input.status === "string" && input.status.trim() ? input.status.trim() : defaultStatus;
  if (statusRaw !== "Open" && statusRaw !== "Waiting" && statusRaw !== "Looks Done") {
    return "Reopen status must be Open, Waiting, or Looks Done.";
  }
  if (statusRaw === "Looks Done" && groupIdRaw !== GROUP_IDS.assignedToMe) {
    return "Looks Done items reopen to Assigned to Me.";
  }
  if (groupIdRaw === GROUP_IDS.assignedByMe && statusRaw === "Open") {
    return "Assigned by Me items reopen as Waiting.";
  }
  if (groupIdRaw === GROUP_IDS.assignedToMe && statusRaw === "Waiting") {
    return "Assigned to Me items reopen as Open or Looks Done.";
  }

  return { groupId: groupIdRaw, status: statusRaw };
}
