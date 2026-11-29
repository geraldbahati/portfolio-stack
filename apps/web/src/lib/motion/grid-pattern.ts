const SVG_NS = "http://www.w3.org/2000/svg";
const TRAIL_MS = 800;

export const GRID_CELL = 32;

type Square = {
  x: number;
  y: number;
  timestamp: number;
  isCenter: boolean;
  opacity: number;
  scale: number;
};

type PointerSample = {
  x: number;
  y: number;
  target: EventTarget | null;
};

export function surroundingCells(
  cx: number,
  cy: number,
  count = 4,
  radius = 1,
): Array<{ x: number; y: number }> {
  const cells: Array<{ x: number; y: number }> = [];
  const used = new Set([`${cx}-${cy}`]);
  const span = radius * 2 + 1;
  let attempts = 0;
  while (cells.length < count && attempts < count * 3) {
    attempts += 1;
    const x = cx + Math.floor(Math.random() * span) - radius;
    const y = cy + Math.floor(Math.random() * span) - radius;
    const key = `${x}-${y}`;
    if (!used.has(key)) {
      used.add(key);
      cells.push({ x, y });
    }
  }
  return cells;
}

export function mountGridPattern(slot: HTMLElement) {
  const svg = slot.querySelector("svg");
  const group = svg?.querySelector<SVGGElement>("[data-grid-highlights]");
  if (!svg || !group) {
    return () => undefined;
  }

  const pool: SVGRectElement[] = [];
  const trail: Square[] = [];
  const pendingPointers: PointerSample[] = [];
  let current: { x: number; y: number } | null = null;
  let surrounding: Array<{ x: number; y: number }> = [];
  let moving = false;
  let leaveTimer = 0;
  let raf = 0;
  let pendingScroll = false;
  let lastPointer: { x: number; y: number } | null = null;
  const primary =
    getComputedStyle(document.documentElement).getPropertyValue("--color-primary").trim() ||
    "oklch(0.6716 0.1368 48.513)";

  const rectAt = (index: number) => {
    const existing = pool[index];
    if (existing) {
      existing.removeAttribute("display");
      return existing;
    }
    const rect = document.createElementNS(SVG_NS, "rect");
    rect.setAttribute("fill", "none");
    group.appendChild(rect);
    pool[index] = rect;
    return rect;
  };

  const tick = () => {
    raf = 0;
    const now = Date.now();
    flushPointers(now);
    const live = trail.filter((square) => now - square.timestamp < TRAIL_MS);
    trail.length = 0;
    trail.push(...live);

    const render: Square[] = [...live];
    if (current && moving) {
      render.push({
        x: current.x,
        y: current.y,
        timestamp: now,
        isCenter: true,
        opacity: 1,
        scale: 1,
      });
      for (const cell of surrounding) {
        render.push({
          x: cell.x,
          y: cell.y,
          timestamp: now,
          isCenter: false,
          opacity: 0.7,
          scale: 0.9,
        });
      }
    }

    render.forEach((square, index) => {
      const age = (now - square.timestamp) / TRAIL_MS;
      const rect = rectAt(index);
      rect.setAttribute("x", String(square.x * GRID_CELL + 0.5));
      rect.setAttribute("y", String(square.y * GRID_CELL + 0.5));
      rect.setAttribute("width", String(GRID_CELL - 1));
      rect.setAttribute("height", String(GRID_CELL - 1));
      rect.setAttribute("stroke", primary);
      rect.setAttribute("stroke-width", square.isCenter ? "2" : "1.5");
      rect.setAttribute("opacity", String(square.opacity * (1 - age)));
      rect.style.transform = `scale(${square.scale})`;
      rect.style.transformOrigin = `${square.x * GRID_CELL + GRID_CELL / 2}px ${square.y * GRID_CELL + GRID_CELL / 2}px`;
    });

    for (let index = render.length; index < pool.length; index += 1) {
      pool[index]?.setAttribute("display", "none");
    }

    if (render.length > 0) {
      raf = requestAnimationFrame(tick);
    }
  };

  const schedule = () => {
    if (raf === 0) {
      raf = requestAnimationFrame(tick);
    }
  };

  const clearHoverState = () => {
    current = null;
    surrounding = [];
    moving = false;
  };

  const clearHover = () => {
    clearHoverState();
    schedule();
  };

  const flushPointers = (now: number) => {
    if (pendingPointers.length === 0 && !pendingScroll) {
      return;
    }

    let bounds: DOMRect | null = null;
    let hasActiveMove = false;

    const applySample = (clientX: number, clientY: number, target: EventTarget | null) => {
      if ((target as Element | null)?.closest?.(".grid-interaction-blocked")) {
        clearHoverState();
        hasActiveMove = false;
        return;
      }

      bounds ??= svg.getBoundingClientRect();
      const x = clientX - bounds.left;
      const y = clientY - bounds.top;
      if (x < 0 || y < 0 || x > bounds.width || y > bounds.height) {
        clearHoverState();
        hasActiveMove = false;
        return;
      }

      const gridX = Math.floor(x / GRID_CELL);
      const gridY = Math.floor(y / GRID_CELL);
      moving = true;
      hasActiveMove = true;

      if (!current || current.x !== gridX || current.y !== gridY) {
        if (current) {
          trail.push({
            x: current.x,
            y: current.y,
            timestamp: now,
            isCenter: true,
            opacity: 0.8,
            scale: 0.8,
          });
          for (const cell of surrounding) {
            trail.push({
              x: cell.x,
              y: cell.y,
              timestamp: now,
              isCenter: false,
              opacity: 0.6,
              scale: 0.8,
            });
          }
        }
        current = { x: gridX, y: gridY };
        surrounding = surroundingCells(gridX, gridY);
      }
    };

    for (const sample of pendingPointers) {
      applySample(sample.x, sample.y, sample.target);
    }
    pendingPointers.length = 0;

    if (pendingScroll) {
      pendingScroll = false;
      if (lastPointer) {
        applySample(
          lastPointer.x,
          lastPointer.y,
          document.elementFromPoint(lastPointer.x, lastPointer.y),
        );
      }
    }

    window.clearTimeout(leaveTimer);
    if (hasActiveMove) {
      leaveTimer = window.setTimeout(() => {
        if (pendingPointers.length > 0 || pendingScroll) {
          return;
        }
        clearHover();
      }, 100);
    } else {
      leaveTimer = 0;
    }
  };

  const onMove = (event: PointerEvent) => {
    lastPointer = { x: event.clientX, y: event.clientY };
    pendingPointers.push({ x: event.clientX, y: event.clientY, target: event.target });
    pendingScroll = false;
    schedule();
  };

  const onScroll = () => {
    if (!lastPointer) {
      return;
    }
    pendingScroll = true;
    schedule();
  };

  let listening = false;
  const attach = () => {
    if (listening) {
      return;
    }
    listening = true;
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
  };

  const detach = () => {
    if (!listening) {
      return;
    }
    listening = false;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("scroll", onScroll);
    lastPointer = null;
    pendingPointers.length = 0;
    pendingScroll = false;
    window.clearTimeout(leaveTimer);
    leaveTimer = 0;
    clearHover();
  };

  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting) {
        attach();
      } else {
        detach();
      }
    },
    { threshold: 0 },
  );

  observer.observe(svg);

  return () => {
    observer.disconnect();
    detach();
    window.clearTimeout(leaveTimer);
    if (raf !== 0) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    for (const rect of pool) {
      rect.remove();
    }
    pool.length = 0;
    trail.length = 0;
  };
}
