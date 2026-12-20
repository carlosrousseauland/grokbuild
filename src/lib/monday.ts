import { getBoardId, getMondayToken, MONDAY_API_URL } from "./config";
import { safeHttpUrl } from "./safe-url";
import {
  COLUMN_IDS,
  GROUP_IDS,
  GROUP_TITLES,
  type ChecklistItem,
  type CreateItemInput,
  type OpenGroupId,
  type ReopenStatus,
} from "./types";

const PAGE_LIMIT = 500;
const MAX_PAGES = 40;
const REQUEST_TIMEOUT_MS = 20_000;

type MondayColumnValue = {
  id: string;
  text?: string | null;
  value?: string | null;
};

type MondayItem = {
  id: string;
  name: string;
  group?: { id: string; title: string } | null;
  column_values?: MondayColumnValue[] | null;
};

type MondayGraphQLResponse<T> = {
  data?: T;
  errors?: Array<{ message?: string }>;
  error_message?: string;
};

const ITEM_FIELDS = `
  id
  name
  group { id title }
  column_values(ids: [
    "${COLUMN_IDS.status}",
    "${COLUMN_IDS.urgency}",
    "${COLUMN_IDS.source}",
    "${COLUMN_IDS.person}",
    "${COLUMN_IDS.dueDate}",
    "${COLUMN_IDS.link}",
    "${COLUMN_IDS.notes}",
    "${COLUMN_IDS.hubId}"
  ]) {
    id
    text
    value
  }
`;

async function mondayRequest<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const token = getMondayToken();
  if (!token) throw new Error("MONDAY_API_TOKEN is not set.");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(MONDAY_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: token,
        "API-Version": "2025-04",
      },
      body: JSON.stringify({ query, variables }),
      signal: controller.signal,
      cache: "no-store",
    });

    const payload = (await response.json().catch(() => null)) as MondayGraphQLResponse<T> | null;
    if (!response.ok) {
      const message = payload?.error_message || payload?.errors?.[0]?.message || `Monday API returned ${response.status}.`;
      throw new Error(message);
    }
    if (!payload) throw new Error("Monday API returned an empty response.");
    if (payload.errors?.length) {
      throw new Error(payload.errors.map((entry) => entry.message || "Monday API error").join(" "));
    }
    if (!payload.data) throw new Error("Monday API returned no data.");
    return payload.data;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Monday API request timed out.");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function columnMap(values: MondayColumnValue[] | null | undefined): Map<string, MondayColumnValue> {
  const map = new Map<string, MondayColumnValue>();
  for (const value of values ?? []) map.set(value.id, value);
  return map;
}

function parseJson(value: string | null | undefined): Record<string, unknown> | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function readText(map: Map<string, MondayColumnValue>, id: string): string {
  return (map.get(id)?.text ?? "").trim();
}

function readDueDate(map: Map<string, MondayColumnValue>): string {
  const column = map.get(COLUMN_IDS.dueDate);
  const parsed = parseJson(column?.value);
  if (typeof parsed?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)) return parsed.date;
  const text = (column?.text ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : "";
}

function readLink(map: Map<string, MondayColumnValue>): { linkUrl: string; linkText: string } {
  const column = map.get(COLUMN_IDS.link);
  const parsed = parseJson(column?.value);
  const url = typeof parsed?.url === "string" ? parsed.url : "";
  const text = typeof parsed?.text === "string" ? parsed.text.trim() : "";
  const safe = safeHttpUrl(url);
  if (safe) return { linkUrl: safe, linkText: text || safe };
  const fallback = (column?.text ?? "").trim();
  const match = fallback.match(/https?:\/\/\S+/);
  const fallbackUrl = match ? safeHttpUrl(match[0]) : "";
  return { linkUrl: fallbackUrl, linkText: text || fallbackUrl };
}

function mapItem(item: MondayItem): ChecklistItem {
  const columns = columnMap(item.column_values);
  const groupId = item.group?.id ?? "";
  const link = readLink(columns);
  return {
    id: String(item.id),
    name: item.name,
    groupId,
    groupTitle: item.group?.title || GROUP_TITLES[groupId] || groupId,
    status: readText(columns, COLUMN_IDS.status),
    urgency: readText(columns, COLUMN_IDS.urgency),
    source: readText(columns, COLUMN_IDS.source),
    person: readText(columns, COLUMN_IDS.person),
    dueDate: readDueDate(columns),
    linkUrl: link.linkUrl,
    linkText: link.linkText,
    notes: readText(columns, COLUMN_IDS.notes),
    hubId: readText(columns, COLUMN_IDS.hubId),
  };
}

