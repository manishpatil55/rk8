/**
 * The controllers. One entry per real pad, so a Mega Drive game gets A B C and
 * an N64 game gets its yellow C buttons, whatever the player is holding.
 *
 * `id` is the emulator's own input number. The numbers and names come from the
 * tables built into each core, not from guesswork.
 */

export type PadBody =
  | "brick" // flat rectangle: NES, PC Engine
  | "bone" // rounded ends: SNES
  | "grips" // two handles: Mega Drive, PlayStation
  | "trident" // three handles: N64
  | "wide" // handheld, screen between the controls
  | "tall" // handheld, screen above the controls
  | "panel" // arcade control panel
  | "joystick"; // one stick, one button

/** where a button sits. "more" = switches and keypads that live in the menu */
export type PadPlace = "face" | "l" | "r" | "l2" | "r2" | "menu" | "more";

export interface PadButton {
  id: number;
  name: string;
  place: PadPlace;
  /** default key, as KeyboardEvent.code */
  key?: string;
  /** default button on a standard controller */
  pad?: number;
  /** face buttons: position around the cluster's centre, in button widths */
  at?: [number, number];
  /** face buttons: size compared with a normal one */
  size?: number;
  color?: string;
}

export interface PadDef {
  id: string;
  name: string;
  body: PadBody;
  /** what the left hand gets */
  left: "dpad" | "stick" | "both";
  /** a second set of directions: analog stick, C buttons or second d-pad */
  right?: { name: string; keys: [string, string, string, string]; ids: [number, number, number, number]; look: "stick" | "cross" | "round"; color?: string };
  buttons: PadButton[];
  /** a controller's left stick also works as the d-pad */
  stickIsDpad?: boolean;
}

export const UP = 4;
export const DOWN = 5;
export const LEFT = 6;
export const RIGHT = 7;
export const DPAD = [UP, DOWN, LEFT, RIGHT] as const;
/** left stick, in the same order: up, down, left, right */
export const STICK = [19, 18, 17, 16] as const;
/** right stick, in the same order */
export const STICK2 = [23, 22, 21, 20] as const;
/** inputs that take a strength instead of on/off */
export const isAnalog = (id: number) => id >= 16 && id <= 23;

export const DIRECTION_NAMES = ["Up", "Down", "Left", "Right"] as const;
const ARROWS: [string, string, string, string] = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];

/* standard controller buttons, by position */
const SOUTH = 0, EAST = 1, WEST = 2, NORTH = 3, L1 = 4, R1 = 5, L2 = 6, R2 = 7, BACK = 8, START = 9, L3 = 10, R3 = 11;

const face = (
  id: number, name: string, key: string, pad: number, at: [number, number], color?: string, size?: number,
): PadButton => ({ id, name, place: "face", key, pad, at, color, size });
const select = (name = "Select", id = 2): PadButton => ({ id, name, place: "menu", key: "ShiftRight", pad: BACK });
const start = (name = "Start", id = 3): PadButton => ({ id, name, place: "menu", key: "Enter", pad: START });
const more = (id: number, name: string, key?: string, pad?: number): PadButton => ({ id, name, place: "more", key, pad });
const L = (name = "L", id = 10): PadButton => ({ id, name, place: "l", key: "KeyQ", pad: L1 });
const R = (name = "R", id = 11): PadButton => ({ id, name, place: "r", key: "KeyW", pad: R1 });

const TWO: [[number, number], [number, number]] = [[-0.56, 0.24], [0.56, -0.24]];
const RED = "#d63a3f";

