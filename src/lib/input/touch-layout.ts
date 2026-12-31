import { DPAD, STICK, type PadBody, type PadDef } from "@/config/pads";
import type { TouchPrefs } from "./bindings";

/**
 * Where the on-screen controls go. Pure geometry: pad + room → circles, in
 * pixels from the top left of that room. Everything is drawn and hit-tested
 * from this one list.
 */

export type TouchGroup = "dpad" | "stick" | "face" | "right" | "left-shoulder" | "right-shoulder" | "menu";

export interface TouchItem {
  key: string;
  group: TouchGroup;
  kind: "directions" | "button";
  /** button: one input. directions: up, down, left, right */
  ids: readonly number[];
  analog?: boolean;
  look?: "stick" | "cross" | "round";
  label: string;
  color?: string;
  x: number;
  y: number;
  /** half width / half height; a circle when they match */
  rx: number;
  ry: number;
}

export interface TouchRoom {
  width: number;
  height: number;
  /** true: the pad has its own panel. false: it lies over the picture */
  panel: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const layoutKey = (padId: string, panel: boolean) => `${padId}/${panel ? "panel" : "over"}`;

export function touchLayout(pad: PadDef, room: TouchRoom, prefs: Pick<TouchPrefs, "scale" | "moved">): TouchItem[] {
  const { width: w, height: h, panel } = room;
  const face = pad.buttons.filter((b) => b.place === "face");
  const top = { l: pick(pad, "l"), r: pick(pad, "r"), l2: pick(pad, "l2"), r2: pick(pad, "r2") };
  const menu = pad.buttons.filter((b) => b.place === "menu");

  /* button size: as big as thumbs like, as small as the cluster needs */
  const xs = face.map((b) => b.at![0]), ys = face.map((b) => b.at![1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const spanX = maxX - minX + 1, spanY = maxY - minY + 1;
  const extra = Boolean(pad.right) || pad.left === "both";
  const shoulderRows = (top.l || top.r ? 1 : 0) + (top.l2 || top.r2 ? 1 : 0);
  const roomX = w * (panel ? 0.46 : 0.3);
  const roomY = h * (panel ? (extra ? 0.36 : 0.5) : 0.44);
  const unit = clamp(Math.min(roomX / spanX, roomY / spanY) * prefs.scale, 34, 84 * prefs.scale);
  const gap = unit * 0.24;
  const edge = Math.max(12, w * 0.03);
  const shoulderH = clamp(unit * 0.62, 30, 46);
  const shoulderW = clamp(unit * 1.5, 56, 116);

  const items: TouchItem[] = [];
  const shoulders = (rowFromTop: number) => edge * 0.6 + shoulderH / 2 + rowFromTop * (shoulderH + 8);
  const topRow = shoulderRows * (shoulderH + 8) + edge * 0.6;
  /* the thumbs rest here */
  const menuH = clamp(unit * 0.42, 24, 34);
  const bottom = panel && menu.length > 0 ? menuH + edge * 1.2 : edge * 0.5;
  const mid = panel ? topRow + (h - topRow - bottom) * (extra ? 0.29 : 0.5) : h - Math.max(spanY / 2, 1.35) * unit - edge * 1.2;

  /* left hand */
  const free = h - topRow - bottom;
  const reach = Math.min(
    clamp(unit * 1.38, 58, Math.min(w * 0.22, panel ? h * 0.32 : h * 0.27)),
    panel && extra ? (free - 12) / 3.4 : Infinity,
  );
  const low = h - bottom - reach * 0.74 - 4;
  const directions = (key: TouchGroup, ids: readonly number[], x: number, y: number, r: number, more: Partial<TouchItem>): TouchItem => ({
    key, group: key, kind: "directions", ids, label: "", x, y, rx: r, ry: r, ...more,
  });
  const primaryStick = pad.left === "both";
  // over the picture the second set sits between the hands, in whatever width is left
  const seconds = (primaryStick ? 1 : 0) + (pad.right ? 1 : 0);
  const between = w - edge * 2 - reach * 2 - spanX * unit - gap * (seconds + 1);
  const small = panel ? reach * 0.74 : Math.min(reach * 0.74, between / (2 * Math.max(1, seconds)));
  if (primaryStick) {
    items.push(directions("stick", STICK, edge + reach, mid, reach * 0.94, { analog: true, look: "stick" }));
    items.push(
      panel
        ? directions("dpad", DPAD, edge + small + reach * 0.5, low, small, { look: "cross" })
        : directions("dpad", DPAD, edge + reach * 2 + small + gap, h - small - edge, small, { look: "cross" }),
    );
  } else items.push(directions("dpad", DPAD, edge + reach, mid, reach, { look: pad.left === "stick" ? "stick" : "cross" }));

  /* right hand */
  const cx = w - edge - (maxX + 0.5) * unit;
  const cy = mid - ((maxY + minY) / 2) * unit;
  for (const b of face) {
    const r = (unit / 2) * 0.93 * (b.size ?? 1);
    items.push({
      key: `b${b.id}`, group: "face", kind: "button", ids: [b.id], label: b.name, color: b.color,
      x: cx + b.at![0] * unit, y: cy + b.at![1] * unit, rx: r, ry: r,
    });
  }
  if (pad.right) {
    const { ids, look, name, color } = pad.right;
    items.push(
      panel
        ? directions("right", ids, w - edge - small - reach * 0.5, low, small, { analog: look === "stick", look, label: name, color })
        : directions("right", ids, w - edge - spanX * unit - small - gap, h - small - edge, small, { analog: look === "stick", look, label: name, color }),
    );
  }

  /* shoulders, along the top like on the real thing */
  const pill = (key: string, group: TouchGroup, b: { id: number; name: string; color?: string }, x: number, y: number, rx: number, ry: number) =>
    items.push({ key, group, kind: "button", ids: [b.id], label: b.name, color: b.color, x, y, rx, ry });
  const leftX = edge + shoulderW / 2, rightX = w - edge - shoulderW / 2;
  const first = top.l2 || top.r2 ? 1 : 0;
  if (top.l2) pill("l2", "left-shoulder", top.l2, leftX, shoulders(0), shoulderW / 2, shoulderH / 2);
  if (top.r2) pill("r2", "right-shoulder", top.r2, rightX, shoulders(0), shoulderW / 2, shoulderH / 2);
  if (top.l) pill("l", "left-shoulder", top.l, leftX, shoulders(first), shoulderW / 2, shoulderH / 2);
  if (top.r) pill("r", "right-shoulder", top.r, rightX, shoulders(first), shoulderW / 2, shoulderH / 2);

  /* start, select and friends */
  const menuW = clamp(w * (panel ? 0.2 : 0.09), 58, 84);
  // with a second set of directions down there, these move up between the shoulders
  const menuY = !panel && extra ? edge * 0.6 + menuH / 2 : h - edge * 0.7 - menuH / 2;
  menu.forEach((b, i) =>
    pill(
      `b${b.id}`, "menu", b,
      w / 2 + (i - (menu.length - 1) / 2) * (menuW + 10),
      menuY, menuW / 2, menuH / 2,
    ),
  );

  /* whatever the player has moved, kept inside the room */
  const moved = prefs.moved[layoutKey(pad.id, panel)] ?? {};
  for (const item of items) {
    const [dx, dy] = moved[item.group] ?? [0, 0];
    item.x = clamp(item.x + dx * w, item.rx + 2, Math.max(item.rx + 2, w - item.rx - 2));
    item.y = clamp(item.y + dy * h, item.ry + 2, Math.max(item.ry + 2, h - item.ry - 2));
  }
  return items;
}

const pick = (pad: PadDef, place: string) => pad.buttons.find((b) => b.place === place);

/** Up, down, left, right as strengths, from a finger on a d-pad or stick. */
export function readDirections(item: TouchItem, x: number, y: number): [number, number, number, number] {
  const dx = (x - item.x) / item.rx, dy = (y - item.y) / item.ry;
  const far = Math.hypot(dx, dy);
  if (item.analog) {
    if (far < 0.12) return [0, 0, 0, 0];
    const k = 1 / Math.max(1, far);
    return [Math.max(0, -dy * k), Math.max(0, dy * k), Math.max(0, -dx * k), Math.max(0, dx * k)];
  }
  if (far < 0.2) return [0, 0, 0, 0];
  // eight ways, with the diagonals a little narrower: straight lines are easier to hold
  const angle = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI);
  const across = angle < 65 || angle > 115;
  const along = angle > 25 && angle < 155;
  return [along && dy < 0 ? 1 : 0, along && dy > 0 ? 1 : 0, across && dx < 0 ? 1 : 0, across && dx > 0 ? 1 : 0];
}

/** Every button under a finger. Between two, a thumb presses both. */
export function buttonsAt(items: TouchItem[], x: number, y: number): TouchItem[] {
  const near = items
    .filter((i) => i.kind === "button")
    .map((i) => ({ i, d: Math.hypot((x - i.x) / i.rx, (y - i.y) / i.ry) }))
    .filter(({ d }) => d < 1.45)
    .sort((a, b) => a.d - b.d);
  const [first, second] = near;
  if (!first) return [];
  const both = second && first.d > 0.75 && second.d < 1.3 && first.i.group === "face" && second.i.group === "face";
  return both ? [first.i, second.i] : [first.i];
}

/** a phone held upright turns into this kind of machine */
export const isHandheld = (body: PadBody) => body === "tall" || body === "wide";
