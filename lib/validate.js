import { GROUPS, STATUSES, URGENCIES } from "./constants.js";

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isSafeId(id) {
  return typeof id === "string" && ID_RE.test(id);
}

export function clip(value, max) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

export function parseCreateBody(body) {
  if (!body || typeof body !== "object") {
    return { error: "Invalid request" };
  }
  const title = clip(body.title, 240);
  if (!title) return { error: "Title is required" };

  const groupId = body.groupId === GROUPS.waiting ? GROUPS.waiting : GROUPS.owe;
  const urgency = URGENCIES.includes(body.urgency) ? body.urgency : "This Week";
  const person = clip(body.person, 120);
  const notes = clip(body.notes, 4000);
  const dueDate = typeof body.dueDate === "string" && DATE_RE.test(body.dueDate) ? body.dueDate : "";

  return { title, groupId, urgency, person, notes, dueDate };
}

export function parseReopenBody(body) {
  const status = STATUSES.includes(body?.status) && body.status !== "Done" ? body.status : null;
  const groupId =
    body?.groupId === GROUPS.waiting || body?.groupId === GROUPS.owe ? body.groupId : null;
  return { status, groupId };
}

export function safeHttpUrl(value) {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") return url.toString();
  } catch {
    return null;
  }
  return null;
}