const PAD_LIST: PadDef[] = [
  {
    id: "nes", name: "NES", body: "brick", left: "dpad", stickIsDpad: true,
    buttons: [
      face(0, "B", "KeyZ", SOUTH, [-0.58, 0], RED), face(8, "A", "KeyX", EAST, [0.58, 0], RED),
      select(), start(),
      more(10, "Turn the disk over", "KeyD"), more(11, "Eject or insert the disk", "KeyE"), more(13, "Insert coin", "Digit5"),
    ],
  },
  {
    id: "gb", name: "Game Boy", body: "tall", left: "dpad", stickIsDpad: true,
    buttons: [
      face(0, "B", "KeyZ", SOUTH, TWO[0], "#9b2257"), face(8, "A", "KeyX", EAST, TWO[1], "#9b2257"),
      select(), start(),
    ],
  },
  {
    id: "gba", name: "Game Boy Advance", body: "wide", left: "dpad", stickIsDpad: true,
    buttons: [
      face(0, "B", "KeyZ", SOUTH, TWO[0], "#d9dbe8"), face(8, "A", "KeyX", EAST, TWO[1], "#d9dbe8"),
      L(), R(), select(), start(),
    ],
  },
  {
    id: "snes", name: "Super Nintendo", body: "bone", left: "dpad", stickIsDpad: true,
    buttons: [
      face(0, "B", "KeyZ", SOUTH, [0, 0.95], "#e8b92c"), face(8, "A", "KeyX", EAST, [0.95, 0], "#d83c42"),
      face(1, "Y", "KeyA", WEST, [-0.95, 0], "#2f9e5b"), face(9, "X", "KeyS", NORTH, [0, -0.95], "#3c63d8"),
      L(), R(), select(), start(),
    ],
  },
  {
    id: "nds", name: "Nintendo DS", body: "wide", left: "dpad", stickIsDpad: true,
    buttons: [
      face(0, "B", "KeyZ", SOUTH, [0, 0.95]), face(8, "A", "KeyX", EAST, [0.95, 0]),
      face(1, "Y", "KeyA", WEST, [-0.95, 0]), face(9, "X", "KeyS", NORTH, [0, -0.95]),
      L(), R(), select(), start(), more(14, "Microphone", "KeyM"),
    ],
  },
  {
    id: "vb", name: "Virtual Boy", body: "grips", left: "dpad",
    right: { name: "Right d-pad", keys: ["KeyI", "KeyK", "KeyJ", "KeyL"], ids: [19, 18, 17, 16], look: "cross" },
    buttons: [
      face(0, "B", "KeyZ", SOUTH, TWO[0], RED), face(8, "A", "KeyX", EAST, TWO[1], RED),
      L(), R(), select(), start(),
    ],
  },
  {
    id: "n64", name: "Nintendo 64", body: "trident", left: "both",
    right: { name: "C", keys: ["KeyI", "KeyK", "KeyJ", "KeyL"], ids: [23, 22, 21, 20], look: "round", color: "#f2c230" },
    buttons: [
      face(1, "B", "KeyZ", WEST, [-0.5, -0.45], "#2f9e5b"), face(0, "A", "KeyX", SOUTH, [0.35, 0.45], "#2f6fd6", 1.1),
      { id: 12, name: "Z", place: "l2", key: "KeyC", pad: L2 }, L(), R(), start(),
    ],
  },
  {
    id: "sms", name: "Master System", body: "brick", left: "dpad", stickIsDpad: true,
    buttons: [
      face(0, "1", "KeyZ", SOUTH, [-0.58, 0]), face(8, "2", "KeyX", EAST, [0.58, 0]),
      start("Pause"),
    ],
  },
  {
    id: "gamegear", name: "Game Gear", body: "wide", left: "dpad", stickIsDpad: true,
    buttons: [face(0, "1", "KeyZ", SOUTH, TWO[0]), face(8, "2", "KeyX", EAST, TWO[1]), start()],
  },
  {
    id: "genesis", name: "Mega Drive", body: "grips", left: "dpad", stickIsDpad: true,
    buttons: [
      face(1, "A", "KeyZ", WEST, [-1.0, 0.72], undefined, 1), face(0, "B", "KeyX", SOUTH, [0, 0.42]), face(8, "C", "KeyC", EAST, [1.0, 0.12]),
      face(10, "X", "KeyA", L1, [-1.12, -0.3], undefined, 0.74), face(9, "Y", "KeyS", NORTH, [-0.16, -0.6], undefined, 0.74),
      face(11, "Z", "KeyD", R1, [0.8, -0.9], undefined, 0.74),
      select("Mode"), start(),
    ],
  },
  {
    id: "saturn", name: "Saturn", body: "grips", left: "dpad", stickIsDpad: true,
    buttons: [
      face(1, "A", "KeyZ", WEST, [-1.0, 0.72]), face(0, "B", "KeyX", SOUTH, [0, 0.42]), face(8, "C", "KeyC", EAST, [1.0, 0.12]),
      face(9, "X", "KeyA", NORTH, [-1.12, -0.3], undefined, 0.74), face(10, "Y", "KeyS", L1, [-0.16, -0.6], undefined, 0.74),
      face(11, "Z", "KeyD", R1, [0.8, -0.9], undefined, 0.74),
      { id: 12, name: "L", place: "l", key: "KeyQ", pad: L2 }, { id: 13, name: "R", place: "r", key: "KeyW", pad: R2 }, start(),
    ],
  },
  {
    id: "pce", name: "PC Engine", body: "brick", left: "dpad", stickIsDpad: true,
    buttons: [
      face(0, "II", "KeyZ", SOUTH, [-0.58, 0.3]), face(8, "I", "KeyX", EAST, [0.58, 0.3]),
      select(), start("Run"),
      more(1, "III", "KeyA", WEST), more(9, "IV", "KeyS", NORTH), more(10, "V", "KeyQ", L1), more(11, "VI", "KeyW", R1),
      more(12, "Switch between 2 and 6 buttons", "KeyM", L2),
    ],
  },
  {
    id: "pcfx", name: "PC-FX", body: "grips", left: "dpad", stickIsDpad: true,
    buttons: [
      face(9, "III", "KeyZ", WEST, [-1.0, 0.72]), face(0, "II", "KeyX", SOUTH, [0, 0.42]), face(8, "I", "KeyC", EAST, [1.0, 0.12]),
      face(1, "IV", "KeyA", NORTH, [-1.12, -0.3], undefined, 0.8), face(10, "V", "KeyS", L1, [-0.16, -0.6], undefined, 0.8),
      face(11, "VI", "KeyD", R1, [0.8, -0.9], undefined, 0.8),
      select(), start("Run"), more(12, "Mode 1", "KeyQ", L2), more(13, "Mode 2", "KeyW", R2),
    ],
  },
  {
    id: "atari2600", name: "Atari joystick", body: "joystick", left: "stick", stickIsDpad: true,
    buttons: [
      face(0, "Fire", "KeyZ", SOUTH, [0, 0], RED, 1.25), select(), start("Reset"),
      more(10, "Left player: hard", "KeyQ"), more(12, "Left player: easy", "KeyA"),
      more(11, "Right player: hard", "KeyW"), more(13, "Right player: easy", "KeyS"),
      more(14, "Colour picture", "KeyC"), more(15, "Black and white picture", "KeyB"),
    ],
  },
  {
    id: "atari5200", name: "Atari 5200", body: "joystick", left: "stick", stickIsDpad: true,
    buttons: [
      face(8, "Fire", "KeyZ", SOUTH, TWO[0], RED), face(0, "Fire 2", "KeyX", EAST, TWO[1], RED),
      select("Pause"), start(),
      more(1, "Keypad *", "KeyA", WEST), more(9, "Keypad #", "KeyS", NORTH), more(11, "Keypad 0", "Digit0", R1),
      more(13, "Keypad 1", undefined, R2), more(12, "Keypad 3", undefined, L2), more(15, "Keypad 5", undefined, R3),
      more(14, "Keypad 7", undefined, L3), more(10, "Show the keypad", "KeyK", L1),
    ],
  },
  {
    id: "atari7800", name: "Atari 7800", body: "joystick", left: "stick", stickIsDpad: true,
    buttons: [
      face(0, "1", "KeyZ", SOUTH, TWO[0], RED), face(8, "2", "KeyX", EAST, TWO[1], RED),
      select(), start("Pause"), more(9, "Reset", "KeyR", NORTH),
      more(10, "Left player difficulty", "KeyQ", L1), more(11, "Right player difficulty", "KeyW", R1),
    ],
  },
  {
    id: "lynx", name: "Lynx", body: "wide", left: "dpad", stickIsDpad: true,
    buttons: [
      face(0, "B", "KeyZ", SOUTH, TWO[0]), face(8, "A", "KeyX", EAST, TWO[1]),
      { id: 10, name: "Option 1", place: "menu", key: "KeyQ", pad: L1 }, { id: 11, name: "Option 2", place: "menu", key: "KeyW", pad: R1 },
      start("Pause"), more(2, "Turn the screen", "KeyT", BACK),
    ],
  },
  {
    id: "jaguar", name: "Jaguar", body: "grips", left: "dpad", stickIsDpad: true,
    buttons: [
      face(1, "C", "KeyZ", WEST, [-1, 0.5], RED), face(0, "B", "KeyX", SOUTH, [0, 0], RED), face(8, "A", "KeyC", EAST, [1, -0.5], RED),
      select("Pause"), start("Option"),
      more(9, "Keypad 0", "Digit0", NORTH), more(10, "Keypad 1", "KeyQ", L1), more(11, "Keypad 2", "KeyW", R1),
      more(12, "Keypad 3", "KeyE", L2), more(13, "Keypad 4", "KeyR", R2), more(14, "Keypad 5", "KeyT", L3), more(15, "Keypad 6", "KeyY", R3),
    ],
  },
  {
    id: "psx", name: "PlayStation", body: "grips", left: "dpad", stickIsDpad: true,
    right: { name: "Right stick", keys: ["KeyI", "KeyK", "KeyJ", "KeyL"], ids: [23, 22, 21, 20], look: "stick" },
    buttons: [
      face(0, "✕", "KeyZ", SOUTH, [0, 0.95], "#7d9be8"), face(8, "○", "KeyX", EAST, [0.95, 0], "#e8616b"),
      face(1, "□", "KeyA", WEST, [-0.95, 0], "#d98ac0"), face(9, "△", "KeyS", NORTH, [0, -0.95], "#4bbf9b"),
      L("L1"), R("R1"),
      { id: 12, name: "L2", place: "l2", key: "KeyE", pad: L2 }, { id: 13, name: "R2", place: "r2", key: "KeyR", pad: R2 },
      select(), start(), more(14, "L3", "KeyF", L3), more(15, "R3", "KeyG", R3),
    ],
  },
  {
    id: "psp", name: "PSP", body: "wide", left: "both",
    buttons: [
      face(0, "✕", "KeyZ", SOUTH, [0, 0.95], "#7d9be8"), face(8, "○", "KeyX", EAST, [0.95, 0], "#e8616b"),
      face(1, "□", "KeyA", WEST, [-0.95, 0], "#d98ac0"), face(9, "△", "KeyS", NORTH, [0, -0.95], "#4bbf9b"),
      L(), R(), select(), start(),
    ],
  },
  {
    id: "arcade", name: "Arcade", body: "panel", left: "stick", stickIsDpad: true,
    buttons: [
      face(1, "3", "KeyA", WEST, [-1.05, -0.45], "#f2c230"), face(9, "4", "KeyS", NORTH, [0, -0.7], "#f2c230"), face(10, "5", "KeyD", L1, [1.05, -0.7], "#f2c230"),
      face(0, "1", "KeyZ", SOUTH, [-1.05, 0.65], RED), face(8, "2", "KeyX", EAST, [0, 0.4], RED), face(11, "6", "KeyC", R1, [1.05, 0.4], RED),
      { id: 2, name: "Coin", place: "menu", key: "Digit5", pad: BACK }, start(),
    ],
  },
  {
    id: "neogeo", name: "Neo Geo", body: "panel", left: "stick", stickIsDpad: true,
    buttons: [
      face(0, "A", "KeyZ", SOUTH, [-1.5, 0.45], RED), face(8, "B", "KeyX", EAST, [-0.5, 0.05], "#f2c230"),
      face(1, "C", "KeyA", WEST, [0.5, -0.1], "#2f9e5b"), face(9, "D", "KeyS", NORTH, [1.5, -0.1], "#3c63d8"),
      { id: 2, name: "Coin", place: "menu", key: "Digit5", pad: BACK }, start(),
    ],
  },
  {
    id: "ngp", name: "Neo Geo Pocket", body: "wide", left: "stick", stickIsDpad: true,
    buttons: [face(0, "A", "KeyZ", SOUTH, TWO[0]), face(8, "B", "KeyX", EAST, TWO[1]), start("Option")],
  },
  {
    id: "wonderswan", name: "WonderSwan", body: "wide", left: "dpad", stickIsDpad: true,
    buttons: [
      face(0, "B", "KeyZ", SOUTH, TWO[0]), face(8, "A", "KeyX", EAST, TWO[1]), start(),
      more(2, "Turn the screen", "KeyT", BACK),
      more(13, "Y up", "KeyI", R2), more(12, "Y down", "KeyK", L2), more(10, "Y left", "KeyJ", L1), more(11, "Y right", "KeyL", R1),
    ],
  },
  {
    id: "colecovision", name: "ColecoVision", body: "joystick", left: "stick", stickIsDpad: true,
    buttons: [
      face(0, "Fire L", "KeyZ", SOUTH, TWO[0], "#e8b92c"), face(8, "Fire R", "KeyX", EAST, TWO[1], RED),
      { id: 3, name: "*", place: "menu", key: "Enter", pad: START }, { id: 2, name: "#", place: "menu", key: "ShiftRight", pad: BACK },
      more(1, "Keypad 1", "KeyQ", WEST), more(9, "Keypad 2", "KeyW", NORTH), more(10, "Keypad 3", "KeyE", L1), more(11, "Keypad 4", "KeyR", R1),
      more(12, "Keypad 5", "KeyT", L2), more(13, "Keypad 6", "KeyY", R2), more(14, "Keypad 7", "KeyU", L3), more(15, "Keypad 8", "KeyI", R3),
    ],
  },
  {
    id: "3do", name: "3DO", body: "grips", left: "dpad", stickIsDpad: true,
    buttons: [
      face(1, "A", "KeyZ", WEST, [-1, 0.45]), face(0, "B", "KeyX", SOUTH, [0, 0.1]), face(8, "C", "KeyC", EAST, [1, -0.25]),
      L(), R(), select("X"), start("P"),
    ],
  },
  {
    id: "computer", name: "Joystick", body: "joystick", left: "stick", stickIsDpad: true,
    buttons: [
      face(0, "Fire", "KeyZ", SOUTH, TWO[0], RED), face(8, "Fire 2", "KeyX", EAST, TWO[1], RED),
      more(1, "Third button", "KeyA", WEST), more(9, "Fourth button", "KeyS", NORTH), select(), start(),
      more(10, "L", "KeyQ", L1), more(11, "R", "KeyW", R1),
    ],
  },
  {
    id: "doom", name: "Doom", body: "grips", left: "dpad", stickIsDpad: true,
    buttons: [
      face(9, "Fire", "KeyX", NORTH, [0, -0.95], RED), face(8, "Use", "Space", EAST, [0.95, 0]),
      face(1, "Run", "ShiftLeft", WEST, [-0.95, 0]), face(0, "Strafe", "KeyZ", SOUTH, [0, 0.95]),
      { ...L("Step left"), key: "Comma" }, { ...R("Step right"), key: "Period" },
      { id: 12, name: "Last weapon", place: "l2", key: "KeyQ", pad: L2 }, { id: 13, name: "Next weapon", place: "r2", key: "KeyW", pad: R2 },
      { ...select("Map"), key: "Tab" }, start("Menu"), more(15, "Turn around", "KeyR", R3),
    ],
  },
];

