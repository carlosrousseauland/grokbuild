"use client";

import { FormEvent, MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  archiveItemRequest,
  completeItemRequest,
  createItemRequest,
  fetchItems,
  reopenItemRequest,
} from "@/lib/client-api";
import { burstConfetti, originFromEvent } from "@/lib/confetti";
import { safeHttpUrl } from "@/lib/safe-url";
import {
  GROUP_IDS,
  SOURCES,
  URGENCIES,
  type ChecklistItem,
  type ItemsResponse,
  type OpenGroupId,
  type ReopenStatus,
} from "@/lib/types";

type ViewId = "all-open" | "assigned-to-me" | "assigned-by-me" | "completed";
type UrgencyFilter = "All" | (typeof URGENCIES)[number] | "Looks Done";
type SourceFilter = "All" | (typeof SOURCES)[number];

type ToastState = {
  message: string;
  undo?: () => void;
  tone: "ok" | "error";
};

type XpPop = {
  id: string;
  amount: number;
};

const XP_KEY = "cos-checklist-xp";
const BOARD_URL = "https://landman-companies.monday.com/boards/5033035539";
const URGENCY_RANK: Record<string, number> = {
  Overdue: 0,
  "Due Today": 1,
  "This Week": 2,
  Later: 3,
};

const VIEWS: Array<{ id: ViewId; label: string }> = [
  { id: "all-open", label: "All" },
  { id: "assigned-to-me", label: "I Owe" },
  { id: "assigned-by-me", label: "Waiting" },
  { id: "completed", label: "Done" },
];

function isCompleted(item: ChecklistItem): boolean {
  return item.groupId === GROUP_IDS.completed || item.status === "Done";
}

function xpFor(item: ChecklistItem): number {
  return item.urgency === "Overdue" ? 50 : 25;
}

function sortItems(items: ChecklistItem[]): ChecklistItem[] {
  return [...items].sort((a, b) => {
    const urgency = (URGENCY_RANK[a.urgency] ?? 9) - (URGENCY_RANK[b.urgency] ?? 9);
    if (urgency !== 0) return urgency;
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && b.dueDate) return 1;
    return a.name.localeCompare(b.name);
  });
}

