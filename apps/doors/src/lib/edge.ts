// Seconds until a cached answer is refreshed, and until it expires.
const FRESH = 60;
const MAX_AGE = 30 * 24 * 60 * 60;

const ASKED = "X-Asked";

interface Backstage {
  /** Runs a task after the response has been sent. */
  later: (task: Promise<unknown>) => void;
  /** Called when a refresh fails. The visitor still gets the cached answer. */
  failed: (error: unknown) => void;
}

/**
 * Stale-while-revalidate with the Workers cache: returns the cached answer at once and refreshes it
 * in the background, so a broken source goes unnoticed. Without that cache every call waits.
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
        headers: { "Cache-Control": `max-age=${MAX_AGE}`, [ASKED]: String(Date.now()) },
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
