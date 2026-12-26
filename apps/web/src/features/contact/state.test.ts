import { describe, expect, it } from "vitest";
import { applyContactPlayback, shouldRevealMedia } from "./state";

describe("contact media reveal", () => {
  it("only expands the inline video on hover/focus without reduced motion", () => {
    expect(shouldRevealMedia(true, false)).toBe(true);
    expect(shouldRevealMedia(true, true)).toBe(false);
    expect(shouldRevealMedia(false, false)).toBe(false);
  });

  it("rewinds when the media collapses", () => {
    const video = {
      paused: false,
      currentTime: 4,
      pause() {
        this.paused = true;
      },
      play: () => Promise.resolve(),
    } as HTMLVideoElement;

    applyContactPlayback(video, false);
    expect(video.paused).toBe(true);
    expect(video.currentTime).toBe(0);
  });
});