function matchesFilters(
  item: ChecklistItem,
  query: string,
  urgency: UrgencyFilter,
  source: SourceFilter,
): boolean {
  if (urgency === "Looks Done" && item.status !== "Looks Done") return false;
  if (urgency !== "All" && urgency !== "Looks Done" && item.urgency !== urgency) return false;
  if (source !== "All" && item.source !== source) return false;
  if (!query) return true;
  const haystack = [item.name, item.person, item.notes, item.source, item.status, item.urgency, item.hubId, item.groupTitle]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function reopenTarget(item: ChecklistItem): { groupId: OpenGroupId; status: ReopenStatus } {
  if (item.groupId === GROUP_IDS.assignedByMe || item.status === "Waiting") {
    return { groupId: GROUP_IDS.assignedByMe, status: "Waiting" };
  }
  if (item.status === "Looks Done") {
    return { groupId: GROUP_IDS.assignedToMe, status: "Looks Done" };
  }
  return { groupId: GROUP_IDS.assignedToMe, status: "Open" };
}

function formatDue(value: string): string {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function readStoredXp(): number {
  if (typeof window === "undefined") return 0;
  const raw = window.localStorage.getItem(XP_KEY);
  const value = raw ? Number(raw) : 0;
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function subline(item: ChecklistItem): { lead: string; accent: string; tone: "overdue" | "today" | "muted" } {
  const lead: string[] = [];
  if (item.person) lead.push(item.person);
  if (item.status === "Looks Done" && !isCompleted(item)) lead.push("Looks Done");
  if (item.urgency === "Overdue" || item.urgency === "Due Today") {
    return {
      lead: lead.join(" · "),
      accent: item.urgency,
      tone: item.urgency === "Overdue" ? "overdue" : "today",
    };
  }
  if (item.dueDate) lead.push(`Due ${formatDue(item.dueDate)}`);
  else if (item.urgency) lead.push(item.urgency);
  return { lead: lead.join(" · "), accent: "", tone: "muted" };
}

export function ChecklistApp() {
  const [data, setData] = useState<ItemsResponse | null>(null);
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState<ViewId>("all-open");
  const [query, setQuery] = useState("");
  const [urgency, setUrgency] = useState<UrgencyFilter>("All");
  const [source, setSource] = useState<SourceFilter>("All");
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<ToastState | null>(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [bucket, setBucket] = useState<OpenGroupId>(GROUP_IDS.assignedToMe);
  const [newUrgency, setNewUrgency] = useState<(typeof URGENCIES)[number]>("This Week");
  const [person, setPerson] = useState("");
  const [dueDate, setDueDate] = useState("");
  const burstOrigin = useRef<MouseEvent<HTMLInputElement> | null>(null);
  const [xp, setXp] = useState(0);
  const [xpPop, setXpPop] = useState<XpPop | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [hudPulse, setHudPulse] = useState(false);

  async function load(isRefresh = false) {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError("");
    try {
      const next = await fetchItems();
      setData(next);
      setItems(next.items);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load items.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    setXp(readStoredXp());
    void load();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.undo ? 8000 : 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!xpPop) return;
    const timer = window.setTimeout(() => setXpPop(null), 900);
    return () => window.clearTimeout(timer);
  }, [xpPop]);

  useEffect(() => {
    if (!flashId) return;
    const timer = window.setTimeout(() => setFlashId(null), 700);
    return () => window.clearTimeout(timer);
  }, [flashId]);

  useEffect(() => {
    if (!hudPulse) return;
    const timer = window.setTimeout(() => setHudPulse(false), 700);
    return () => window.clearTimeout(timer);
  }, [hudPulse]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => matchesFilters(item, needle, urgency, source));
  }, [items, query, urgency, source]);

  const completedCount = items.filter((item) => isCompleted(item)).length;
  const totalCount = items.length;
  const progressPct = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);
  const activeFilterCount = (urgency !== "All" ? 1 : 0) + (source !== "All" ? 1 : 0) + (query.trim() ? 1 : 0);

  const sections = useMemo(() => {
    if (view === "completed") {
      return [{ title: "", items: sortItems(filtered.filter(isCompleted)) }];
    }
    if (view === "assigned-to-me") {
      return [
        {
          title: "",
          items: sortItems(filtered.filter((item) => !isCompleted(item) && item.groupId === GROUP_IDS.assignedToMe)),
        },
      ];
    }
    if (view === "assigned-by-me") {
      return [
        {
          title: "",
          items: sortItems(filtered.filter((item) => !isCompleted(item) && item.groupId === GROUP_IDS.assignedByMe)),
        },
      ];
    }
    const open = filtered.filter((item) => !isCompleted(item));
    return [
      { title: "Looks Done", items: sortItems(open.filter((item) => item.status === "Looks Done")) },
      {
        title: "I Owe",
        items: sortItems(open.filter((item) => item.status !== "Looks Done" && item.groupId === GROUP_IDS.assignedToMe)),
      },
      {
        title: "Waiting",
        items: sortItems(open.filter((item) => item.status !== "Looks Done" && item.groupId === GROUP_IDS.assignedByMe)),
      },
    ];
  }, [filtered, view]);

  function replaceItem(next: ChecklistItem) {
    setItems((current) => current.map((item) => (item.id === next.id ? next : item)));
  }

  function writeXp(updater: (current: number) => number) {
    setXp((current) => {
      const safe = Math.max(0, updater(current));
      window.localStorage.setItem(XP_KEY, String(safe));
      return safe;
    });
  }

  function awardXp(item: ChecklistItem) {
    const amount = xpFor(item);
    writeXp((current) => current + amount);
    setXpPop({ id: item.id, amount });
    setFlashId(item.id);
    setHudPulse(true);
  }

  function revokeXp(item: ChecklistItem) {
    writeXp((current) => current - xpFor(item));
  }

  async function handleComplete(item: ChecklistItem, event?: MouseEvent<HTMLElement>) {
    const previous = item;
    const optimistic: ChecklistItem = {
      ...item,
      status: "Done",
      groupId: GROUP_IDS.completed,
      groupTitle: "Completed",
    };
    burstConfetti(originFromEvent(event ?? null, item.id), item.urgency === "Overdue");
    replaceItem(optimistic);
    awardXp(previous);
    setExpandedId((current) => (current === item.id ? null : current));
    setBusyIds((current) => ({ ...current, [item.id]: true }));
    try {
      const saved = await completeItemRequest(item.id);
      replaceItem(saved);
      setToast({
        message: data?.mode === "live" ? "Synced to Monday" : "Checked off in demo mode",
        tone: "ok",
        undo: () => {
          void handleReopen(saved, reopenTarget(previous), previous);
        },
      });
    } catch (error) {
      replaceItem(previous);
      revokeXp(previous);
      setToast({
        message: error instanceof Error ? error.message : "Could not check off the item.",
        tone: "error",
      });
    } finally {
      setBusyIds((current) => ({ ...current, [item.id]: false }));
    }
  }

  async function handleReopen(item: ChecklistItem, target = reopenTarget(item), restore?: ChecklistItem) {
    const previous = item;
    const optimistic: ChecklistItem = restore ?? {
      ...item,
      groupId: target.groupId,
      groupTitle: target.groupId === GROUP_IDS.assignedByMe ? "Assigned by Me (Waiting On Others)" : "Assigned to Me (I Owe)",
      status: target.status,
    };
    replaceItem(optimistic);
    if (isCompleted(previous)) revokeXp(restore ?? previous);
    setBusyIds((current) => ({ ...current, [item.id]: true }));
    try {
      const saved = await reopenItemRequest(item.id, target.groupId, target.status);
      replaceItem(saved);
      setToast({
        message: data?.mode === "live" ? "Reopened on Monday" : "Reopened in demo mode",
        tone: "ok",
      });
    } catch (error) {
      replaceItem(previous);
      if (isCompleted(previous)) awardXp(restore ?? previous);
      setToast({
        message: error instanceof Error ? error.message : "Could not reopen the item.",
        tone: "error",
      });
    } finally {
      setBusyIds((current) => ({ ...current, [item.id]: false }));
    }
  }

  async function handleArchive(item: ChecklistItem) {
    const confirmed = window.confirm(`Archive “${item.name}”? This removes it from the Monday board list.`);
    if (!confirmed) return;
    const previous = items;
    setItems((current) => current.filter((entry) => entry.id !== item.id));
    setExpandedId((current) => (current === item.id ? null : current));
    try {
      await archiveItemRequest(item.id);
      setToast({
        message: data?.mode === "live" ? "Archived on Monday" : "Archived in demo mode",
        tone: "ok",
      });
    } catch (error) {
      setItems(previous);
      setToast({
        message: error instanceof Error ? error.message : "Could not archive the item.",
        tone: "error",
      });
    }
  }

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    const name = title.trim();
    if (!name) {
      setToast({ message: "Add a title before saving.", tone: "error" });
      return;
    }
    setAdding(true);
    try {
      const item = await createItemRequest({
        name,
        groupId: bucket,
        status: bucket === GROUP_IDS.assignedByMe ? "Waiting" : "Open",
        urgency: newUrgency,
        source: "Monday",
        person: person.trim(),
        dueDate,
        notes: "",
      });
      setItems((current) => [item, ...current]);
      setTitle("");
      setPerson("");
      setDueDate("");
      setQuickAddOpen(false);
      setToast({
        message: data?.mode === "live" ? "Added to Monday" : "Added in demo mode",
        tone: "ok",
      });
    } catch (error) {
      setToast({
        message: error instanceof Error ? error.message : "Could not add the item.",
        tone: "error",
      });
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="app">
      {data?.mode === "demo" ? (
        <div className="banner" role="status">
          Sample data until <strong>MONDAY_API_TOKEN</strong> is added in Secrets.
        </div>
      ) : null}

      <header className="header">
        <h1>Chief of Staff</h1>
        <div className={`hud ${hudPulse ? "pulse" : ""}`} aria-live="polite">
          <span className="hud-meter">
            {loading ? "—" : `${completedCount}/${totalCount}`} · {xp} XP
          </span>
          <div className="progress-track" aria-hidden="true">
            <div className="progress-fill" style={{ width: `${loading ? 0 : progressPct}%` }} />
          </div>
          {xpPop ? <span className="xp-pop">+{xpPop.amount} XP</span> : null}
        </div>
        <div className="header-actions">
          <button
            type="button"
            className={searchOpen || activeFilterCount > 0 ? "icon-btn active" : "icon-btn"}
            aria-label="Search and filters"
            aria-expanded={searchOpen}
            onClick={() => setSearchOpen((open) => !open)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="M16 16.5 20 20.5" />
            </svg>
            {activeFilterCount > 0 ? <span className="count-badge">{activeFilterCount}</span> : null}
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={refreshing ? "Refreshing" : "Refresh"}
            onClick={() => void load(true)}
            disabled={refreshing}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 12a8 8 0 1 1-2.2-5.5" />
              <path d="M20 5v5h-5" />
            </svg>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            aria-expanded={quickAddOpen}
            onClick={() => setQuickAddOpen((open) => !open)}
          >
            + Add
          </button>
        </div>
      </header>

      {searchOpen ? (
        <div className="filters">
          <input
            aria-label="Search tasks"
            placeholder="Search tasks"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoFocus
          />
          <div className="pills" role="group" aria-label="Urgency filters">
            {(["All", ...URGENCIES, "Looks Done"] as UrgencyFilter[]).map((value) => (
              <button
                key={value}
                type="button"
                className={urgency === value ? "filter active" : "filter"}
                onClick={() => setUrgency(value)}
              >
                {value}
              </button>
            ))}
          </div>
          <div className="pills" role="group" aria-label="Source filters">
            {(["All", ...SOURCES] as SourceFilter[]).map((value) => (
              <button
                key={value}
                type="button"
                className={source === value ? "filter active" : "filter"}
                onClick={() => setSource(value)}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {quickAddOpen ? (
        <form className="quick-add" onSubmit={(event) => void handleAdd(event)}>
          <input
            aria-label="New item title"
            placeholder="Add a task"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            autoFocus
          />
          <select aria-label="Bucket" value={bucket} onChange={(event) => setBucket(event.target.value as OpenGroupId)}>
            <option value={GROUP_IDS.assignedToMe}>I Owe</option>
            <option value={GROUP_IDS.assignedByMe}>Waiting</option>
          </select>
          <select
            aria-label="Urgency"
            value={newUrgency}
            onChange={(event) => setNewUrgency(event.target.value as (typeof URGENCIES)[number])}
          >
            {URGENCIES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <input aria-label="Person" placeholder="Person" value={person} onChange={(event) => setPerson(event.target.value)} />
          <input aria-label="Due date" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={adding}>
            {adding ? "Adding…" : "Add"}
          </button>
        </form>
      ) : null}

      <nav className="tabs" aria-label="Checklist views">
        {VIEWS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className={view === entry.id ? "tab active" : "tab"}
            onClick={() => setView(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </nav>

      {loadError ? <p className="error-banner">{loadError}</p> : null}
      {loading ? <p className="empty">Loading checklist…</p> : null}

      {!loading &&
        sections.map((section) => (
          <section key={section.title || "list"} className="section">
            {section.title ? (
              <div className="section-head">
                <h2>{section.title}</h2>
                <span>{section.items.length}</span>
              </div>
            ) : null}
            {section.items.length === 0 ? <p className="empty">No items in this view.</p> : null}
            <ul className="list">
              {section.items.map((item) => {
                const done = isCompleted(item);
                const href = safeHttpUrl(item.linkUrl);
                const open = expandedId === item.id;
                const meta = subline(item);
                return (
                  <li
                    key={item.id}
                    data-item-id={item.id}
                    className={`${done ? "row done" : "row"}${flashId === item.id ? " flash" : ""}${open ? " open" : ""}`}
                  >
                    <div className="row-main">
                      <label className="check" data-check-id={item.id}>
                        <input
                          type="checkbox"
                          checked={done}
                          disabled={Boolean(busyIds[item.id]) || done}
                          aria-label={done ? `${item.name} is done` : `Mark ${item.name} done`}
                          onClick={(event) => {
                            if (!done) burstOrigin.current = event;
                          }}
                          onChange={() => {
                            if (done) return;
                            const originEvent = burstOrigin.current;
                            burstOrigin.current = null;
                            void handleComplete(item, originEvent ?? undefined);
                          }}
                        />
                        <span className="checkmark" aria-hidden="true" />
                      </label>
                      <button
                        type="button"
                        className="row-body"
                        aria-expanded={open}
                        onClick={() => setExpandedId((current) => (current === item.id ? null : item.id))}
                      >
                        <strong>{item.name}</strong>
                        {meta.lead || meta.accent ? (
                          <span className="subline">
                            {meta.lead}
                            {meta.lead && meta.accent ? " · " : ""}
                            {meta.accent ? <span className={`tone-${meta.tone}`}>{meta.accent}</span> : null}
                          </span>
                        ) : null}
                      </button>
                      {done ? (
                        <button
                          type="button"
                          className="text-btn reopen"
                          disabled={Boolean(busyIds[item.id])}
                          onClick={() => void handleReopen(item)}
                        >
                          Reopen
                        </button>
                      ) : null}
                    </div>
                    {open ? (
                      <div className="detail">
                        {item.notes ? <p className="notes">{item.notes}</p> : <p className="notes">No notes.</p>}
                        <div className="detail-meta">
                          {item.source ? <span>{item.source}</span> : null}
                          {href ? (
                            <a href={href} target="_blank" rel="noreferrer">
                              Open source
                            </a>
                          ) : null}
                          <button type="button" className="text-btn" onClick={() => void handleArchive(item)}>
                            Archive
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

      <footer className="footer">
        <a href={data?.boardUrl ?? BOARD_URL} target="_blank" rel="noreferrer">
          Monday board
        </a>
      </footer>

      {toast ? (
        <div className={`toast toast-${toast.tone}`} role="status">
          <span>{toast.message}</span>
          {toast.undo ? (
            <button
              type="button"
              className="text-btn"
              onClick={() => {
                const undo = toast.undo;
                setToast(null);
                undo?.();
              }}
            >
              Undo
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
