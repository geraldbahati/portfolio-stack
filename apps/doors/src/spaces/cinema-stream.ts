import type Hls from "hls.js/light";

import type { Film } from "../engine/types";
import { report } from "../lib/trouble";

/** A film on its way here. It sets off while the screen still belongs to another one. */
export class Stream {
  private hls: Hls | null = null;
  private closed = false;
  private readonly opened: Promise<void>;

  constructor(film: Film) {
    this.opened = this.open(film);
  }

  /** Browsers that can only play a stream by themselves keep its pixels to themselves too. */
  private async open({ start, stream }: Film) {
    const { default: Hls } = await import("hls.js/light");
    if (this.closed || !Hls.isSupported()) return;
    this.hls = new Hls({ maxBufferLength: 12, startFragPrefetch: true, startPosition: start });
    this.hls.on(Hls.Events.ERROR, (_event, { error, fatal }) => {
      if (!fatal) return;
      this.close();
      report(error, "film");
    });
    this.hls.loadSource(stream);
  }

  async play(video: HTMLVideoElement) {
    await this.opened;
    if (!this.hls) return;
    this.hls.attachMedia(video);
    await video.play().catch(() => undefined);
  }

  close() {
    this.closed = true;
    this.hls?.destroy();
    this.hls = null;
  }
}
