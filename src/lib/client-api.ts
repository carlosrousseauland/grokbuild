import type { ChecklistItem, CreateItemInput, ItemsResponse, OpenGroupId, ReopenStatus } from "./types";

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => null)) as { error?: string } | null;
  return payload?.error || `Request failed (${response.status}).`;
}

export async function fetchItems(): Promise<ItemsResponse> {
  const response = await fetch("/api/items", { cache: "no-store" });
  if (!response.ok) throw new Error(await readError(response));
  return (await response.json()) as ItemsResponse;
}

export async function completeItemRequest(id: string): Promise<ChecklistItem> {
  const response = await fetch(`/api/items/${encodeURIComponent(id)}/complete`, { method: "POST" });
  if (!response.ok) throw new Error(await readError(response));
  const payload = (await response.json()) as { item: ChecklistItem };
  return payload.item;
}

export async function reopenItemRequest(
  id: string,
  groupId: OpenGroupId,
  status: ReopenStatus,
): Promise<ChecklistItem> {
  const response = await fetch(`/api/items/${encodeURIComponent(id)}/reopen`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ groupId, status }),
  });
  if (!response.ok) throw new Error(await readError(response));
  const payload = (await response.json()) as { item: ChecklistItem };
  return payload.item;
}

export async function createItemRequest(input: CreateItemInput): Promise<ChecklistItem> {
  const response = await fetch("/api/items", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await readError(response));
  const payload = (await response.json()) as { item: ChecklistItem };
  return payload.item;
}

export async function archiveItemRequest(id: string): Promise<void> {
  const response = await fetch(`/api/items/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!response.ok) throw new Error(await readError(response));
}
