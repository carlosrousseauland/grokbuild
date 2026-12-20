import { GROUPS } from "./constants.js";

const SAMPLE = [
  {
    id: "demo-1",
    title: "Send revised term sheet to Priya Shah",
    status: "Open",
    urgency: "Overdue",
    source: "Gmail",
    person: "Priya Shah",
    dueDate: "2026-12-18",
    link: { url: "https://mail.google.com/", text: "Open source" },
    notes: "Priya asked for the updated cap table and close timeline before Friday.",
    groupId: GROUPS.owe,
    originalGroupId: GROUPS.owe,
  },
  {
    id: "demo-2",
    title: "Verify signed NDA packet from Jordan Hale",
    status: "Looks Done",
    urgency: "Due Today",
    source: "PandaDoc",
    person: "Jordan Hale",
    dueDate: "2026-12-20",
    link: { url: "https://app.pandadoc.com/", text: "Open source" },
    notes: "Jordan marked the packet complete. Confirm both signatures before checking off.",
    groupId: GROUPS.owe,
    originalGroupId: GROUPS.owe,
  },
  {
    id: "demo-3",
    title: "Prep Monday pipeline notes for Alex Rivera",
    status: "Open",
    urgency: "This Week",
    source: "Granola",
    person: "Alex Rivera",
    dueDate: "2026-12-22",
    link: { url: "https://notes.granola.ai/", text: "Open source" },
    notes: "Pull last week's call decisions and open follow-ups into a one-page brief.",
    groupId: GROUPS.owe,
    originalGroupId: GROUPS.owe,
  },
  {
    id: "demo-4",
    title: "Wait on design mockups from Morgan Ellis",
    status: "Waiting",
    urgency: "Due Today",
    source: "Slack",
    person: "Morgan Ellis",
    dueDate: "2026-12-20",
    link: { url: "https://slack.com/", text: "Open source" },
    notes: "Morgan committed to first-pass screens by end of day.",
    groupId: GROUPS.waiting,
    originalGroupId: GROUPS.waiting,
  },
  {
    id: "demo-5",
    title: "Follow up with Sam Okonkwo on vendor quote",
    status: "Waiting",
    urgency: "Later",
    source: "iMessage",
    person: "Sam Okonkwo",
    dueDate: "2026-12-28",
    link: null,
    notes: "Sam is collecting a revised quote after the scope change.",
    groupId: GROUPS.waiting,
    originalGroupId: GROUPS.waiting,
  },
  {
    id: "demo-6",
    title: "File Q4 contractor invoices in the tracker",
    status: "Done",
    urgency: "This Week",
    source: "Tracker",
    person: "Riley Chen",
    dueDate: "2026-12-19",
    link: null,
    notes: "All four invoices were logged and receipts attached.",
    groupId: GROUPS.done,
    originalGroupId: GROUPS.owe,
  },
];

function clone(tasks) {
  return tasks.map((task) => ({
    ...task,
    link: task.link ? { ...task.link } : null,
  }));
}

let demoTasks = clone(SAMPLE);
let nextId = 7;

export function listDemoTasks() {
  return clone(demoTasks);
}

export function resetDemoTasks() {
  demoTasks = clone(SAMPLE);
  nextId = 7;
  return listDemoTasks();
}

export function createDemoTask(input) {
  const groupId = input.groupId === GROUPS.waiting ? GROUPS.waiting : GROUPS.owe;
  const task = {
    id: `demo-${nextId++}`,
    title: input.title,
    status: groupId === GROUPS.waiting ? "Waiting" : "Open",
    urgency: input.urgency || "This Week",
    source: "Monday",
    person: input.person || "",
    dueDate: input.dueDate || "",
    link: null,
    notes: input.notes || "",
    groupId,
    originalGroupId: groupId,
  };
  demoTasks = [task, ...demoTasks];
  return { ...task, link: null };
}

export function completeDemoTask(id) {
  const task = demoTasks.find((item) => item.id === id);
  if (!task) return null;
  if (task.groupId !== GROUPS.done) {
    task.originalGroupId = task.groupId;
  }
  task.previousStatus = task.status === "Done" ? task.previousStatus || "Open" : task.status;
  task.status = "Done";
  task.groupId = GROUPS.done;
  return { ...task, link: task.link ? { ...task.link } : null };
}

export function reopenDemoTask(id, status, groupId) {
  const task = demoTasks.find((item) => item.id === id);
  if (!task) return null;
  const restoreGroup =
    groupId === GROUPS.waiting || groupId === GROUPS.owe
      ? groupId
      : task.originalGroupId || GROUPS.owe;
  const restoreStatus =
    status && status !== "Done"
      ? status
      : restoreGroup === GROUPS.waiting
        ? "Waiting"
        : "Open";
  task.status = restoreStatus;
  task.groupId = restoreGroup;
  task.originalGroupId = restoreGroup;
  return { ...task, link: task.link ? { ...task.link } : null };
}

export function archiveDemoTask(id) {
  const before = demoTasks.length;
  demoTasks = demoTasks.filter((item) => item.id !== id);
  return demoTasks.length < before;
}
