import type { ContactLink, Film, SpaceId } from "../engine/types";
import { pathTo, roomInfo } from "./rooms";
import type { Outcome, VisitReport } from "./visit-report";

type Pace = Pick<VisitReport, "fps" | "sharpness">;

/** Normalises a URL the way links on the page do. */
const spell = (href: string) => Object.assign(document.createElement("a"), { href }).href;

/** Collects the numbers of one visit. Stores nothing in the browser and has no visitor ID. */
export class Visit {
  private news: VisitReport = {
    outcome: "left_early",
    touch: window.matchMedia("(pointer: coarse)").matches,
  };
  private readonly told = new Set<string>();
  private readonly names = new Map<string, string>();
  private watched = !document.hidden;
  private pace: () => Pace = () => ({});

  constructor(content: Promise<{ contacts: ContactLink[]; films: Film[] }>) {
    void content.then(({ contacts, films }) => {
      for (const { href, id } of contacts) this.names.set(spell(href), `contact:${id}`);
      for (const { live, page } of films) {
        if (live) this.names.set(spell(live), `project:${page.path.split("/").at(-1)}`);
      }
    });
    document.addEventListener("click", ({ target }) => {
      const link = target instanceof Element && target.closest("a");
      if (link) this.follow(link.href);
    });
  }

  opened(pace: () => Pace) {
    this.pace = pace;
    this.became("opened");
    // Hidden tabs do not draw, so the time would be misleading.
    if (this.watched) this.news.opened_ms = Math.round(performance.now());
  }

  became(outcome: Outcome) {
    this.news.outcome = outcome;
  }

  enter(space: SpaceId) {
    this.add("rooms", pathTo(roomInfo(space)));
  }

  follow(href: string) {
    const name = this.names.get(spell(href));
    if (name) this.add("links", name);
  }

  /** Reports whenever the page is hidden, because that can be the last event. */
  reportTo(endpoint: string) {
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) return;
      this.watched = false;
      const { news } = this;
      if (news.continued && Object.keys(news).length === 1) return;
      this.news = { continued: true };
      const report = JSON.stringify({ ...news, ...this.pace() });
      navigator.sendBeacon(endpoint, new Blob([report], { type: "application/json" }));
    });
  }

  private add(list: "links" | "rooms", name: string) {
    if (this.told.has(name)) return;
    this.told.add(name);
    this.news[list] = [...(this.news[list] ?? []), name];
  }
}