export async function listMondayItems(): Promise<ChecklistItem[]> {
  const boardId = getBoardId();
  const first = await mondayRequest<{
    boards: Array<{
      items_page: { cursor: string | null; items: MondayItem[] };
    }> | null;
  }>(
    `query ($boardId: [ID!], $limit: Int!) {
      boards(ids: $boardId) {
        items_page(limit: $limit) {
          cursor
          items { ${ITEM_FIELDS} }
        }
      }
    }`,
    { boardId: [boardId], limit: PAGE_LIMIT },
  );

  const board = first.boards?.[0];
  if (!board) throw new Error(`Monday board ${boardId} was not found or is not accessible.`);

  const items = [...(board.items_page.items ?? [])];
  let cursor = board.items_page.cursor;
  let pages = 1;

  while (cursor) {
    if (pages >= MAX_PAGES) {
      throw new Error("Monday board has more items than this app can load in one sync.");
    }
    const next = await mondayRequest<{
      next_items_page: { cursor: string | null; items: MondayItem[] };
    }>(
      `query ($cursor: String!, $limit: Int!) {
        next_items_page(cursor: $cursor, limit: $limit) {
          cursor
          items { ${ITEM_FIELDS} }
        }
      }`,
      { cursor, limit: PAGE_LIMIT },
    );
    items.push(...(next.next_items_page.items ?? []));
    cursor = next.next_items_page.cursor;
    pages += 1;
  }

  return items.map(mapItem);
}

async function changeColumns(itemId: string, columnValues: Record<string, unknown>): Promise<void> {
  await mondayRequest(
    `mutation ($boardId: ID!, $itemId: ID!, $columnValues: JSON!) {
      change_multiple_column_values(board_id: $boardId, item_id: $itemId, column_values: $columnValues) { id }
    }`,
    {
      boardId: getBoardId(),
      itemId,
      columnValues: JSON.stringify(columnValues),
    },
  );
}

async function moveItem(itemId: string, groupId: string): Promise<void> {
  await mondayRequest(
    `mutation ($itemId: ID!, $groupId: String!) {
      move_item_to_group(item_id: $itemId, group_id: $groupId) { id }
    }`,
    { itemId, groupId },
  );
}

async function fetchItem(itemId: string): Promise<ChecklistItem> {
  const data = await mondayRequest<{ items: MondayItem[] | null }>(
    `query ($ids: [ID!]) {
      items(ids: $ids) { ${ITEM_FIELDS} }
    }`,
    { ids: [itemId] },
  );
  const item = data.items?.[0];
  if (!item) throw new Error("Item not found on the Monday board.");
  return mapItem(item);
}

export async function completeMondayItem(itemId: string): Promise<ChecklistItem> {
  await changeColumns(itemId, { [COLUMN_IDS.status]: { label: "Done" } });
  await moveItem(itemId, GROUP_IDS.completed);
  return fetchItem(itemId);
}

export async function reopenMondayItem(
  itemId: string,
  groupId: OpenGroupId,
  status: ReopenStatus,
): Promise<ChecklistItem> {
  await moveItem(itemId, groupId);
  await changeColumns(itemId, { [COLUMN_IDS.status]: { label: status } });
  return fetchItem(itemId);
}

export async function createMondayItem(input: CreateItemInput): Promise<ChecklistItem> {
  const columnValues: Record<string, unknown> = {
    [COLUMN_IDS.status]: { label: input.status },
    [COLUMN_IDS.source]: { label: input.source },
  };
  if (input.urgency) columnValues[COLUMN_IDS.urgency] = { label: input.urgency };
  if (input.person) columnValues[COLUMN_IDS.person] = input.person;
  if (input.dueDate) columnValues[COLUMN_IDS.dueDate] = { date: input.dueDate };
  if (input.notes) columnValues[COLUMN_IDS.notes] = { text: input.notes };

  const data = await mondayRequest<{ create_item: { id: string } }>(
    `mutation ($boardId: ID!, $groupId: String!, $itemName: String!, $columnValues: JSON!) {
      create_item(board_id: $boardId, group_id: $groupId, item_name: $itemName, column_values: $columnValues) { id }
    }`,
    {
      boardId: getBoardId(),
      groupId: input.groupId,
      itemName: input.name,
      columnValues: JSON.stringify(columnValues),
    },
  );

  return fetchItem(data.create_item.id);
}

export async function archiveMondayItem(itemId: string): Promise<void> {
  await mondayRequest(
    `mutation ($itemId: ID!) {
      archive_item(item_id: $itemId) { id }
    }`,
    { itemId },
  );
}
