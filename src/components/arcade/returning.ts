import { FILES_ONLY } from "@/lib/site";

/**
 * Somebody with games of their own should not see the welcome first, and the
 * page should not jump when their shelf has been read. So the front page notes
 * how it looked, and a script in the page puts the same outline up before the
 * first paint.
 */
const KEY = "rk8:has-games";

export interface Outline {
  /** games on the shelf */
  n: number;
  /** the coloured wall of the game played last, if any was */
  wall?: string;
  /** heights in px at this window width: that wall, and the search and filters */
  width: number;
  hero?: number;
  tools: number;
}

export function noteOutline(o: Outline | null): void {
  try {
    if (o) localStorage.setItem(KEY, JSON.stringify(o));
    else localStorage.removeItem(KEY);
  } catch {
    /* private window */
  }
}
/** the real things are here; tells whether the outline was up until now */
export function clearOutline(): boolean {
  const { dataset } = document.documentElement;
  const was = "returning" in dataset;
  delete dataset.returning;
  return was;
}

const LOCAL = `if(/^(localhost|127\\.0\\.0\\.1|\\[::1\\])$/.test(location.hostname))d.dataset.local="";`;

/** the games folder panel exists only where rk8 runs on the player's own computer */
export const OUTLINE_SCRIPT = `try{var d=document.documentElement;${FILES_ONLY ? "" : LOCAL}var o=JSON.parse(localStorage.getItem("${KEY}")||"null");if(o&&o.n){d.dataset.returning=o.wall?"playing":"shelf";if(o.wall)d.style.setProperty("--wall",o.wall);if(o.width===innerWidth){if(o.hero)d.style.setProperty("--hero-h",o.hero+"px");d.style.setProperty("--tools-h",o.tools+"px")}var s=document.createElement("style");s.textContent=".rk8-ghosts>:nth-child(n+"+(o.n+2)+"){display:none}";document.head.append(s)}}catch(e){}`;
