import { describe, expect, it } from "vitest";
import { padFor, padInputs, PADS } from "@/config/pads";
import { SYSTEMS } from "@/config/systems.config";
import {
  bindButton, bindKey, commandKeys, padBrand, padTitle, resetPad, resolve, shareKeyboard, type ControlSettings,
} from "./bindings";
import { buttonsAt, readDirections, touchLayout, type TouchItem } from "./touch-layout";

const fresh: ControlSettings = { pads: {}, commands: {}, touch: { scale: 1, opacity: 0.6, buzz: true, moved: {} } };
const pads = [...PADS.values()];

describe("pads", () => {
  it("covers every machine except the two that use a real keyboard", () => {
    expect(SYSTEMS.filter((s) => !padFor(s.id)).map((s) => s.id)).toEqual(["dos", "flash"]);
  });

  it.each(pads.map((p) => [p.id, p] as const))("%s: no input, key or button is used twice", (_id, pad) => {
    const inputs = padInputs(pad);
    const unique = (list: unknown[]) => expect(new Set(list).size).toBe(list.length);
    unique(inputs.map((i) => i.id));
    unique(inputs.map((i) => i.name));
    unique(inputs.flatMap((i) => i.key ?? []));
    unique(inputs.flatMap((i) => i.pad ?? []));
  });

  it("no pad takes the key that opens the menu", () => {
    for (const pad of pads) expect(padInputs(pad).some((i) => i.key === commandKeys(fresh).menu)).toBe(false);
  });
});

describe("bindings", () => {
  const snes = PADS.get("snes")!;

  it("player one starts with the keyboard, the others do not", () => {
    expect(resolve(snes, undefined, 0).keys[8]).toBe("KeyX");
    expect(resolve(snes, undefined, 1).keys[8]).toBeNull();
    expect(resolve(snes, undefined, 1).pad[8]).toBe(1);
  });

  it("taking a key frees it everywhere else", () => {
    const s = bindKey(fresh, snes, 0, 8, "KeyZ");
    expect(resolve(snes, s.pads.snes, 0).keys).toMatchObject({ 8: "KeyZ", 0: null });
    const t = bindKey(s, snes, 1, 3, "KeyZ");
    expect(resolve(snes, t.pads.snes, 0).keys[8]).toBeNull();
    expect(resolve(snes, t.pads.snes, 1).keys[3]).toBe("KeyZ");
  });

  it("controllers are per player, so the same button can serve both", () => {
    const s = bindButton(fresh, snes, 0, 8, 0);
    expect(resolve(snes, s.pads.snes, 0).pad).toMatchObject({ 8: 0, 0: null });
    expect(resolve(snes, s.pads.snes, 1).pad[0]).toBe(0);
  });

  it("sharing one keyboard never gives two people the same key", () => {
    for (const pad of pads) {
      const s = shareKeyboard(fresh, pad).pads[pad.id];
      const used = [0, 1].flatMap((p) => Object.values(resolve(pad, s, p).keys).filter(Boolean));
      expect(new Set(used).size, pad.id).toBe(used.length);
      for (const p of [0, 1]) expect(resolve(pad, s, p).keys[pad.left === "both" ? 19 : 4], pad.id).toBeTruthy();
    }
  });

  it("reset forgets only that pad", () => {
    const s = bindKey(bindKey(fresh, snes, 0, 8, "KeyP"), PADS.get("nes")!, 0, 8, "KeyO");
    expect(Object.keys(resetPad(s, "snes").pads)).toEqual(["nes"]);
  });

  it("reads who made a controller from its name", () => {
    expect(padBrand("Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)")).toBe("xbox");
    expect(padBrand("DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)")).toBe("playstation");
    expect(padBrand("057e-2009-Pro Controller")).toBe("nintendo");
    expect(padTitle("057e-2009-Pro Controller")).toBe("Pro Controller");
    expect(padTitle("Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)")).toBe("Xbox Wireless Controller");
  });
});

describe("touch layout", () => {
  const rooms = [
    { name: "small phone upright", width: 360, height: 330, panel: true },
    { name: "phone upright", width: 393, height: 470, panel: true },
    { name: "tablet upright", width: 768, height: 480, panel: true },
    { name: "small phone sideways", width: 667, height: 375, panel: false },
    { name: "phone sideways", width: 852, height: 393, panel: false },
    { name: "tablet sideways", width: 1024, height: 768, panel: false },
  ];
  /** do two rounded shapes cover each other? a hair of contact is fine */
  const overlap = (a: TouchItem, b: TouchItem) => {
    const square = (i: TouchItem) => i.rx !== i.ry;
    if (square(a) || square(b))
      return Math.abs(a.x - b.x) < (a.rx + b.rx) * 0.9 && Math.abs(a.y - b.y) < (a.ry + b.ry) * 0.9;
    return Math.hypot(a.x - b.x, a.y - b.y) < (a.rx + b.rx) * 0.9;
  };

  for (const room of rooms)
    it(`every pad fits a ${room.name}, nothing on top of anything else`, () => {
      const trouble: string[] = [];
      for (const pad of pads) {
        const items = touchLayout(pad, room, fresh.touch);
        items.forEach((a, i) => {
          if (a.x - a.rx < 0 || a.x + a.rx > room.width || a.y - a.ry < 0 || a.y + a.ry > room.height)
            trouble.push(`${pad.id}: ${a.key} sticks out`);
          for (const b of items.slice(i + 1)) if (overlap(a, b)) trouble.push(`${pad.id}: ${a.key} over ${b.key}`);
        });
      }
      expect(trouble).toEqual([]);
    });

  it("a moved group stays on the screen", () => {
    const items = touchLayout(PADS.get("nes")!, rooms[4]!, { scale: 1, moved: { "nes/over": { face: [5, 5] } } });
    for (const i of items) expect(i.x + i.rx).toBeLessThanOrEqual(852);
  });

  it("reads eight directions and a dead centre", () => {
    const pad = { x: 100, y: 100, rx: 60, ry: 60 } as TouchItem;
    expect(readDirections(pad, 100, 100)).toEqual([0, 0, 0, 0]);
    expect(readDirections(pad, 100, 50)).toEqual([1, 0, 0, 0]);
    expect(readDirections(pad, 150, 150)).toEqual([0, 1, 0, 1]);
    expect(readDirections(pad, 40, 104)).toEqual([0, 0, 1, 0]);
  });

  it("a thumb between B and A presses both, on one it presses one", () => {
    const items = touchLayout(PADS.get("nes")!, rooms[1]!, fresh.touch);
    const [b, a] = ["b0", "b8"].map((k) => items.find((i) => i.key === k)!);
    expect(buttonsAt(items, a!.x, a!.y).map((i) => i.key)).toEqual(["b8"]);
    expect(buttonsAt(items, (a!.x + b!.x) / 2, (a!.y + b!.y) / 2)).toHaveLength(2);
    expect(buttonsAt(items, 200, 20)).toEqual([]);
  });
});
