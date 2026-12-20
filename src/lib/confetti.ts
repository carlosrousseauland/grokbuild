const COLORS = ["#10B981", "#06B6D4", "#FBBF24", "#A78BFA", "#F8FAFC"];
const OVERLAY_ID = "checklist-confetti-overlay";

type BurstOrigin = {
  x: number;
  y: number;
};

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function overlay(): HTMLElement {
  const existing = document.getElementById(OVERLAY_ID);
  if (existing) return existing;
  const node = document.createElement("div");
  node.id = OVERLAY_ID;
  node.className = "confetti-overlay";
  node.setAttribute("aria-hidden", "true");
  document.body.appendChild(node);
  return node;
}

function random(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function originFromEvent(event: { clientX: number; clientY: number; detail?: number } | null, itemId: string): BurstOrigin {
  if (event && event.detail !== 0 && (event.clientX !== 0 || event.clientY !== 0)) {
    return { x: event.clientX, y: event.clientY };
  }
  const check = document.querySelector(`[data-check-id="${CSS.escape(itemId)}"]`);
  if (check) {
    const rect = check.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }
  const row = document.querySelector(`[data-item-id="${CSS.escape(itemId)}"]`);
  if (row) {
    const rect = row.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

export function burstConfetti(origin: BurstOrigin, festive = false): void {
  if (typeof window === "undefined" || prefersReducedMotion()) return;

  const root = overlay();
  const count = festive ? 24 : 18;
  const pieces: HTMLElement[] = [];

  for (let index = 0; index < count; index += 1) {
    const piece = document.createElement("span");
    const angle = (Math.PI * 2 * index) / count + random(-0.28, 0.28);
    const distance = festive ? random(28, 62) : random(22, 48);
    const fall = random(36, 78);
    const duration = Math.round(random(700, 900));
    piece.className = "confetti-piece";
    piece.style.left = `${origin.x}px`;
    piece.style.top = `${origin.y}px`;
    piece.style.background = COLORS[index % COLORS.length];
    piece.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
    piece.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
    piece.style.setProperty("--fall", `${fall}px`);
    piece.style.setProperty("--rot", `${Math.round(random(-180, 180))}deg`);
    piece.style.setProperty("--dur", `${duration}ms`);
    piece.style.width = `${festive ? random(5, 8) : random(4, 7)}px`;
    piece.style.height = `${festive ? random(7, 11) : random(6, 9)}px`;
    root.appendChild(piece);
    pieces.push(piece);

    const cleanup = () => {
      piece.remove();
    };
    piece.addEventListener("animationend", cleanup, { once: true });
    window.setTimeout(cleanup, duration + 80);
  }
}
