import { BOARD_ID, COLUMNS, GROUPS, SOURCES, STATUSES, URGENCIES } from "./constants.js";
import { safeHttpUrl } from "./validate.js";

const MONDAY_URL = "https://api.monday.com/v2";

export function hasMondayToken() {
  return Boolean(process.env.MONDAY_API_TOKEN);
}

async function mondayRequest(query, variables) {
  const token = process.env.MONDAY_API_TOKEN;
  if (!token) {
    const error = new Error("Monday token is not configured");
    error.status = 503;
    throw error;
  }

  const response = await fetch(MONDAY_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: token,
      "API-Version": "2024-10",
    },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error("Monday request failed");
    error.status = 502;
    throw error;
  }
  if (payload?.errors?.length) {
    const error = new Error("Monday rejected the request");
    error.status = 502;
    throw error;
  }
  return payload?.data;
}

function columnMap(item) {
  const map = {};
  for (const column of item.column_values || []) {
    map[column.id] = column;
  }
  return map;
}

function parseJson(value) {
  if (!value || typeof value !== "string") return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function parseLink(column) {
  const parsed = parseJson(column?.value);
  const url = safeHttpUrl(parsed?.url) || safeHttpUrl(column?.text?.split(" - ").pop());
  if (!url) return null;
  const text = typeof parsed?.text === "string" && parsed.text.trim() ? parsed.text.trim() : "Open source";
  return { url, text };
}

function parseNotes(column) {
  const parsed = parseJson(column?.value);
  if (typeof parsed?.text === "string") return parsed.text;
  return column?.text || "";
}

function parseDue(column) {
  const parsed = parseJson(column?.value);
  if (typeof parsed?.date === "string") return parsed.date;
  if (typeof column?.text === "string" && /^\d{4}-\d{2}-\d{2}$/.test(column.text)) {
    return column.text;
  }
  return "";
}

function inferOriginalGroup(groupId, status) {
  if (groupId === GROUPS.waiting || groupId === GROUPS.owe) return groupId;
  return status === "Waiting" ? GROUPS.waiting : GROUPS.owe;
}

export function mapMondayItem(item) {
  const columns = columnMap(item);
  const statusText = columns[COLUMNS.status]?.text || "";
  const urgencyText = columns[COLUMNS.urgency]?.text || "";
  const sourceText = columns[COLUMNS.source]?.text || "";
  const groupId = item.group?.id || GROUPS.owe;
  const status = STATUSES.includes(statusText)
    ? statusText
    : groupId === GROUPS.done
      ? "Done"
      : groupId === GROUPS.waiting
        ? "Waiting"
        : "Open";

  return {
    id: String(item.id),
    title: item.name || "Untitled",
    status,
    urgency: URGENCIES.includes(urgencyText) ? urgencyText : "Later",
    source: SOURCES.includes(sourceText) ? sourceText : sourceText || "",
    person: columns[COLUMNS.person]?.text || "",
    dueDate: parseDue(columns[COLUMNS.due]),
    link: parseLink(columns[COLUMNS.link]),
    notes: parseNotes(columns[COLUMNS.notes]),
    groupId,
    originalGroupId: inferOriginalGroup(groupId, status),
  };
}

const ITEM_FIELDS = `
  id
  name
  group { id title }
  column_values(ids: [
    "${COLUMNS.status}",
    "${COLUMNS.urgency}",
    "${COLUMNS.source}",
    "${COLUMNS.person}",
    "${COLUMNS.due}",
    "${COLUMNS.link}",
    "${COLUMNS.notes}"
  ]) {
    id
    text
    value
  }
`;

export async function listMondayTasks() {
  const tasks = [];
  let cursor = null;

  do {
    const data = await mondayRequest(
      `query ($boardId: [ID!], $cursor: String) {
        boards(ids: $boardId) {
          items_page(limit: 100, cursor: $cursor) {
            cursor
            items { ${ITEM_FIELDS} }
          }
        }
      }`,
      { boardId: [BOARD_ID], cursor },
    );

    const page = data?.boards?.[0]?.items_page;
    for (const item of page?.items || []) {
      tasks.push(mapMondayItem(item));
    }
    cursor = page?.cursor || null;
  } while (cursor);

  return tasks;
}

async function changeColumns(itemId, columnValues) {
  await mondayRequest(
    `mutation ($boardId: ID!, $itemId: ID!, $values: JSON!) {
      change_multiple_column_values(
        board_id: $boardId
        item_id: $itemId
        column_values: $values
      ) { id }
    }`,
    {
      boardId: BOARD_ID,
      itemId,
      values: JSON.stringify(columnValues),
    },
  );
}

async function moveItem(itemId, groupId) {
  await mondayRequest(
    `mutation ($itemId: ID!, $groupId: String!) {
      move_item_to_group(item_id: $itemId, group_id: $groupId) { id }
    }`,
    { itemId, groupId },
  );
}

export async function completeMondayTask(itemId) {
  await changeColumns(itemId, { [COLUMNS.status]: { label: "Done" } });
  await moveItem(itemId, GROUPS.done);
}

export async function reopenMondayTask(itemId, status, groupId) {
  const restoreStatus = status && status !== "Done" ? status : groupId === GROUPS.waiting ? "Waiting" : "Open";
  const restoreGroup = groupId === GROUPS.waiting ? GROUPS.waiting : GROUPS.owe;
  await changeColumns(itemId, { [COLUMNS.status]: { label: restoreStatus } });
  await moveItem(itemId, restoreGroup);
}

export async function archiveMondayTask(itemId) {
  await mondayRequest(
    `mutation ($itemId: ID!) {
      archive_item(item_id: $itemId) { id }
    }`,
    { itemId },
  );
}

export async function createMondayTask(input) {
  const columnValues = {
    [COLUMNS.status]: { label: input.groupId === GROUPS.waiting ? "Waiting" : "Open" },
    [COLUMNS.urgency]: { label: input.urgency },
    [COLUMNS.source]: { label: "Monday" },
  };
  if (input.person) columnValues[COLUMNS.person] = input.person;
  if (input.dueDate) columnValues[COLUMNS.due] = { date: input.dueDate };
  if (input.notes) columnValues[COLUMNS.notes] = { text: input.notes };

  const data = await mondayRequest(
    `mutation ($boardId: ID!, $groupId: String!, $name: String!, $values: JSON!) {
      create_item(
        board_id: $boardId
        group_id: $groupId
        item_name: $name
        column_values: $values
      ) { ${ITEM_FIELDS} }
    }`,
    {
      boardId: BOARD_ID,
      groupId: input.groupId,
      name: input.title,
      values: JSON.stringify(columnValues),
    },
  );

  return mapMondayItem(data.create_item);
}
