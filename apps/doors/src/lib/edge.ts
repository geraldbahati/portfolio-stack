/** Seconds until an answer is asked for again, and for which it is still good enough. */
const FRESH = 60;
const GOOD = 30 * 24 * 60 * 60;

const ASKED = "X-Asked";

interface Backstage {
  /** Goes on with something after the visitor has got their answer. */
  later: (task: Promise<unknown>) => void;
  /** Hears why there is no newer answer. The visitor has got the last one, and knows nothing. */
  failed: (error: unknown) => void;
}

/**
 * Keeps an answer in the data centre. Whoever asks next gets it at once, and a newer one is fetched
 * behind their back. It outlives a source that is out of order. Only Workers have a cache for it, so
 * anywhere else everybody waits.
 */
export async function remember<T>(
  key: URL,
  ask: () => Promise<T>,
  { failed, later }: Backstage,
): Promise<T> {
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
    later(ask().then(keep).catch(failed));
  }
  return copy.json();
}
