import { DPAD, isAnalog, STICK, type PadDef } from "@/config/pads";
import {
  commandKeys, PLAYERS, resolve, type Command, type ControlSettings, type PlayerBindings,
} from "./bindings";

/**
 * Keyboard, controllers and touch, merged into one stream of presses. The same
 * button can be held from two places at once and only lets go when both do.
 */

export interface InputSink {
  /** `value`: 0 or 1, and 0…1 for sticks */
  input: (player: number, id: number, value: number) => void;
  command: (name: Command, on: boolean) => void;
}

const FULL = 1;
const DEAD = 0.22;
/** a stick used as a d-pad has to be pushed properly */
const TILT = 0.5;
const TURBO_MS = 34;

/* on a controller, Select held with another button talks to rk8 */
const HOLD = 8;
const COMBOS: Record<number, Command> = { 9: "menu", 5: "save", 4: "load", 7: "fast", 6: "rewind", 3: "next-slot" };
const HOME = 16;

export class InputHub {
  private bindings: PlayerBindings[] = [];
  private keyMap = new Map<string, { player: number; id: number }>();
  private commandMap = new Map<string, Command>();
  private turbo = new Set<number>();
  /** "player:id" → source → strength */
  private held = new Map<string, Map<string, number>>();
  private sent = new Map<string, number>();
  private commandsHeld = new Map<Command, Set<string>>();
  private pads = new Map<number, { buttons: boolean[]; combo: Set<number> }>();
  private seats = new Map<number, number>();
  private frame = 0;
  private turboTimer = 0;
  private turboOn = true;
  private stopKeys: (() => void)[] = [];
  private stopped = false;
  /** false while the menu is open: nothing reaches the game */
  private live = true;
  /** the machine wants the real keyboard, so only the menu key is ours */
  typing = false;

  constructor(
    private readonly pad: PadDef | null,
    settings: ControlSettings,
    private readonly sink: InputSink,
  ) {
    this.configure(settings);
    this.frame = requestAnimationFrame(this.poll);
  }

  configure(settings: ControlSettings): void {
    this.releaseAll();
    this.keyMap.clear();
    this.commandMap.clear();
    const saved = this.pad ? settings.pads[this.pad.id] : undefined;
    this.turbo = new Set(saved?.turbo);
    this.bindings = this.pad
      ? Array.from({ length: PLAYERS }, (_, p) => resolve(this.pad!, saved, p))
      : [];
    for (const [name, code] of Object.entries(commandKeys(settings))) if (code) this.commandMap.set(code, name as Command);
    // the game comes first: a key used by the pad is not a command
    this.bindings.forEach((b, player) => {
      for (const [id, code] of Object.entries(b.keys))
        if (code) {
          this.keyMap.set(code, { player, id: Number(id) });
          if (this.commandMap.get(code) !== "menu") this.commandMap.delete(code);
        }
    });
  }

  /** Listen in on a window: ours, and the emulator's own frame. */
  listen(w: Window): void {
    const down = (e: KeyboardEvent) => this.key(e, true);
    const up = (e: KeyboardEvent) => this.key(e, false);
    const blur = () => this.releaseSource("key:");
    w.addEventListener("keydown", down, true);
    w.addEventListener("keyup", up, true);
    w.addEventListener("blur", blur);
    this.stopKeys.push(() => {
      try {
        w.removeEventListener("keydown", down, true);
        w.removeEventListener("keyup", up, true);
        w.removeEventListener("blur", blur);
      } catch {
        /* the frame is already gone */
      }
    });
  }

