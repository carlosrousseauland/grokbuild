"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { GROUPS, URGENCIES, XP_NORMAL, XP_OVERDUE } from "../lib/constants.js";

const TABS = [
  { id: "all", label: "All" },
  { id: "owe", label: "I Owe" },
  { id: "waiting", label: "Waiting" },
  { id: "done", label: "Done" },
];

function xpFor(task) {
  return task.urgency === "Overdue" ? XP_OVERDUE : XP_NORMAL;
}

function isDone(task) {
  return task.status === "Done" || task.groupId === GROUPS.done;
}

function subline(task) {
  const bits = [];
  if (task.person) bits.push(task.person);
  if (task.urgency) bits.push(task.urgency);
  else if (task.dueDate) bits.push(task.dueDate);
  return bits.join(" · ");
}

function matchesQuery(task, query) {
  if (!query) return true;
  const hay = [task.title, task.person, task.notes, task.source, task.urgency]
    .join(" ")
    .toLowerCase();
  return hay.includes(query);
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function ConfettiCanvas({ bursts }) {
  const canvasRef = useRef(null);
  const particlesRef = useRef([]);
  const frameRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particlesRef.current = particlesRef.current.filter((p) => p.life > 0);
      for (const p of particlesRef.current) {
        p.vy += 0.12;
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 1;
        ctx.globalAlpha = Math.max(p.life / p.maxLife, 0);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size * 0.6);
      }
      ctx.globalAlpha = 1;
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(frameRef.current);
    };
  }, []);

  useEffect(() => {
    if (!bursts.length || prefersReducedMotion()) return;
    const latest = bursts[bursts.length - 1];
    const colors = ["#34d399", "#22d3ee", "#f5c542", "#a78bfa", "#ffffff"];
    const count = latest.big ? 28 : 18;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = (latest.big ? 3.4 : 2.6) + Math.random() * 2.2;
      particlesRef.current.push({
        x: latest.x,
        y: latest.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.4,
        size: latest.big ? 5 + Math.random() * 3 : 3.5 + Math.random() * 2.5,
        color: colors[i % colors.length],
        life: 48 + Math.floor(Math.random() * 10),
        maxLife: 56,
      });
    }
  }, [bursts]);

  return <canvas ref={canvasRef} className="fx-layer" aria-hidden="true" />;
}

