/** Seconds until an answer is asked for again, and for which it is still good enough. */
const FRESH = 60;
const GOOD = 30 * 24 * 60 * 60;

const ASKED = "X-Asked";

/** Something that may go on after the visitor has got their answer. */
export type Later = (task: Promise<unknown>) => void;

/**
 * Keeps an answer in the data centre. Whoever asks next gets it at once, and a newer one is fetched
 * behind their back. It outlives a source that is out of order. Only Workers have a cache for it, so
 * anywhere else everybody waits.
 */
export async function remember<T>(key: URL, ask: () => Promise<T>, later: Later): Promise<T> {
  if (!("caches" in globalThis)) return ask();
  const cache = await caches.open("answers");
  const keep = (answer: T) =>
    cache.put(
      key,
      Response.json(answer, {
        headers: { "Cache-Control": `max-age=${GOOD}`, [ASKED]: String(Date.now()) },
      }),
    );
  const copy = await cache.match(key);
  if (!copy) {
    const answer = await ask();
    later(keep(answer));
    return answer;
  }
  if (Date.now() - Number(copy.headers.get(ASKED)) > FRESH * 1000) {
    later(ask().then(keep, () => undefined));
  }
  return copy.json();
}