  private key(e: KeyboardEvent, on: boolean): void {
    const t = e.target as HTMLElement | null;
    if (t?.tagName && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    if (this.typing || !this.pad) {
      // the machine reads the keyboard itself, Esc included, so ask for Shift too
      if (e.code !== "Escape" || (on && !e.shiftKey)) return;
      if (on) swallow(e);
      if (!e.repeat) this.command("menu", "key:Escape", on);
      return;
    }
    const command = this.commandMap.get(e.code);
    if (command) {
      swallow(e);
      if (!e.repeat) this.command(command, `key:${e.code}`, on);
      return;
    }
    const hit = this.keyMap.get(e.code);
    if (!hit) {
      // nothing else in the emulator should react to stray keys either
      if (this.live && !e.metaKey && !e.ctrlKey) e.stopPropagation();
      return;
    }
    if (!this.live || e.metaKey) return;
    swallow(e);
    if (!e.repeat) this.set(hit.player, hit.id, `key:${e.code}`, on ? FULL : 0);
  }

  /** touch, or anything else that holds a button down */
  press(player: number, id: number, source: string, value: number): void {
    this.set(player, id, source, value);
  }

  setLive(live: boolean): void {
    if (this.live === live) return;
    this.live = live;
    this.releaseAll();
  }

  /** put a controller in a player's hands; whoever had that seat swaps */
  seat(padIndex: number, player: number): void {
    const from = this.seatOf(padIndex);
    for (const [other, p] of this.seats) if (p === player && other !== padIndex) this.seats.set(other, from);
    this.seats.set(padIndex, player);
    this.releaseAll();
  }

  seatOf(padIndex: number): number {
    const known = this.seats.get(padIndex);
    if (known !== undefined) return known;
    const taken = new Set(this.seats.values());
    let free = 0;
    while (taken.has(free) && free < PLAYERS - 1) free++;
    this.seats.set(padIndex, free);
    return free;
  }

  private poll = (): void => {
    if (this.stopped) return;
    this.frame = requestAnimationFrame(this.poll);
    const present = new Set<number>();
    for (const g of navigator.getGamepads?.() ?? []) {
      if (!g?.connected) continue;
      present.add(g.index);
      this.readPad(g);
    }
    for (const index of [...this.pads.keys()])
      if (!present.has(index)) {
        this.pads.delete(index);
        this.seats.delete(index);
        this.releaseSource(`pad${index}:`);
      }
  };

  private readPad(g: Gamepad): void {
    const player = this.seatOf(g.index);
    const src = `pad${g.index}:`;
    const before = this.pads.get(g.index) ?? { buttons: [], combo: new Set<number>() };
    const now = g.buttons.map((b) => b.pressed || b.value > 0.4);
    const pressedNow = (i: number) => !!now[i] && !before.buttons[i];

    if (now[HOME] !== before.buttons[HOME]) this.command("menu", `${src}home`, !!now[HOME]);
    for (const [button, command] of Object.entries(COMBOS)) {
      const i = Number(button);
      if (now[HOLD] && pressedNow(i)) {
        before.combo.add(i);
        this.command(command, src + i, true);
      } else if (before.combo.has(i) && !now[i]) {
        before.combo.delete(i);
        this.command(command, src + i, false);
      }
    }
    const quiet = before.combo.size > 0;

    const bound = this.bindings[player];
    if (bound && this.pad) {
      const [x = 0, y = 0, rx = 0, ry = 0] = g.axes;
      const tilt: Record<number, number> = {};
      const stick = (ids: readonly number[], ax: number, ay: number, analog: boolean) => {
        const strength = (v: number) => (analog ? (v > DEAD ? Math.min(1, v) : 0) : v > TILT ? FULL : 0);
        [-ay, ay, -ax, ax].forEach((v, i) => (tilt[ids[i]!] = strength(v)));
      };
      if (this.pad.left === "both") stick(STICK, x, y, true);
      if (this.pad.stickIsDpad) stick(DPAD, x, y, false);
      if (this.pad.right) stick(this.pad.right.ids, rx, ry, true);
      for (const [key, button] of Object.entries(bound.pad)) {
        const id = Number(key);
        const pressed = button !== null && !!now[button] && !quiet;
        this.set(player, id, src, pressed ? FULL : (tilt[id] ?? 0));
      }
    }
    before.buttons = now;
    this.pads.set(g.index, before);
  }

  private set(player: number, id: number, source: string, value: number): void {
    if (!this.live && value !== 0) return;
    const key = `${player}:${id}`;
    let sources = this.held.get(key);
    if (value === 0) {
      if (!sources?.delete(source)) return;
      if (sources.size === 0) this.held.delete(key);
    } else {
      if (!sources) this.held.set(key, (sources = new Map()));
      if (sources.get(source) === value) return;
      sources.set(source, value);
    }
    this.send(player, id);
    if (this.turbo.size > 0) this.keepTurbo();
  }

  private send(player: number, id: number): void {
    const key = `${player}:${id}`;
    let value = Math.max(0, ...(this.held.get(key)?.values() ?? []));
    if (this.turbo.has(id) && !this.turboOn) value = 0;
    if (!isAnalog(id)) value = value > 0 ? 1 : 0;
    if ((this.sent.get(key) ?? 0) === value) return;
    this.sent.set(key, value);
    this.sink.input(player, id, value);
  }

  /** runs only while an autofire button is held */
  private keepTurbo(): void {
    const firing = () => [...this.held.keys()].map((k) => k.split(":").map(Number)).filter(([, id]) => this.turbo.has(id!));
    if (this.turboTimer || firing().length === 0) return;
    this.turboTimer = window.setInterval(() => {
      const list = firing();
      this.turboOn = list.length === 0 || !this.turboOn;
      for (const [player, id] of list) this.send(player!, id!);
      if (list.length > 0) return;
      window.clearInterval(this.turboTimer);
      this.turboTimer = 0;
    }, TURBO_MS);
  }

  private command(name: Command, source: string, on: boolean): void {
    if (!this.live && name !== "menu") return;
    const by = this.commandsHeld.get(name) ?? new Set<string>();
    const was = by.size > 0;
    if (on) by.add(source);
    else by.delete(source);
    this.commandsHeld.set(name, by);
    if (was !== by.size > 0) this.sink.command(name, !was);
  }

  private releaseSource(prefix: string): void {
    for (const [key, sources] of [...this.held])
      for (const source of [...sources.keys()])
        if (source.startsWith(prefix)) {
          const [player, id] = key.split(":").map(Number);
          this.set(player!, id!, source, 0);
        }
    for (const [name, by] of this.commandsHeld)
      for (const source of [...by]) if (source.startsWith(prefix)) this.command(name, source, false);
  }

  private releaseAll(): void {
    this.held.clear();
    for (const [key, value] of this.sent) {
      if (value === 0) continue;
      const [player, id] = key.split(":").map(Number);
      this.sink.input(player!, id!, 0);
    }
    this.sent.clear();
    for (const [name, by] of this.commandsHeld)
      if (by.size > 0 && name !== "menu") {
        by.clear();
        this.sink.command(name, false);
      }
  }

  dispose(): void {
    this.releaseAll();
    this.stopped = true;
    cancelAnimationFrame(this.frame);
    window.clearInterval(this.turboTimer);
    for (const stop of this.stopKeys) stop();
  }
}

function swallow(e: KeyboardEvent): void {
  e.preventDefault();
  e.stopImmediatePropagation();
}
