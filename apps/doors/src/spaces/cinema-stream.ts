import type Hls from "hls.js/light";

import type { Film } from "../engine/types";
import { report } from "../lib/trouble";

/** Video stream of a film. Starts loading while another one is still on screen. */
export class Stream {
  private hls: Hls | null = null;
  private closed = false;
  private readonly opened: Promise<void>;

  constructor(film: Film) {
    this.opened = this.open(film);
  }

  /** Needs hls.js, because native HLS playback does not let WebGL read the pixels. */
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