export const PADS: ReadonlyMap<string, PadDef> = new Map(PAD_LIST.map((p) => [p.id, p]));

/** which pad a machine came with; anything not listed shares its own id */
const PAD_OF: Record<string, string> = {
  fds: "nes", gbc: "gb", sg1000: "sms", sega32x: "genesis", segacd: "genesis", pcecd: "pce",
  "arcade-fbneo": "arcade", "arcade-mame": "arcade", cps1: "arcade", cps2: "arcade",
  c64: "computer", c128: "computer", vic20: "computer", plus4: "computer", pet: "computer", amiga: "computer",
};

/** null for machines played with their own keyboard and mouse (DOS, Flash) */
export const padFor = (systemId: string): PadDef | null => PADS.get(PAD_OF[systemId] ?? systemId) ?? null;

export interface PadInput {
  id: number;
  name: string;
  key?: string;
  pad?: number;
  group: "move" | "right" | "buttons" | "more";
  /** autofire makes sense here */
  canTurbo: boolean;
}

/** every input on a pad, in the order a person would list them */
export function padInputs(pad: PadDef): PadInput[] {
  const out: PadInput[] = [];
  const PAD_DIRS = [12, 13, 14, 15];
  // with both, the stick is what games expect you to hold, so it gets the arrow keys
  if (pad.left === "both")
    STICK.forEach((id, i) =>
      out.push({ id, name: `Stick ${DIRECTION_NAMES[i]!.toLowerCase()}`, key: ARROWS[i], group: "move", canTurbo: false }),
    );
  const dpadKeys = pad.left === "both" ? ["KeyT", "KeyG", "KeyF", "KeyH"] : ARROWS;
  DPAD.forEach((id, i) =>
    out.push({
      id,
      name: pad.left === "both" ? `D-pad ${DIRECTION_NAMES[i]!.toLowerCase()}` : DIRECTION_NAMES[i]!,
      key: dpadKeys[i], pad: PAD_DIRS[i], group: "move", canTurbo: false,
    }),
  );
  for (const b of pad.buttons)
    out.push({
      id: b.id, name: b.name, key: b.key, pad: b.pad,
      group: b.place === "more" ? "more" : "buttons",
      canTurbo: b.place !== "more" && b.place !== "menu",
    });
  pad.right?.ids.forEach((id, i) =>
    out.push({
      id, name: `${pad.right!.name} ${DIRECTION_NAMES[i]!.toLowerCase()}`, key: pad.right!.keys[i], group: "right", canTurbo: false,
    }),
  );
  return out;
}
