import type { EngineId, SystemDef } from "@/config/systems.config";

/**
 * The engine abstraction — the play page, save-state system, and player chrome
 * are written ONCE against this interface. Three adapters implement it:
 * EmulatorJS (ejs), Ruffle (ruffle), js-dos (jsdos). Nothing outside
 * src/engines/ may touch engine internals.
 */

export interface GameFile {
  name: string;
  blob: Blob;
}

export type RomSource =
  | { kind: "url"; url: string; fileName: string }
  | {
      kind: "files";
      files: GameFile[];
      /** name of the file the emulator opens (a cue sheet, a playlist, the rom) */
      entry: string;
      /** DOS only: path of the program to start inside the game's folder */
      program?: string;
    };

/** What the game itself has saved: battery memory, memory cards, DOS files.
 *  Path → bytes, relative to the emulator's save folder. */
export type SaveFiles = Record<string, Uint8Array>;

/** key in SaveFiles for "the game's main save, whatever this core calls it".
 *  Used for saves brought over from another emulator. */
export const MAIN_SAVE = "*";

export type EngineStatusPhase =
  | "mounting"
  | "running"
  | "error"
  | "disposed";

export interface EngineStatus {
  phase: EngineStatusPhase;
  message?: string;
  /** the core actually in use once running — reflects a fallback swap, so the
   *  HUD reports the real core rather than the configured primary. */
  core?: string;
}

/** how the picture is drawn: raw pixels, softened pixels, or an old television */
export type Look = "sharp" | "smooth" | "tv" | "curved";

/** a setting that belongs to the emulator itself, e.g. internal resolution */
export interface CoreOption {
  key: string;
  label: string;
  value: string;
  choices: string[];
}

export interface EngineLoadOptions {
  system: SystemDef;
  rom: RomSource;
  /** host element the engine renders into */
  mount: HTMLElement;
  /** stable identity for the game: its fingerprint */
  gameKey: string;
  /** display title, used for engine-internal naming */
  title: string;
  /** user-supplied BIOS files from IndexedDB, under the names cores expect */
  bios?: GameFile[];
  /** in-game saves from last time */
  saves?: SaveFiles;
  onStatus?: (status: EngineStatus) => void;
}

export interface EngineCapabilities {
  saveStates: boolean;
  screenshots: boolean;
  fastForward: boolean;
  rewind: boolean;
  /** picture filters */
  looks: boolean;
  /** takes presses from our own controls. Without it the game reads the
   *  keyboard and mouse itself (DOS, Flash). */
  pad: boolean;
  /** has a keyboard of its own to type on (home computers) */
  keyboard: boolean;
}

export interface EmulationEngine {
  readonly id: EngineId;
  /** final once load() has resolved */
  readonly capabilities: EngineCapabilities;
  load(opts: EngineLoadOptions): Promise<void>;
  /** Serialized machine state. Synchronous on purpose: it has to work while the
   *  page is being closed. Throws if capabilities.saveStates is false. */
  saveState(): Uint8Array;
  loadState(data: Uint8Array): void;
  /** Everything the game has saved so far, null when it isn't running.
   *  Synchronous wherever the engine allows it, for the same reason. */
  readSaves(): SaveFiles | null | Promise<SaveFiles | null>;
  screenshot(): Promise<Blob | null>;
  restart(): void;
  /** 0..1 */
  setVolume(volume: number): void;
  setFastForward(on: boolean): void;
  setRewind(on: boolean): void;
  setLook(look: Look): void;
  /** true: real key presses go to the machine instead of the joystick */
  setTyping(on: boolean): void;
  setPaused(on: boolean): void;
  /** `value`: 0 or 1 for buttons, 0…1 for sticks. `id` as in config/pads.ts */
  input(player: number, id: number, value: number): void;
  /** the picture's own size, and the shape it is meant to have */
  videoSize(): { width: number; height: number; aspect: number } | null;
  discs(): { count: number; current: number };
  setDisc(index: number): void;
  options(): CoreOption[];
  setOption(key: string, value: string): void;
  /** where key presses arrive while the game has focus */
  keyWindow(): Window | null;
  /** hand keyboard input back to the game after a click on our chrome */
  focus(): void;
  dispose(): Promise<void>;
}

export const NO_CAPABILITIES: EngineCapabilities = {
  saveStates: false,
  screenshots: false,
  fastForward: false,
  rewind: false,
  looks: false,
  pad: false,
  keyboard: false,
};
