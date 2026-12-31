/** Blue is rk8's own colour. "Night" is the same set with the lights off. */

const KEY = "rk8:theme";
const CHANGED = "rk8:theme";
const BAR = { blue: "#161f8c", night: "#0b0f36" };

/** runs in the page before anything is painted, so night never flashes blue */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${KEY}")==="night")document.documentElement.dataset.theme="night"}catch(e){}`;

export const isNight = () => document.documentElement.dataset.theme === "night";
export function onTheme(fn: () => void): () => void {
  window.addEventListener(CHANGED, fn);
  return () => window.removeEventListener(CHANGED, fn);
}

/** `from` is where the new colours spread out from */
export async function setNight(night: boolean, from: { x: number; y: number }): Promise<void> {
  const root = document.documentElement;
  const apply = () => {
    if (night) root.dataset.theme = "night";
    else delete root.dataset.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", night ? BAR.night : BAR.blue);
    window.dispatchEvent(new Event(CHANGED));
  };
  try {
    localStorage.setItem(KEY, night ? "night" : "blue");
  } catch {
    /* private window: it lasts for this visit */
  }
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return apply();

  root.dataset.wipe = "";
  const wipe = document.startViewTransition(apply);
  try {
    await wipe.ready;
    const { x, y } = from;
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
      { duration: 520, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" },
    );
    await wipe.finished;
  } catch {
    /* a second press skipped the first wipe; the colours are right either way */
  } finally {
    delete root.dataset.wipe;
  }
}
