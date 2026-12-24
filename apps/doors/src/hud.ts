import type { DoorsApp, DoorsHud } from "./app";
import type { Caption, Hotspot, PageInfo, Space, SpaceId } from "./engine/types";
import { EVERYTHING, FINDS, type Find, type FindId } from "./lib/finds";
import { SMALL } from "./lib/layout";
import { recallMuted, rememberFound, rememberMuted } from "./lib/memory";
import { canonicalPath, pathTo, roomAt, roomInfo } from "./lib/rooms";

const ICONS: Partial<Record<string, string>> = {
  door: '<path d="M17 47V15h22v32M17 47l13 5V21l-13-6"/><circle cx="26" cy="35" r="1"/>',
  visit: '<path d="M23 41l18-18M25 23h16v16"/>',
};

/** What the cursor turns into over something, cropped by so many pixels on every side. */
function iconOf({ cursor }: Hotspot, crop = 0) {
  const icon = cursor && ICONS[cursor];
  const size = 64 - crop * 2;
  return icon ? `<svg viewBox="${crop} ${crop} ${size} ${size}">${icon}</svg>` : "";
}

/** Milliseconds in which the words of a label fade before others take their place, as in doors.css. */
const TURN = 170;
/** Milliseconds from the last find to the word that it was the last. */
const FINALE = 4600;
const CONFETTI = ["#3fb4dc", "#ff8a2b", "#ff4f8b", "#ffd35c", "#2aa39a"];

/** A star with uneven rays, on a square from -100 to 100. */
function star(rays: number) {
  const points = Array.from({ length: rays * 2 }, (_, index) => {
    const angle = ((index + Math.random() * 0.4) / rays) * Math.PI;
    const reach = index % 2 === 0 ? 88 + Math.random() * 12 : 62 + Math.random() * 10;
    return `${Math.round(Math.cos(angle) * reach)} ${Math.round(Math.sin(angle) * reach)}`;
  });
  return `M${points.join("L")}z`;
}

const find = <T extends Element>(root: Element, selector: string) =>
  root.querySelector(selector) as T;

function element(tag: string, ...content: (string | Node)[]) {
  const made = document.createElement(tag);
  made.replaceChildren(...content);
  return made;
}

const list = (words: readonly string[]) =>
  element("ul", ...words.map((word) => element("li", word)));

/** Everything around the drawing, and the keyboard and screen-reader route through the site. */
export class Hud implements DoorsHud {
  private readonly cursor: HTMLElement;
  private readonly leave: HTMLButtonElement;
  private readonly sound: HTMLButtonElement;
  private readonly spots: HTMLElement;
  private readonly ways: HTMLElement;
  private readonly status: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly doors: HTMLAnchorElement[];
  private readonly label: HTMLElement;
  private readonly labelBody: HTMLElement;
  private readonly labelTurn: HTMLElement;
  private readonly labelPlace: HTMLElement;
  private readonly labelMore: HTMLButtonElement;
  private readonly labelName: HTMLElement;
  private readonly labelBrief: HTMLElement;
  private readonly labelClose: HTMLButtonElement;
  private readonly turns: HTMLButtonElement[];
  private readonly notice: HTMLElement;
  /** Phones pass this address on when somebody shares the page. */
  private readonly canonical: HTMLLinkElement;
  private readonly small = window.matchMedia(SMALL);
  private caption: Caption | null = null;
  private unfolded = false;
  private app: DoorsApp | null = null;
  private controls: { hotspot: Hotspot; item: HTMLLIElement }[] = [];
  private links: { hotspot: Hotspot; item: HTMLLIElement }[] = [];
  private leaving = 0;
  private turning = 0;

