import { padBrand, type PadBrand } from "./bindings";

/**
 * Getting around rk8 with a controller. Moves the browser's own focus to the
 * nearest control in the direction pushed, so everything a keyboard can reach a
 * pad can reach too, and nothing needs to be registered.
 */

type Dir = "up" | "down" | "left" | "right";

const FOCUSABLE = 'a[href],button:not(:disabled),input:not([type="file"]):not([type="hidden"]):not(:disabled),select:not(:disabled),summary,[tabindex="0"]';
const FIRST_REPEAT_MS = 380;
const REPEAT_MS = 110;

/** set by the player while a game is running: the pad belongs to the game */
export const setPlaying = (on: boolean): void => {
  if (on) document.documentElement.dataset.playing = "";
  else delete document.documentElement.dataset.playing;
};
const isPlaying = () => "playing" in document.documentElement.dataset;

/** an open dialog or menu keeps the focus to itself */
function scope(): Element {
  const layers = document.querySelectorAll("dialog[open],[data-nav-scope]");
  return layers[layers.length - 1] ?? document.body;
}

function reachable(root: Element): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => {
    if (el.tabIndex < 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== "hidden" && !el.closest("[inert],[aria-hidden=true]");
  });
}

interface Box { left: number; right: number; top: number; bottom: number }

/** Index of the best box in a direction, or -1. Straight ahead beats close by. */
export function nearest(from: Box, boxes: Box[], dir: Dir): number {
  const flip = dir === "left" || dir === "up";
  const sideways = dir === "left" || dir === "right";
  const near = (b: Box) => (sideways ? (flip ? -b.right : b.left) : flip ? -b.bottom : b.top);
  const far = (b: Box) => (sideways ? (flip ? -b.left : b.right) : flip ? -b.top : b.bottom);
  const lo = (b: Box) => (sideways ? b.top : b.left);
  const hi = (b: Box) => (sideways ? b.bottom : b.right);
  let best = -1, bestScore = Infinity;
  boxes.forEach((b, i) => {
    const ahead = near(b) - far(from);
    // allow a little overlap, but it must really lie further that way
    if (ahead < -8 || far(b) <= far(from)) return;
    const gap = Math.max(0, lo(b) - hi(from), lo(from) - hi(b));
    const drift = Math.abs((lo(b) + hi(b)) / 2 - (lo(from) + hi(from)) / 2);
    const score = Math.max(0, ahead) + gap * 3 + drift * 0.3;
    if (score < bestScore) (bestScore = score), (best = i);
  });
  return best;
}

export function moveFocus(dir: Dir): boolean {
  const root = scope();
  const here = document.activeElement as HTMLElement | null;
  const all = reachable(root);
  if (all.length === 0) return false;
  if (!here || here === document.body || !root.contains(here)) {
    const start = root.querySelector<HTMLElement>("[data-nav-first]") ?? all.find((el) => el.getBoundingClientRect().top >= 0) ?? all[0]!;
    focus(start);
    return true;
  }
  if ((dir === "left" || dir === "right") && nudge(here, dir === "right" ? 1 : -1)) return true;
  const others = all.filter((el) => el !== here);
  const hit = nearest(here.getBoundingClientRect(), others.map((el) => el.getBoundingClientRect()), dir);
  if (hit < 0) return false;
  focus(others[hit]!);
  return true;
}

function focus(el: HTMLElement): void {
  // the ring shows only for focus the browser thinks came from a keyboard
  el.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
}

/** sliders and lists change with left and right */
function nudge(el: HTMLElement, by: 1 | -1): boolean {
  if (el instanceof HTMLInputElement && el.type === "range") {
    const step = Number(el.step) || 1;
    setNative(el, String(Math.min(Number(el.max), Math.max(Number(el.min), Number(el.value) + step * by))));
    return true;
  }
  if (el instanceof HTMLSelectElement) {
    const next = el.selectedIndex + by;
    if (next < 0 || next >= el.options.length) return true;
    setNative(el, el.options[next]!.value);
    return true;
  }
  return false;
}

