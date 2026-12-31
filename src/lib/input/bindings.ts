import { padInputs, type PadDef } from "@/config/pads";

/**
 * What the player pressed → what the machine feels. Only changes are stored, so
 * better defaults reach everybody who never touched that button.
 */

export const PLAYERS = 4;

/** things the player asks of rk8 itself while a game runs */
export type Command = "menu" | "save" | "load" | "next-slot" | "fast" | "rewind";

export interface PlayerBindings {
  /** input id → KeyboardEvent.code, null = no key */
  keys: Record<number, string | null>;
  /** input id → button number on the controller, null = none */
  pad: Record<number, number | null>;
}

export interface PadBindings {
  players: PlayerBindings[];
  /** inputs that repeat quickly while held */
  turbo: number[];
}

export interface TouchPrefs {
  /** 0.7 … 1.4 */
  scale: number;
  /** 0.15 … 1, only used where the pad covers the picture */
  opacity: number;
  buzz: boolean;
  /** pad id + orientation → group → moved by, as a share of the screen */
  moved: Record<string, Record<string, [number, number]>>;
}

export interface ControlSettings {
  pads: Record<string, PadBindings>;
  commands: Partial<Record<Command, string | null>>;
  touch: TouchPrefs;
}

export const DEFAULT_COMMANDS: Record<Command, string> = {
  menu: "Escape", save: "Digit1", load: "Digit2", "next-slot": "Digit3", fast: "Space", rewind: "Backspace",
};
export const COMMAND_NAMES: Record<Command, string> = {
  menu: "Open the menu", save: "Save here", load: "Go back to the save", "next-slot": "Next save slot",
  fast: "Fast forward, hold", rewind: "Rewind, hold",
};

const DEFAULT_TOUCH: TouchPrefs = { scale: 1, opacity: 0.6, buzz: true, moved: {} };
const EMPTY: ControlSettings = { pads: {}, commands: {}, touch: DEFAULT_TOUCH };

const KEY = "rk8:controls";
const CHANGED = "rk8:controls";
let cache: ControlSettings | null = null;

export function readSettings(): ControlSettings {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    cache = {
      pads: raw.pads ?? {},
      commands: raw.commands ?? {},
      touch: { ...DEFAULT_TOUCH, ...raw.touch },
    };
  } catch {
    cache = EMPTY;
  }
  return cache;
}

/** for useSyncExternalStore on the server */
export const serverSettings = () => EMPTY;

export function writeSettings(next: ControlSettings): void {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private window: the choice lasts for this visit */
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function onSettings(fn: () => void): () => void {
  const other = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = null;
    fn();
  };
  window.addEventListener(CHANGED, fn);
  window.addEventListener("storage", other);
  return () => {
    window.removeEventListener(CHANGED, fn);
    window.removeEventListener("storage", other);
  };
}

/** a player's own choices laid over the pad's defaults */
export function resolve(pad: PadDef, saved: PadBindings | undefined, player: number): PlayerBindings {
  const own = saved?.players[player];
  const out: PlayerBindings = { keys: {}, pad: {} };
  for (const input of padInputs(pad)) {
    // one keyboard belongs to player one until somebody shares it
    out.keys[input.id] = own?.keys[input.id] !== undefined ? own.keys[input.id]! : player === 0 ? (input.key ?? null) : null;
    out.pad[input.id] = own?.pad[input.id] !== undefined ? own.pad[input.id]! : (input.pad ?? null);
  }
  return out;
}

function edit(s: ControlSettings, padId: string, fn: (b: PadBindings) => PadBindings): ControlSettings {
  const now = s.pads[padId] ?? { players: [], turbo: [] };
  return { ...s, pads: { ...s.pads, [padId]: fn(now) } };
}

function editPlayer(b: PadBindings, player: number, fn: (p: PlayerBindings) => PlayerBindings): PadBindings {
  const players = Array.from({ length: Math.max(b.players.length, player + 1) }, (_, i) => b.players[i] ?? { keys: {}, pad: {} });
  players[player] = fn(players[player]!);
  return { ...b, players };
}

/** Binds a key, and takes it off whatever had it before: one key, one job. */
export function bindKey(s: ControlSettings, pad: PadDef, player: number, id: number, code: string | null): ControlSettings {
  return edit(s, pad.id, (b) => {
    let next = b;
    if (code !== null)
      for (let p = 0; p < PLAYERS; p++) {
        const now = resolve(pad, next, p);
        for (const [other, key] of Object.entries(now.keys))
          if (key === code && !(p === player && Number(other) === id))
            next = editPlayer(next, p, (x) => ({ ...x, keys: { ...x.keys, [other]: null } }));
      }
    return editPlayer(next, player, (x) => ({ ...x, keys: { ...x.keys, [id]: code } }));
  });
}

