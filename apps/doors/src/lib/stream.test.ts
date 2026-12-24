import { describe, expect, it } from "vitest";

import { cardPath, STREAM, stillPath, stillSource } from "./stream";

const FILM = "0123456789abcdef0123456789abcdef";
const POSTER = `/${FILM}/thumbnails/thumbnail.jpg`;

describe("film stills", () => {
  it("leads from a poster to a frame of the same film", () => {
    expect(stillPath(`${STREAM}${POSTER}`, 12)).toBe(`/stills/${FILM}-12.jpg`);
    expect(stillSource(`${FILM}-12`)).toBe(`${STREAM}${POSTER}?time=12s&width=960&fit=crop`);
  });

  it("has every frame in the shape of a card as well", () => {
    expect(cardPath(`/stills/${FILM}-12.jpg`)).toBe(`/stills/${FILM}-12-card.jpg`);
    expect(stillSource(`${FILM}-12-card`)).toBe(
      `${STREAM}${POSTER}?time=12s&width=1200&height=630&fit=crop`,
    );
  });

  it("never fetches anything but a film's frames", () => {
    for (const name of ["", FILM, `${FILM}-1234`, `../${FILM}-2`, `${FILM}-2?a`]) {
      expect(stillSource(name)).toBeNull();
    }
    expect(stillPath(`https://example.com${POSTER}`, 2)).toBeNull();
  });
});
