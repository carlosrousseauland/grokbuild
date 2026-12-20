export const GROUP_IDS = {
  assignedToMe: "topics",
  assignedByMe: "group_mma76xw5",
  completed: "group_mma7evwa",
} as const;

export const GROUP_TITLES: Record<string, string> = {
  topics: "Assigned to Me (I Owe)",
  group_mma76xw5: "Assigned by Me (Waiting On Others)",
  group_mma7evwa: "Completed",
};

export const COLUMN_IDS = {
  status: "color_mma7rsbp",
  urgency: "color_mma79q94",
  source: "color_mma7hhjt",
  person: "text_mma7t2xt",
  dueDate: "date_mma74qeh",
  link: "link_mma7xdts",
  notes: "long_text_mma7kb1h",
  hubId: "text_mma7nz7j",
} as const;

export const STATUSES = ["Open", "Waiting", "Looks Done", "Done"] as const;
export const URGENCIES = ["Overdue", "Due Today", "This Week", "Later"] as const;
export const SOURCES = [
  "Gmail",
  "Slack",
  "Granola",
  "iMessage",
  "Skool",
  "Monday",
  "PandaDoc",
  "CRM",
  "Tracker",
] as const;

export type Status = (typeof STATUSES)[number] | "";
export type Urgency = (typeof URGENCIES)[number] | "";
export type Source = (typeof SOURCES)[number] | "";
export type OpenGroupId = typeof GROUP_IDS.assignedToMe | typeof GROUP_IDS.assignedByMe;
export type ReopenStatus = "Open" | "Waiting" | "Looks Done";

export type ChecklistItem = {
  id: string;
  name: string;
  groupId: string;
  groupTitle: string;
  status: string;
  urgency: string;
  source: string;
  person: string;
  dueDate: string;
  linkUrl: string;
  linkText: string;
  notes: string;
  hubId: string;
};

export type ItemsResponse = {
  mode: "live" | "demo";
  lastSyncedAt: string;
  boardId: string;
  boardUrl: string;
  items: ChecklistItem[];
};

export type CreateItemInput = {
  name: string;
  groupId: OpenGroupId;
  status: "Open" | "Waiting";
  urgency: string;
  source: string;
  person: string;
  dueDate: string;
  notes: string;
};

export type ApiErrorBody = {
  error: string;
};