/** React only notices a value that arrives the way a person would set it */
function setNative(el: HTMLInputElement | HTMLSelectElement, value: string): void {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

function activate(): void {
  const el = document.activeElement as HTMLElement | null;
  if (!el || el === document.body) return void moveFocus("down");
  if (el instanceof HTMLSelectElement) nudge(el, 1);
  else el.click();
}

function goBack(): void {
  const root = scope();
  const out = root.querySelector<HTMLElement>("[data-nav-back]");
  if (out) out.click();
  else if (root !== document.body) root.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  else history.back();
}

function switchTab(by: 1 | -1): void {
  const tabs = [...document.querySelectorAll<HTMLElement>("[data-nav-tab]")].filter((t) => t.offsetParent);
  if (tabs.length === 0) return;
  const now = tabs.findIndex((t) => t.getAttribute("aria-current") === "page");
  tabs[(now + by + tabs.length) % tabs.length]!.click();
}

/** Starts watching controllers. `onPad` hears which kind is in use, or null. */
export function startPadNavigation(onPad: (brand: PadBrand | null) => void): () => void {
  let frame = 0;
  let last: PadBrand | null = null;
  const since = new Map<string, number>();
  const fired = new Set<string>();

  /** true on the first press, then again while a direction is held */
  const hit = (key: string, on: boolean, now: number, repeats: boolean): boolean => {
    if (!on) {
      since.delete(key);
      fired.delete(key);
      return false;
    }
    const start = since.get(key);
    if (start === undefined) {
      since.set(key, now);
      return true;
    }
    if (!repeats || now - start < (fired.has(key) ? REPEAT_MS : FIRST_REPEAT_MS)) return false;
    fired.add(key);
    since.set(key, now);
    return true;
  };

  let wasPlaying = false;
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const pad = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected);
    const brand = pad ? padBrand(pad.id) : null;
    if (brand !== last) onPad((last = brand));
    if (!pad || isPlaying() || !document.hasFocus()) {
      wasPlaying = isPlaying();
      return;
    }
    const [x = 0, y = 0] = pad.axes;
    const on = (i: number) => !!pad.buttons[i]?.pressed;
    const dirs: [Dir, boolean][] = [
      ["up", on(12) || y < -0.6], ["down", on(13) || y > 0.6], ["left", on(14) || x < -0.6], ["right", on(15) || x > 0.6],
    ];
    // Nintendo pads confirm with the right-hand button, everybody else with the bottom one
    const [yes, no] = brand === "nintendo" ? [1, 0] : [0, 1];
    const presses: [string, boolean, () => void][] = [
      ["yes", on(yes), activate], ["no", on(no), goBack], ["prev", on(4), () => switchTab(-1)], ["next", on(5), () => switchTab(1)],
    ];
    // the press that opened the menu must not also choose something in it
    if (wasPlaying) {
      for (const [k, held] of [...dirs, ...presses]) if (held) since.set(k, now + 1e9);
      wasPlaying = false;
      return;
    }
    for (const [dir, held] of dirs) if (hit(dir, held, now, true)) moveFocus(dir);
    for (const [key, held, run] of presses) if (hit(key, held, now, false)) run();
  };

  const start = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };
  const stop = () => {
    if ([...(navigator.getGamepads?.() ?? [])].some((g) => g?.connected)) return;
    cancelAnimationFrame(frame);
    frame = 0;
    onPad((last = null));
  };
  window.addEventListener("gamepadconnected", start);
  window.addEventListener("gamepaddisconnected", stop);
  if ([...(navigator.getGamepads?.() ?? [])].some((g) => g?.connected)) start();
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("gamepadconnected", start);
    window.removeEventListener("gamepaddisconnected", stop);
  };
}