export function bindButton(s: ControlSettings, pad: PadDef, player: number, id: number, button: number | null): ControlSettings {
  return edit(s, pad.id, (b) => {
    let next = b;
    if (button !== null)
      for (const [other, had] of Object.entries(resolve(pad, next, player).pad))
        if (had === button && Number(other) !== id)
          next = editPlayer(next, player, (x) => ({ ...x, pad: { ...x.pad, [other]: null } }));
    return editPlayer(next, player, (x) => ({ ...x, pad: { ...x.pad, [id]: button } }));
  });
}

export function toggleTurbo(s: ControlSettings, padId: string, id: number): ControlSettings {
  return edit(s, padId, (b) => ({
    ...b,
    turbo: b.turbo.includes(id) ? b.turbo.filter((x) => x !== id) : [...b.turbo, id],
  }));
}

export function resetPad(s: ControlSettings, padId: string): ControlSettings {
  const pads = { ...s.pads };
  delete pads[padId];
  return { ...s, pads };
}

/** Two people, one keyboard: the left side for one, the arrows for the other. */
export function shareKeyboard(s: ControlSettings, pad: PadDef): ControlSettings {
  const LEFT_SIDE = { move: ["KeyW", "KeyS", "KeyA", "KeyD"], rest: ["KeyF", "KeyG", "KeyR", "KeyT", "KeyV", "KeyB", "KeyC", "KeyX"], menu: ["KeyQ", "KeyE"] };
  const RIGHT_SIDE = {
    move: ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"],
    rest: ["KeyK", "KeyL", "KeyI", "KeyO", "KeyM", "Comma", "KeyN", "KeyJ"], menu: ["ShiftRight", "Enter"],
  };
  const layout = (side: typeof LEFT_SIDE): Record<number, string | null> => {
    const keys: Record<number, string | null> = {};
    const move = [...side.move], rest = [...side.rest], menu = [...side.menu];
    const menuIds = new Set(pad.buttons.filter((b) => b.place === "menu").map((b) => b.id));
    for (const input of padInputs(pad)) {
      const from = input.group === "move" ? move : menuIds.has(input.id) ? menu : input.group === "buttons" ? rest : [];
      keys[input.id] = from.shift() ?? null;
    }
    return keys;
  };
  return edit(s, pad.id, (b) => {
    const one = editPlayer(b, 0, (x) => ({ ...x, keys: layout(LEFT_SIDE) }));
    return editPlayer(one, 1, (x) => ({ ...x, keys: layout(RIGHT_SIDE) }));
  });
}

export const commandKeys = (s: ControlSettings): Record<Command, string | null> => ({ ...DEFAULT_COMMANDS, ...s.commands });

/* ── names people know ─────────────────────────────────────────────────── */

const KEY_NAMES: Record<string, string> = {
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Enter: "Enter", Space: "Space", Escape: "Esc",
  Backspace: "Backspace", Tab: "Tab", CapsLock: "Caps", ShiftLeft: "Left Shift", ShiftRight: "Right Shift",
  ControlLeft: "Ctrl", ControlRight: "Right Ctrl", AltLeft: "Alt", AltRight: "Right Alt", MetaLeft: "Cmd", MetaRight: "Right Cmd",
  Comma: ",", Period: ".", Slash: "/", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]", Backslash: "\\",
  Minus: "-", Equal: "=", Backquote: "`", Delete: "Delete", Insert: "Insert", Home: "Home", End: "End", PageUp: "Page up", PageDown: "Page down",
};

export function keyName(code: string | null | undefined): string {
  if (!code) return "";
  return KEY_NAMES[code] ?? code.replace(/^Key|^Digit/, "").replace(/^Numpad/, "Num ");
}

export type PadBrand = "xbox" | "playstation" | "nintendo" | "other";

/** browsers put the USB vendor in the name, so the labels can match the hands */
export function padBrand(id: string): PadBrand {
  const s = id.toLowerCase();
  if (/054c|playstation|dualshock|dualsense|wireless controller/.test(s) && !/xbox/.test(s)) return "playstation";
  if (/057e|nintendo|joy-con|pro controller/.test(s)) return "nintendo";
  if (/045e|xbox|xinput/.test(s)) return "xbox";
  return "other";
}

const COMMON = ["", "", "", "", "LB", "RB", "LT", "RT", "Back", "Start", "Left stick press", "Right stick press", "D-pad up", "D-pad down", "D-pad left", "D-pad right", "Home"];
const BRAND: Record<PadBrand, string[]> = {
  xbox: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu"],
  playstation: ["✕", "○", "□", "△", "L1", "R1", "L2", "R2", "Share", "Options"],
  nintendo: ["B", "A", "Y", "X", "L", "R", "ZL", "ZR", "−", "+"],
  other: ["Bottom", "Right", "Left", "Top", "L1", "R1", "L2", "R2", "Select", "Start"],
};
export function buttonName(button: number | null | undefined, brand: PadBrand): string {
  if (button === null || button === undefined) return "";
  return BRAND[brand][button] ?? (COMMON[button] || `Button ${button + 1}`);
}

/** "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e …)" → "Xbox Wireless Controller" */
export const padTitle = (id: string): string =>
  id.replace(/\s*\((standard gamepad|vendor)[^)]*\)/i, "").replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, "").trim() || "Controller";
