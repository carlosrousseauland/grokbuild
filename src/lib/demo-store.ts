import { GROUP_IDS, GROUP_TITLES, type ChecklistItem, type CreateItemInput, type OpenGroupId, type ReopenStatus } from "./types";

type DemoState = {
  items: ChecklistItem[];
  nextId: number;
};

const globalStore = globalThis as unknown as { checklistDemo?: DemoState };

function isoDateOffset(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function sampleItems(): ChecklistItem[] {
  return [
    {
      id: "demo-1",
      name: "Send the weekly status recap",
      groupId: GROUP_IDS.assignedToMe,
      groupTitle: GROUP_TITLES[GROUP_IDS.assignedToMe],
      status: "Open",
      urgency: "Overdue",
      source: "Gmail",
      person: "Jordan Hale",
      dueDate: isoDateOffset(-2),
      linkUrl: "https://mail.example.com/thread/weekly-recap",
      linkText: "Open thread",
      notes: "Include blockers, decisions, and the three items still waiting on a reply.",
      hubId: "HUB-1001",
    },
    {
      id: "demo-2",
      name: "Confirm the venue hold for Thursday",
      groupId: GROUP_IDS.assignedToMe,
      groupTitle: GROUP_TITLES[GROUP_IDS.assignedToMe],
      status: "Open",
      urgency: "Due Today",
      source: "Slack",
      person: "Morgan Ellis",
      dueDate: isoDateOffset(0),
      linkUrl: "https://chat.example.com/archives/venue-hold",
      linkText: "Open Slack",
      notes: "Need a yes or no before noon so the calendar invite can go out.",
      hubId: "HUB-1002",
    },
    {
      id: "demo-3",
      name: "Review the draft partnership summary",
      groupId: GROUP_IDS.assignedToMe,
      groupTitle: GROUP_TITLES[GROUP_IDS.assignedToMe],
      status: "Looks Done",
      urgency: "This Week",
      source: "Granola",
      person: "Riley Chen",
      dueDate: isoDateOffset(3),
      linkUrl: "https://notes.example.com/partnership-summary",
      linkText: "Open notes",
      notes: "Marked Looks Done after the working session. Verify the open questions are closed.",
      hubId: "HUB-1003",
    },
    {
      id: "demo-4",
      name: "Waiting on the signed vendor packet",
      groupId: GROUP_IDS.assignedByMe,
      groupTitle: GROUP_TITLES[GROUP_IDS.assignedByMe],
      status: "Waiting",
      urgency: "Due Today",
      source: "PandaDoc",
      person: "Casey Nguyen",
      dueDate: isoDateOffset(0),
      linkUrl: "https://docs.example.com/vendor-packet",
      linkText: "Open packet",
      notes: "Packet was sent yesterday. Follow up if it is still unsigned this afternoon.",
      hubId: "HUB-1004",
    },
    {
      id: "demo-5",
      name: "Follow up on the open pipeline opportunity",
      groupId: GROUP_IDS.assignedByMe,
      groupTitle: GROUP_TITLES[GROUP_IDS.assignedByMe],
      status: "Waiting",
      urgency: "Later",
      source: "CRM",
      person: "Avery Brooks",
      dueDate: isoDateOffset(10),
      linkUrl: "https://crm.example.com/opportunities/sample",
      linkText: "Open CRM",
      notes: "Asked for a revised timeline. Check back next week if there is no reply.",
      hubId: "HUB-1005",
    },
    {
      id: "demo-6",
      name: "File last month's expense receipts",
      groupId: GROUP_IDS.completed,
      groupTitle: GROUP_TITLES[GROUP_IDS.completed],
      status: "Done",
      urgency: "Later",
      source: "Monday",
      person: "Jordan Hale",
      dueDate: isoDateOffset(-8),
      linkUrl: "",
      linkText: "",
      notes: "Receipts were uploaded and the packet was marked complete.",
      hubId: "HUB-1006",
    },
  ];
}

function state(): DemoState {
  if (!globalStore.checklistDemo) {
    globalStore.checklistDemo = { items: sampleItems(), nextId: 7 };
  }
  return globalStore.checklistDemo;
}

function clone(item: ChecklistItem): ChecklistItem {
  return { ...item };
}

export function listDemoItems(): ChecklistItem[] {
  return state().items.map(clone);
}

export function completeDemoItem(id: string): ChecklistItem {
  const item = state().items.find((entry) => entry.id === id);
  if (!item) throw new Error("Item not found.");
  item.status = "Done";
  item.groupId = GROUP_IDS.completed;
  item.groupTitle = GROUP_TITLES[GROUP_IDS.completed];
  return clone(item);
}

export function reopenDemoItem(id: string, groupId: OpenGroupId, status: ReopenStatus): ChecklistItem {
  const item = state().items.find((entry) => entry.id === id);
  if (!item) throw new Error("Item not found.");
  item.groupId = groupId;
  item.groupTitle = GROUP_TITLES[groupId];
  item.status = status;
  return clone(item);
}

export function createDemoItem(input: CreateItemInput): ChecklistItem {
  const current = state();
  const item: ChecklistItem = {
    id: `demo-${current.nextId}`,
    name: input.name,
    groupId: input.groupId,
    groupTitle: GROUP_TITLES[input.groupId],
    status: input.status,
    urgency: input.urgency,
    source: input.source,
    person: input.person,
    dueDate: input.dueDate,
    linkUrl: "",
    linkText: "",
    notes: input.notes,
    hubId: "",
  };
  current.nextId += 1;
  current.items.unshift(item);
  return clone(item);
}

export function archiveDemoItem(id: string): void {
  const current = state();
  const index = current.items.findIndex((entry) => entry.id === id);
  if (index === -1) throw new Error("Item not found.");
  current.items.splice(index, 1);
}
