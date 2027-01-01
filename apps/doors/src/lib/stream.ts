export const STREAM = "https://customer-pdxnd9di8ybc2kur.cloudflarestream.com";

const STILL_NAME = /^([0-9a-f]{32})-(\d{1,3})(-card)?$/;
/** For the cinema screen and for link previews. */
const SCREEN = "width=960&fit=crop";
const CARD = "width=1200&height=630&fit=crop";

/** Path of a still on this site, or null if the film is not on Cloudflare Stream. */
export function stillPath(poster: string, seconds: number) {
  const { origin, pathname } = new URL(poster);
  const id = pathname.split("/")[1] ?? "";
  const name = `${id}-${seconds}`;
  return origin === STREAM && STILL_NAME.test(name) ? `/stills/${name}.jpg` : null;
}

export const cardPath = (still: string) => still.replace(".jpg", "-card.jpg");

/** Stream URL of a still, or null for names this site never uses. */
export function stillSource(name: string) {
  const [, id, seconds, card] = STILL_NAME.exec(name) ?? [];
  if (!id) return null;
  return `${STREAM}/${id}/thumbnails/thumbnail.jpg?time=${seconds}s&${card ? CARD : SCREEN}`;
}
