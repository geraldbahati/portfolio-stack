import type { FindId } from "./finds";

const FOUND = "doors:found";
const SOUND = "doors:sound";

/** Storage can be blocked outright, and the site should not care. */
function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

export const recallFound = () => (read(FOUND)?.split(",").filter(Boolean) ?? []) as FindId[];
export const rememberFound = (finds: Iterable<FindId>) => write(FOUND, [...finds].join());
export const recallMuted = () => read(SOUND) === "off";
export const rememberMuted = (muted: boolean) => write(SOUND, muted ? "off" : "on");
