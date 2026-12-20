import { BOARD_URL, getBoardId, isLiveMode } from "./config";
import {
  archiveDemoItem,
  completeDemoItem,
  createDemoItem,
  listDemoItems,
  reopenDemoItem,
} from "./demo-store";
import {
  archiveMondayItem,
  completeMondayItem,
  createMondayItem,
  listMondayItems,
  reopenMondayItem,
} from "./monday";
import type { ChecklistItem, CreateItemInput, ItemsResponse, OpenGroupId, ReopenStatus } from "./types";

export async function listItems(): Promise<ItemsResponse> {
  const live = isLiveMode();
  const items = live ? await listMondayItems() : listDemoItems();
  return {
    mode: live ? "live" : "demo",
    lastSyncedAt: new Date().toISOString(),
    boardId: getBoardId(),
    boardUrl: BOARD_URL,
    items,
  };
}

export async function completeItem(id: string): Promise<ChecklistItem> {
  return isLiveMode() ? completeMondayItem(id) : completeDemoItem(id);
}

export async function reopenItem(id: string, groupId: OpenGroupId, status: ReopenStatus): Promise<ChecklistItem> {
  return isLiveMode() ? reopenMondayItem(id, groupId, status) : reopenDemoItem(id, groupId, status);
}

export async function createItem(input: CreateItemInput): Promise<ChecklistItem> {
  return isLiveMode() ? createMondayItem(input) : createDemoItem(input);
}

export async function archiveItem(id: string): Promise<void> {
  if (isLiveMode()) await archiveMondayItem(id);
  else archiveDemoItem(id);
}
