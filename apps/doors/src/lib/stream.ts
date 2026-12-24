/** The account on Cloudflare Stream that holds every project film. */
export const STREAM = "https://customer-pdxnd9di8ybc2kur.cloudflarestream.com";

const STILL_NAME = /^([0-9a-f]{32})-(\d{1,3})(-card)?$/;
/** What fills the screen in the cinema, and the card of a page that somebody shares. */
const SCREEN = "width=960&fit=crop";
const CARD = "width=1200&height=630&fit=crop";

/** Where this site serves a frame of a film, or null when the film lives somewhere else. */
export function stillPath(poster: string, seconds: number) {
  const { origin, pathname } = new URL(poster);
  const id = pathname.split("/")[1] ?? "";
  const name = `${id}-${seconds}`;
  return origin === STREAM && STILL_NAME.test(name) ? `/stills/${name}.jpg` : null;
}

/** The same frame in the shape of a card. */
export const cardPath = (still: string) => still.replace(".jpg", "-card.jpg");

/** The frame on Stream behind a still's name, or null for a name this site never hands out. */
export function stillSource(name: string) {
  const [, id, seconds, card] = STILL_NAME.exec(name) ?? [];
  if (!id) return null;
  return `${STREAM}/${id}/thumbnails/thumbnail.jpg?time=${seconds}s&${card ? CARD : SCREEN}`;
}