  constructor(private readonly world: HTMLElement) {
    this.cursor = find(world, ".cursor");
    this.leave = find(world, ".leave");
    this.sound = find(world, ".sound");
    this.spots = find(world, ".spots");
    this.ways = find(world, ".ways");
    this.status = find(world, "[role=status]");
    this.hint = find(world, ".hint");
    this.doors = [...world.querySelectorAll<HTMLAnchorElement>("[data-to]")];
    this.label = find(world, ".label");
    this.labelBody = find(world, ".label-body");
    this.labelTurn = find(world, ".label-turn");
    this.labelPlace = find(world, ".label-place");
    this.labelMore = find(world, ".label-more");
    this.labelName = find(this.labelMore, "b");
    this.labelBrief = find(this.labelMore, "b + span");
    this.labelClose = find(world, ".label-close");
    this.notice = find(world, ".notice");
    this.canonical = find(document.head, "[rel=canonical]");
    this.turns = [...this.labelTurn.querySelectorAll<HTMLButtonElement>("[data-turn]")];

    const pullable = () => this.label.toggleAttribute("data-pulls", this.small.matches);
    pullable();
    this.small.addEventListener("change", pullable);

    window.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch") return;
      world.classList.add("has-pointer");
      this.cursor.style.translate = `${event.clientX}px ${event.clientY}px`;
    });
    document.documentElement.addEventListener("pointerleave", () =>
      world.classList.remove("has-pointer"),
    );
  }

  connect(app: DoorsApp) {
    this.app = app;
    const muted = recallMuted();
    app.audio.setMuted(muted);
    this.sound.setAttribute("aria-pressed", String(!muted));
    this.sound.addEventListener("click", () => {
      const silent = !app.audio.muted;
      app.audio.setMuted(silent);
      app.audio.unlock();
      this.sound.setAttribute("aria-pressed", String(!silent));
      rememberMuted(silent);
    });
    this.leave.addEventListener("click", () => void app.travel("hallway"));
    for (const button of this.turns) {
      button.addEventListener("click", () => {
        app.audio.unlock();
        app.turn(button.dataset.turn === "1" ? 1 : -1);
      });
    }
    this.labelMore.addEventListener("click", () => this.unfold(!this.unfolded));
    this.labelClose.addEventListener("click", () => app.space?.close?.());
    window.addEventListener("keydown", ({ key }) => {
      if (key === "Escape") app.space?.close?.();
    });
    for (const door of this.doors) {
      door.addEventListener("click", (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        void app.travel(door.dataset.to as SpaceId);
      });
    }
  }

  fold() {
    const folds = this.small.matches && this.unfolded && this.caption?.place !== undefined;
    if (folds) this.unfold(false);
    return folds;
  }

  onPull(up: boolean) {
    const hangs = window.innerWidth > window.innerHeight;
    if (up === hangs) this.fold();
    else this.unfold(true);
  }

  /** On a small screen the words wait behind the title until somebody wants to read them. */
  private unfold(open: boolean) {
    this.unfolded = open;
    this.label.classList.toggle("folded", !open);
    this.labelMore.ariaExpanded = String(open);
  }

  onSpace(space: Space, passing: boolean) {
    const room = roomInfo(space.id);
    const { id, description, ink, title } = room;
    const { world } = this;
    if (!passing && roomAt(location.pathname) !== room) history.pushState(null, "", pathTo(room));
    // The page has come with the right words for the first room.
    if (world.classList.contains("open")) this.entitle({ title, path: canonicalPath(room) });
    world.dataset.space = id;
    this.unfold(false);
    world.dataset.ink = ink;
    this.leave.hidden = id === "threshold" || id === "hallway";
    if (this.status.textContent !== description) this.status.textContent = description;
    for (const door of this.doors) {
      if (door.dataset.to === id) door.setAttribute("aria-current", "location");
      else door.removeAttribute("aria-current");
    }
    const [links, controls] = [true, false].map((leads) =>
      space.hotspots.filter(({ href, label }) => label && (href !== undefined) === leads),
    ) as [Hotspot[], Hotspot[]];
    this.links = links.map((hotspot) => ({ hotspot, item: this.link(hotspot) }));
    this.ways.replaceChildren(...this.links.map(({ item }) => item));
    this.controls = controls.map((hotspot) => ({ hotspot, item: this.control(hotspot) }));
    this.spots.replaceChildren(...this.controls.map(({ item }) => item));
  }

  onFrame(space: Space, progress: number, leaving: number) {
    const passing = this.app?.isTravelling ?? false;
    this.world.classList.toggle("passing", passing);
    this.world.classList.toggle("moved", progress > 0.01);
    const caption = passing ? null : (space.caption?.(progress) ?? null);
    this.describe(caption);
    this.suggest(passing || caption ? null : (space.hint?.(progress) ?? null));
    for (const { hotspot, item } of this.controls) {
      const hidden = hotspot.enabled?.() === false;
      if (item.hidden !== hidden) item.hidden = hidden;
    }
    for (const { hotspot, item } of passing ? [] : this.links) this.lay(item, hotspot);
    const filled = Math.abs(leaving);
    if (Math.abs(filled - this.leaving) < 0.004) return;
    this.leaving = filled;
    this.leave.style.setProperty("--leaving", filled.toFixed(3));
  }

  onHover(hotspot: Hotspot | null) {
    const kind = hotspot?.cursor ?? "dot";
    if (this.cursor.dataset.kind === kind) return;
    this.cursor.dataset.kind = kind;
    const icon = hotspot && iconOf(hotspot);
    if (icon) this.cursor.innerHTML = icon;
  }

  onWait(id: SpaceId | null) {
    for (const door of this.doors) door.classList.toggle("knocking", door.dataset.to === id);
  }

  onFind(id: FindId) {
    const found = this.app?.found ?? new Set();
    rememberFound(found);
    const count = found.size;
    this.announce(FINDS.find((candidate) => candidate.id === id) as Find, count);
    if (count < FINDS.length) return;
    setTimeout(() => {
      this.announce(EVERYTHING, count);
      this.celebrate();
    }, FINALE);
  }

  onBurst(word: string, x: number, y: number) {
    const burst = element("p", element("b", word));
    burst.className = "burst";
    burst.ariaHidden = "true";
    burst.insertAdjacentHTML(
      "afterbegin",
      `<svg viewBox="-100 -100 200 200" preserveAspectRatio="none">
        <path d="${star(13)}"/><path d="${star(13)}"/>
      </svg>`,
    );
    const { notice, world } = this;
    world.appendChild(burst);
    const [across, down] = [burst.offsetWidth / 2 + 8, burst.offsetHeight / 2 + 8];
    const highest = notice.offsetTop + notice.offsetHeight + down;
    const left = Math.min(Math.max(x, across), world.clientWidth - across);
    const top = Math.min(Math.max(y - down * 0.7, highest), world.clientHeight - down);
    Object.assign(burst.style, { left: `${left}px`, top: `${top}px` });
    setTimeout(() => burst.remove(), 1500);
  }

  private announce({ color, picture, text, title }: Omit<Find, "id">, count: number) {
    const { notice } = this;
    const shapes = picture.map(
      ({ path, fill = "none", line = "currentColor" }) =>
        `<path d="${path}" fill="${fill}" stroke="${line || "none"}"/>`,
    );
    const frame = `<svg viewBox="0 0 64 64" style="background:${color}">${shapes.join("")}</svg>`;
    const words = element("p", element("b", title), text);
    notice.replaceChildren(words, element("span", `${count}/${FINDS.length}`));
    notice.insertAdjacentHTML("afterbegin", frame);
    notice.classList.remove("shown");
    void notice.offsetWidth;
    notice.classList.add("shown");
  }

  private celebrate() {
    const sheet = element("div");
    sheet.className = "confetti";
    for (let index = 0; index < 80; index++) {
      const scrap = document.createElement("i");
      const random = (least: number, most: number) => least + Math.random() * (most - least);
      scrap.style.cssText = `left:${random(0, 100)}%;background:${CONFETTI[index % CONFETTI.length]};--late:${random(0, 1.4)}s;--fall:${random(2.4, 4.6)}s;--drift:${random(-9, 9)}rem;--spin:${random(1, 4)}turn`;
      sheet.appendChild(scrap);
    }
    this.world.appendChild(sheet);
    setTimeout(() => sheet.remove(), 6500);
  }

  private suggest(hint: string | null) {
    this.hint.classList.toggle("shown", hint !== null);
    if (hint !== null && this.hint.textContent !== hint) this.hint.textContent = hint;
  }

  private entitle({ path, title }: PageInfo) {
    document.title = title;
    this.canonical.href = path;
  }

  /** Follows whatever is on show, once somebody has come for it or has turned to it. */
  private address(page: PageInfo, turned: boolean) {
    if (page.path !== location.pathname) {
      if (!turned) return;
      history.replaceState(null, "", page.path);
    }
    this.entitle(page);
  }

  /** Keeps the label about whatever is on show. */
  private describe(caption: Caption | null) {
    if (caption === this.caption) return;
    const { label } = this;
    const turns = this.caption !== null && caption !== null;
    this.caption = caption;
    label.classList.toggle("shown", caption !== null);
    clearTimeout(this.turning);
    if (!caption) return;
    if (caption.page) this.address(caption.page, turns);
    label.classList.toggle("turning", turns);
    if (!turns) return this.write(caption);
    this.turning = window.setTimeout(() => {
      const { labelBody } = this;
      const before = labelBody.offsetHeight;
      this.write(caption);
      label.classList.remove("turning");
      const sizes = [before, labelBody.offsetHeight].map((height) => ({
        height: `${height}px`,
        overflow: "clip",
      }));
      labelBody.animate(sizes, { duration: 420, easing: "cubic-bezier(0.3, 0, 0.2, 1)" });
    }, TURN);
  }

  private write({ brief = "", groups, links, note, place, tags, text, title }: Caption) {
    const parts: HTMLElement[] = [];
    if (note) parts.push(element("p", note));
    parts.push(element("h2", title));
    if (text) parts.push(element("p", text));
    if (tags?.length) parts.push(list(tags));
    if (groups) {
      const terms = groups.flatMap(({ name, tags: words }) => [
        element("dt", name),
        element("dd", words.join(", ")),
      ]);
      parts.push(element("dl", ...terms));
    }
    if (links?.length) {
      const ways = links.map(({ label, href }) => {
        const link = document.createElement("a");
        return Object.assign(link, { textContent: label, href, target: "_blank", rel: "noopener" });
      });
      parts.push(element("div", ...ways));
    }
    parts.forEach((part, index) => {
      part.style.setProperty("--i", String(index));
    });
    this.labelBody.replaceChildren(...parts);
    this.labelName.textContent = title;
    this.labelBrief.textContent = brief;
    this.labelClose.hidden = !this.app?.space?.close;
    this.labelTurn.hidden = !place;
    if (!place) return this.unfold(true);
    const [index, count] = place;
    const [back, on] = this.turns;
    const circular = this.app?.space?.turn !== undefined;
    if (back) back.disabled = !circular && index === 1;
    if (on) on.disabled = !circular && index === count;
    this.labelPlace.textContent = `${index} / ${count}`;
  }

  private control(hotspot: Hotspot) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = hotspot.label ?? "";
    this.follow(button, hotspot);
    button.addEventListener("click", () => {
      this.app?.audio.unlock();
      if (!this.app?.isTravelling) hotspot.onClick?.();
    });
    item.appendChild(button);
    return item;
  }

  private link(hotspot: Hotspot) {
    const { href = "", label = "", onClick } = hotspot;
    const link = Object.assign(document.createElement("a"), { href, draggable: false });
    if (!href.startsWith("mailto:")) Object.assign(link, { target: "_blank", rel: "noopener" });
    link.setAttribute("aria-label", label);
    link.innerHTML = iconOf(hotspot, 15);
    this.follow(link, hotspot);
    link.addEventListener("click", () => {
      this.app?.audio.unlock();
      onClick?.();
    });
    const item = document.createElement("li");
    item.appendChild(link);
    return item;
  }

  /** Whoever points at a control, or has moved the focus to it, points at what it stands for. */
  private follow(control: HTMLElement, hotspot: Hotspot) {
    for (const type of ["pointerenter", "focus"]) {
      control.addEventListener(type, () => this.app?.point(hotspot));
    }
    for (const type of ["pointerleave", "blur"]) {
      control.addEventListener(type, () => this.app?.point(null));
    }
  }

  /** Keeps a link over what it stands for. */
  private lay(item: HTMLElement, hotspot: Hotspot) {
    const outline = hotspot.enabled?.() !== false && this.app?.outline(hotspot);
    item.hidden = !outline;
    if (!outline) return;
    const [left, top, width, height] = [
      outline.left,
      outline.top,
      outline.width,
      outline.height,
    ].map((pixels) => `${Math.round(pixels)}px`) as [string, string, string, string];
    Object.assign(item.style, { left, top, width, height });
  }
}