export default function ChecklistApp() {
  const [mode, setMode] = useState("demo");
  const [tasks, setTasks] = useState([]);
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [urgencyFilter, setUrgencyFilter] = useState("All");
  const [searchOpen, setSearchOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [xp, setXp] = useState(0);
  const [xpReady, setXpReady] = useState(false);
  const [xpPulse, setXpPulse] = useState(false);
  const [xpPop, setXpPop] = useState(null);
  const [bursts, setBursts] = useState([]);
  const [toast, setToast] = useState(null);
  const [draft, setDraft] = useState({
    title: "",
    groupId: GROUPS.owe,
    urgency: "This Week",
    person: "",
    dueDate: "",
    notes: "",
  });
  const toastTimer = useRef(null);
  const awardedXp = useRef({});

  const loadBoard = async (reset = false) => {
    setError("");
    const response = await fetch(`/api/board${reset ? "?reset=1" : ""}`, { cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.error || "Could not load the checklist");
    }
    setMode(payload.mode);
    setTasks(payload.tasks || []);
  };

  useEffect(() => {
    const stored = Number(window.localStorage.getItem("cos-xp") || "0");
    if (Number.isFinite(stored) && stored > 0) setXp(stored);
    setXpReady(true);
    loadBoard()
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!xpReady) return;
    window.localStorage.setItem("cos-xp", String(xp));
  }, [xp, xpReady]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter((task) => {
      if (!matchesQuery(task, q)) return false;
      if (urgencyFilter !== "All" && task.urgency !== urgencyFilter) return false;
      if (tab === "done") return isDone(task);
      if (isDone(task)) return false;
      if (tab === "owe") return task.groupId === GROUPS.owe || task.originalGroupId === GROUPS.owe;
      if (tab === "waiting") {
        return task.groupId === GROUPS.waiting || task.originalGroupId === GROUPS.waiting;
      }
      return true;
    });
  }, [tasks, tab, query, urgencyFilter]);

  const grouped = useMemo(() => {
    if (tab !== "all") return [{ id: tab, label: null, items: visible }];
    return [
      {
        id: "looks",
        label: "Looks Done (Verify & Check Off)",
        items: visible.filter((task) => task.status === "Looks Done"),
      },
      {
        id: "owe",
        label: "I Owe",
        items: visible.filter((task) => task.status !== "Looks Done" && task.originalGroupId === GROUPS.owe),
      },
      {
        id: "waiting",
        label: "Waiting",
        items: visible.filter(
          (task) => task.status !== "Looks Done" && task.originalGroupId === GROUPS.waiting,
        ),
      },
    ].filter((group) => group.items.length);
  }, [tab, visible]);

  const cleared = tasks.filter(isDone).length;
  const total = tasks.length || 1;
  const percent = Math.round((cleared / total) * 100);

  const showToast = (next) => {
    setToast(next);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  };

  const bumpXp = (amount, point) => {
    setXp((value) => Math.max(0, value + amount));
    setXpPulse(true);
    window.setTimeout(() => setXpPulse(false), 420);
    if (amount > 0 && point) {
      setXpPop({ amount, x: point.x, y: point.y, id: Date.now() });
      window.setTimeout(() => setXpPop(null), 800);
    }
  };

  const fireConfetti = (point, big) => {
    if (prefersReducedMotion()) return;
    setBursts((current) => [...current.slice(-8), { ...point, big, id: Date.now() + Math.random() }]);
  };

  const replaceTask = (id, updater) => {
    setTasks((current) => current.map((task) => (task.id === id ? updater(task) : task)));
  };

  const completeTask = async (task, event) => {
    if (isDone(task)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const point = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const gained = xpFor(task);
    const snapshot = { ...task };

    replaceTask(task.id, (current) => ({
      ...current,
      previousStatus: current.status,
      originalGroupId: current.groupId === GROUPS.done ? current.originalGroupId : current.groupId,
      status: "Done",
      groupId: GROUPS.done,
    }));
    awardedXp.current[task.id] = gained;
    bumpXp(gained, point);
    fireConfetti(point, task.urgency === "Overdue");
    showToast({
      message: "Checked off",
      undo: async () => {
        await undoComplete(snapshot, gained);
      },
    });

    try {
      const response = await fetch(`/api/tasks/${task.id}/complete`, { method: "POST" });
      if (!response.ok) throw new Error("complete failed");
    } catch {
      replaceTask(task.id, () => snapshot);
      delete awardedXp.current[task.id];
      bumpXp(-gained);
      setToast(null);
      setError("Could not sync that check-off. Restored the task.");
    }
  };

  const undoComplete = async (snapshot, gained) => {
    replaceTask(snapshot.id, () => snapshot);
    delete awardedXp.current[snapshot.id];
    bumpXp(-gained);
    setToast(null);
    try {
      const response = await fetch(`/api/tasks/${snapshot.id}/reopen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: snapshot.status,
          groupId: snapshot.originalGroupId || snapshot.groupId,
        }),
      });
      if (!response.ok) throw new Error("undo failed");
    } catch {
      replaceTask(snapshot.id, (current) => ({
        ...current,
        status: "Done",
        groupId: GROUPS.done,
      }));
      awardedXp.current[snapshot.id] = gained;
      bumpXp(gained);
      setError("Could not undo that check-off.");
    }
  };

  const reopenTask = async (task) => {
    const snapshot = { ...task };
    const restoreStatus =
      task.previousStatus && task.previousStatus !== "Done"
        ? task.previousStatus
        : task.originalGroupId === GROUPS.waiting
          ? "Waiting"
          : "Open";
    const restoreGroup = task.originalGroupId === GROUPS.waiting ? GROUPS.waiting : GROUPS.owe;

    replaceTask(task.id, (current) => ({
      ...current,
      status: restoreStatus,
      groupId: restoreGroup,
    }));
    const gained = awardedXp.current[task.id];
    if (gained) {
      delete awardedXp.current[task.id];
      bumpXp(-gained);
    }

    try {
      const response = await fetch(`/api/tasks/${task.id}/reopen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: restoreStatus, groupId: restoreGroup }),
      });
      if (!response.ok) throw new Error("reopen failed");
    } catch {
      replaceTask(task.id, () => snapshot);
      if (gained) {
        awardedXp.current[task.id] = gained;
        bumpXp(gained);
      }
      setError("Could not reopen that task.");
    }
  };

  const archiveTask = async (task) => {
    const snapshot = tasks;
    setTasks((current) => current.filter((item) => item.id !== task.id));
    setExpandedId(null);
    try {
      const response = await fetch(`/api/tasks/${task.id}/archive`, { method: "POST" });
      if (!response.ok) throw new Error("archive failed");
    } catch {
      setTasks(snapshot);
      setError("Could not archive that task.");
    }
  };

  const submitAdd = async (event) => {
    event.preventDefault();
    if (!draft.title.trim()) return;
    const tempId = `temp-${Date.now()}`;
    const optimistic = {
      id: tempId,
      title: draft.title.trim(),
      status: draft.groupId === GROUPS.waiting ? "Waiting" : "Open",
      urgency: draft.urgency,
      source: "Monday",
      person: draft.person.trim(),
      dueDate: draft.dueDate,
      link: null,
      notes: draft.notes.trim(),
      groupId: draft.groupId,
      originalGroupId: draft.groupId,
    };
    setTasks((current) => [optimistic, ...current]);
    setAddOpen(false);
    const payload = { ...draft };
    setDraft({
      title: "",
      groupId: GROUPS.owe,
      urgency: "This Week",
      person: "",
      dueDate: "",
      notes: "",
    });

    try {
      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error("add failed");
      setTasks((current) => current.map((task) => (task.id === tempId ? body.task : task)));
    } catch {
      setTasks((current) => current.filter((task) => task.id !== tempId));
      setError("Could not add that task.");
    }
  };

  const refresh = async () => {
    setLoading(true);
    try {
      await loadBoard(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="shell">
      {mode === "demo" ? (
        <p className="demo-notice">Sample data until MONDAY_API_TOKEN is added in Secrets.</p>
      ) : null}

      <header className="topbar">
        <h1 className="brand">Chief of Staff</h1>
        <div className="hud" aria-label="Progress">
          <div className="hud-meta">
            <strong>
              {cleared}/{tasks.length}
            </strong>{" "}
            · {percent}%
          </div>
          <div className="progress" aria-hidden="true">
            <span style={{ width: `${percent}%` }} />
          </div>
          <div className={`xp${xpPulse ? " pulse" : ""}`}>{xp} XP</div>
        </div>
        <div className="tools">
          <button
            className="icon-btn"
            type="button"
            aria-label="Search"
            aria-pressed={searchOpen}
            onClick={() => setSearchOpen((open) => !open)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
          </button>
          <button className="icon-btn" type="button" aria-label="Refresh" onClick={refresh}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 12a9 9 0 1 1-2.6-6.3" />
              <path d="M21 4v6h-6" />
            </svg>
          </button>
          <button className="add-btn" type="button" onClick={() => setAddOpen((open) => !open)}>
            + Add
          </button>
        </div>
      </header>

      {searchOpen ? (
        <div className="search-panel">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tasks"
            autoFocus
          />
          <div className="chips">
            {["All", ...URGENCIES].map((label) => (
              <button
                key={label}
                type="button"
                className={`chip${urgencyFilter === label ? " active" : ""}`}
                onClick={() => setUrgencyFilter(label)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {addOpen ? (
        <form className="quick-add" onSubmit={submitAdd}>
          <input
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            placeholder="Task title"
            required
          />
          <div className="quick-add-grid">
            <select
              value={draft.groupId}
              onChange={(event) => setDraft({ ...draft, groupId: event.target.value })}
            >
              <option value={GROUPS.owe}>I Owe</option>
              <option value={GROUPS.waiting}>Waiting</option>
            </select>
            <select
              value={draft.urgency}
              onChange={(event) => setDraft({ ...draft, urgency: event.target.value })}
            >
              {URGENCIES.map((urgency) => (
                <option key={urgency} value={urgency}>
                  {urgency}
                </option>
              ))}
            </select>
            <input
              value={draft.person}
              onChange={(event) => setDraft({ ...draft, person: event.target.value })}
              placeholder="Person"
            />
            <input
              type="date"
              value={draft.dueDate}
              onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })}
            />
          </div>
          <textarea
            value={draft.notes}
            onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
            placeholder="Notes"
          />
          <div className="quick-add-actions">
            <button className="ghost-btn" type="button" onClick={() => setAddOpen(false)}>
              Cancel
            </button>
            <button className="primary-btn" type="submit">
              Add task
            </button>
          </div>
        </form>
      ) : null}

      <nav className="tabs" aria-label="Checklist views">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`tab${tab === item.id ? " active" : ""}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {error ? <p className="error-banner">{error}</p> : null}
      {loading ? <p className="empty">Loading checklist…</p> : null}

      {!loading && !grouped.some((group) => group.items.length) ? (
        <p className="empty">Nothing here right now.</p>
      ) : null}

      {!loading &&
        grouped.map((group) => (
          <section key={group.id}>
            {group.label ? <h2 className="group-label">{group.label}</h2> : null}
            {group.items.map((task) => {
              const done = isDone(task);
              const expanded = expandedId === task.id;
              const hot = task.urgency === "Overdue";
              const soon = task.urgency === "Due Today";
              return (
                <article key={task.id} className={`task${done ? " done" : ""}`}>
                  <div className="task-row">
                    {done ? (
                      <span className="check done" aria-hidden="true">
                        ✓
                      </span>
                    ) : (
                      <button
                        className="check"
                        type="button"
                        aria-label={`Check off ${task.title}`}
                        onClick={(event) => completeTask(task, event)}
                      >
                        ✓
                      </button>
                    )}
                    <button
                      className="task-main"
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : task.id)}
                    >
                      <span className="task-title">{task.title}</span>
                      <span className={`task-sub${hot ? " hot" : soon ? " soon" : ""}`}>
                        {subline(task)}
                      </span>
                    </button>
                    {tab === "done" && done ? (
                      <button className="reopen-btn" type="button" onClick={() => reopenTask(task)}>
                        Reopen
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                  {expanded ? (
                    <div className="detail">
                      {task.notes ? <p>{task.notes}</p> : <p>No notes.</p>}
                      <div className="detail-meta">
                        {task.source ? <span>{task.source}</span> : null}
                        {task.link?.url ? (
                          <a
                            className="source-link"
                            href={task.link.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Open source
                          </a>
                        ) : null}
                        <button className="archive-btn" type="button" onClick={() => archiveTask(task)}>
                          Archive
                        </button>
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </section>
        ))}

      {toast ? (
        <div className="toast" role="status">
          <span>{toast.message}</span>
          {toast.undo ? (
            <button type="button" onClick={toast.undo}>
              Undo
            </button>
          ) : null}
        </div>
      ) : null}

      {xpPop ? (
        <div className="xp-pop" style={{ left: xpPop.x - 6, top: xpPop.y - 30 }}>
          +{xpPop.amount} XP
        </div>
      ) : null}

      <ConfettiCanvas bursts={bursts} />
    </div>
  );
}
