"use client";

import { asset } from "@/lib/site";
import { safeFileName, stripExtension } from "@/lib/intake/title";
import { isAnalog } from "@/config/pads";
import { openFrame } from "./frame";
import {
  MAIN_SAVE,
  NO_CAPABILITIES,
  type CoreOption,
  type EmulationEngine,
  type EngineCapabilities,
  type EngineLoadOptions,
  type EngineStatus,
  type GameFile,
  type Look,
  type SaveFiles,
} from "./types";

const EJS_DATA_PATH = asset("/engines/emulatorjs/data/");
const SAVE_DIR = "/data/saves";
const SHADERS: Record<Look, string> = {
  sharp: "disabled",
  smooth: "4xScaleHQ.glslp",
  tv: "crt-easymode.glslp",
  curved: "crt-geom.glslp",
};

// when a fallback core exists we stop waiting on the primary's wasm to compile
// after this long and switch cores; the overall start budget is the ceiling for
// a core that compiled but never reached gameplay (a rom/bios problem).
const CORE_READY_TIMEOUT_MS = 75_000;
const GAME_START_TIMEOUT_MS = 180_000;

/** rk8 has its own menu, pad and messages; EmulatorJS's would sit on top of them */
const HIDE_ITS_OWN_UI =
  "#game{width:100%;height:100%}.ejs_loading_text{visibility:hidden}" +
  ".ejs_menu_bar,.ejs_virtualGamepad_parent,.ejs_virtualGamepad_open,.ejs_context_menu,.ejs_message" +
  "{display:none!important}";

/**
 * Thrown by a single boot attempt. `coreFailed` separates a core that never
 * initialized (the configured fallback is worth a shot) from a rom/bios failure
 * (a different core won't help) — so load() only retries when retrying can fix it.
 */
class CoreBootError extends Error {
  constructor(
    message: string,
    readonly coreFailed: boolean,
  ) {
    super(message);
    this.name = "CoreBootError";
  }
}

/**
 * EmulatorJS adapter — the workhorse (~40 systems via libretro WASM cores).
 *
 * The emulator boots inside a same-origin iframe: EmulatorJS owns a pile of
 * window.EJS_* globals and rewrites its host DOM, so the iframe gives us clean
 * mount/dispose semantics and lets a new game boot without a page reload.
 *
 * Files are handed over as File objects built with the IFRAME's own constructor.
 * EmulatorJS checks `instanceof File`, and only a real File keeps its name: a
 * blob: URL reaches the core as a random id, which breaks arcade sets (known by
 * their exact file name), BIOS lookup and save names.
 */
export class EjsEngine implements EmulationEngine {
  readonly id = "ejs" as const;
  capabilities: EngineCapabilities = {
    ...NO_CAPABILITIES,
    saveStates: true,
    screenshots: true,
    fastForward: true,
    looks: true,
    pad: true,
  };

  private iframe: HTMLIFrameElement | null = null;
  private systemId = "";
  private running = false;
  private disposed = false;
  private onStatus: ((s: EngineStatus) => void) | undefined;

  private get emu(): any {
    const w = this.iframe?.contentWindow as any;
    return w?.EJS_emulator ?? null;
  }

  /** the emulator's game manager, once there is a machine to talk to */
  private get gm(): any {
    return this.running ? (this.emu?.gameManager ?? null) : null;
  }

  async load(opts: EngineLoadOptions): Promise<void> {
    this.onStatus = opts.onStatus;
    this.status({ phase: "mounting", message: "reading the game..." });

    const { system } = opts;
    if (!system.core) throw new Error(`system ${system.id} has no ejs core`);
    this.systemId = system.id;
    this.capabilities = {
      ...this.capabilities,
      // rewinding keeps a history of machine states: cheap for cartridges, not for discs
      rewind: !system.heavy && system.media !== "disc",
      keyboard: system.manufacturer === "computers" && system.id !== "doom" && system.id !== "3do",
    };

    const { entry, extras } = await gatherFiles(opts);
    if (this.disposed) return;
    const fallback =
      system.fallbackCore && system.fallbackCore !== system.core
        ? system.fallbackCore
        : null;

    try {
      await this.bootCore(system.core, opts, entry, extras, Boolean(fallback));
    } catch (err) {
      // retry on the fallback ONLY when the primary core itself never came up;
      // a rom/bios failure (coreFailed=false) would fail identically on any core.
      if (fallback && err instanceof CoreBootError && err.coreFailed) {
        this.teardownIframe();
        this.status({
          phase: "mounting",
          message: `${system.core} didn't start, trying ${fallback}...`,
        });
        await this.bootCore(fallback, opts, entry, extras, false);
        return;
      }
      throw err;
    }
  }

  /**
   * One boot attempt against a specific core. Resolves when the game starts,
   * rejects with a CoreBootError otherwise. With `canFallback` set, an un-readied
   * core is abandoned early (CORE_READY_TIMEOUT_MS) so load() can switch cores
   * rather than spend the whole start budget on a core that never compiled.
   */
  private bootCore(
    core: string,
    opts: EngineLoadOptions,
    entry: GameFile,
    extras: GameFile[],
    canFallback: boolean,
  ): Promise<void> {
    const { system } = opts;

    const iframe = openFrame(opts.mount, `${opts.title}, running`, HIDE_ITS_OWN_UI, `<div id="game"></div>`);
    this.iframe = iframe;
    const doc = iframe.contentDocument!;
    const w = iframe.contentWindow as any;
    const file = (f: GameFile) => new w.File([f.blob], f.name);
    w.EJS_player = "#game";
    w.EJS_core = core;
    w.EJS_gameUrl = file(entry);
    w.EJS_gameName = opts.title;
    w.EJS_pathtodata = EJS_DATA_PATH;
    w.EJS_startOnLoaded = true;
    w.EJS_backgroundColor = "#000000";
    w.EJS_language = "en-US";
    w.EJS_disableAutoLang = false;
    // discs arrive with their own cue sheet; EmulatorJS's guess would override it
    w.EJS_disableCue = true;
    // threads only help the heavy cores, and only when the page is cross-origin isolated
    w.EJS_threads = Boolean(system.heavy && window.crossOriginIsolated);
    if (extras.length > 0) {
      w.EJS_externalFiles = new w.Object();
      for (const f of extras) w.EJS_externalFiles[`/${f.name}`] = file(f);
    }

    return new Promise<void>((resolve, reject) => {
      let settled = false;
      let coreReady = false;
      const timers: number[] = [];
      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        for (const t of timers) window.clearTimeout(t);
        window.clearInterval(watch);
        fn();
      };
      // no error status here — a recoverable failure would flash BOOT FAILURE
      // before the retry; load()/PlayerFrame surface the message that sticks.
      const fail = (message: string, coreFailed: boolean) =>
        finish(() => reject(new CoreBootError(message, coreFailed)));

      /* EmulatorJS only reports trouble on its own screen, so read it there:
         progress becomes our status line, a failure ends the wait at once */
      let said = "";
      const watch = window.setInterval(() => {
        const emu = this.emu;
        const text: string = emu?.textElem?.innerText?.trim() ?? "";
        if (emu?.gameManager) coreReady = true;
        if (emu?.failedToStart) return fail(plainError(text, system.bios !== undefined), !coreReady);
        if (text && text !== said) {
          said = text;
          this.status({ phase: "mounting", message: plainProgress(text) });
        }
      }, 120);

      // hook the instance the moment the loader creates it, before it has loaded anything
      let instance: any;
      Object.defineProperty(w, "EJS_emulator", {
        configurable: true,
        get: () => instance,
        set: (emu: any) => {
          instance = emu;
          // set directly: a game with stored settings ignores EJS_defaultOptions
          emu.rewindEnabled = this.capabilities.rewind;
          emu.on("saveDatabaseLoaded", (fs: any) => mountSaves(fs, emu, entry.name, opts.saves));
          emu.on("start", () => {
            this.running = true;
            // every press comes from rk8's own controls, so its bindings would double them
            emu.controls = { 0: {}, 1: {}, 2: {}, 3: {} };
            void this.firstFrames().then(() =>
              finish(() => {
                this.status({ phase: "running", core });
                resolve();
              }),
            );
          });
        },
      });

      const crashed = (e: any) => {
        const reason = String(e?.reason?.message ?? e?.reason ?? e?.message ?? "");
        if (/memory|allocation|array buffer/i.test(reason))
          fail("this game is too big for the memory this browser tab gets", false);
      };
      w.addEventListener("unhandledrejection", crashed);
      w.addEventListener("error", crashed);
      // our own controls cover everything in EmulatorJS's right-click menu
      w.addEventListener(
        "contextmenu",
        (e: Event) => {
          e.preventDefault();
          e.stopPropagation();
        },
        true,
      );

      // with a fallback in hand, don't spend the full budget on a core whose
      // wasm never even compiled — cut over early.
      if (canFallback) {
        timers.push(
          window.setTimeout(() => {
            if (!coreReady) fail(`core ${core} did not initialize`, true);
          }, CORE_READY_TIMEOUT_MS),
        );
      }
      timers.push(
        window.setTimeout(() => {
          fail(
            `core ${core} gave up waiting for the game to start. ` +
              (system.bios ? "it may need its BIOS file, or the game file is damaged" : "the file may be damaged"),
            !coreReady,
          );
        }, GAME_START_TIMEOUT_MS),
      );

      const script = doc.createElement("script");
      script.src = `${EJS_DATA_PATH}loader.js`;
      // a missing runtime breaks every core equally — no point trying the fallback.
      script.onerror = () =>
        fail("emulator runtime missing — run `npm run setup:engines`", false);
      doc.body.appendChild(script);
    });
  }

  /** A core that has not drawn anything yet ignores or chokes on a save state,
   *  so "running" means a few frames have really gone by. */
  private async firstFrames(): Promise<void> {
    const until = Date.now() + 5000;
    while (Date.now() < until && !this.disposed) {
      if (Number(this.gm?.getFrameNum() ?? 0) > 5) return;
      await new Promise((r) => window.setTimeout(r, 50));
    }
  }

  saveState(): Uint8Array {
    if (!this.gm) throw new Error("emulator not running");
    if (!this.gm.supportsStates()) throw new Error("this core can't save states");
    // copy out of the iframe's realm: the array outlives the emulator
    const state = new Uint8Array(this.gm.getState());
    if (state.length === 0) throw new Error("core returned empty state");
    return state;
  }

  loadState(data: Uint8Array): void {
    if (!this.gm) throw new Error("emulator not running");
    this.gm.loadState(data);
  }

  readSaves(): SaveFiles | null {
    const gm = this.gm;
    if (!gm) return null;
    try {
      gm.functions.saveSaveFiles();
      return readTree(gm.FS, SAVE_DIR);
    } catch {
      return null;
    }
  }

  async screenshot(): Promise<Blob | null> {
    if (!this.gm) return null;
    try {
      const shot = await Promise.race([
        this.gm.screenshot() as Promise<Uint8Array>,
        // it polls for the picture forever, which never comes while paused
        new Promise<null>((r) => window.setTimeout(() => r(null), 2000)),
      ]);
      if (shot && shot.length > 0)
        return new Blob([new Uint8Array(shot)], { type: "image/png" });
    } catch {
      // fall through to canvas capture
    }
    const canvas = this.iframe?.contentDocument?.querySelector("canvas");
    if (!canvas) return null;
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
  }

  restart(): void {
    this.gm?.restart();
  }

  setVolume(volume: number): void {
    const emu = this.emu;
    try {
      emu.volume = volume;
      emu.muted = volume === 0;
      emu.setVolume(volume);
    } catch {
      /* a muted toggle failing is not worth surfacing */
    }
  }

  setFastForward(on: boolean): void {
    if (!this.gm) return;
    // keep EJS's own flag in sync — its settings UI reads isFastForward
    this.emu.isFastForward = on;
    this.gm.toggleFastForward(on ? 1 : 0);
  }

  setRewind(on: boolean): void {
    this.gm?.toggleRewind(on ? 1 : 0);
  }

  setLook(look: Look): void {
    if (this.gm) this.emu.changeSettingOption("shader", SHADERS[look]);
  }

  setTyping(on: boolean): void {
    if (this.gm) this.emu.changeSettingOption("keyboardInput", on ? "enabled" : "disabled");
  }

  setPaused(on: boolean): void {
    if (!this.gm || this.emu.paused === on) return;
    if (on) this.emu.pause(true);
    else this.emu.play(true);
  }

  input(player: number, id: number, value: number): void {
    this.gm?.simulateInput(player, id, isAnalog(id) ? Math.round(value * 0x7fff) : value);
  }

  videoSize(): { width: number; height: number; aspect: number } | null {
    const gm = this.gm;
    if (!gm) return null;
    const [width, height, aspect] = ["width", "height", "aspect"].map((k) => Number(gm.getVideoDimensions(k)) || 0);
    return width && height ? { width, height, aspect: aspect || width / height } : null;
  }

  discs(): { count: number; current: number } {
    try {
      return { count: Number(this.gm?.getDiskCount() ?? 0), current: Number(this.gm?.getCurrentDisk() ?? 0) };
    } catch {
      return { count: 0, current: 0 };
    }
  }

  setDisc(index: number): void {
    this.gm?.setCurrentDisk(index);
  }

  options(): CoreOption[] {
    let raw = "";
    try {
      raw = this.gm?.getCoreOptions() ?? "";
    } catch {
      /* this core has none */
    }
    return readOptions(raw, this.emu?.allSettings ?? {});
  }

  setOption(key: string, value: string): void {
    // EmulatorJS remembers it for this game by itself
    if (this.gm) this.emu.changeSettingOption(key, value);
  }

  keyWindow(): Window | null {
    return this.iframe?.contentWindow ?? null;
  }

  focus(): void {
    try {
      this.iframe?.contentWindow?.focus();
      this.emu?.elements?.parent?.focus();
    } catch {
      /* nothing to focus yet */
    }
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    this.teardownIframe();
    this.status({ phase: "disposed" });
  }

  private teardownIframe(): void {
    this.running = false;
    try {
      this.emu?.callEvent?.("exit");
    } catch {
      /* engine teardown is best-effort; iframe removal guarantees cleanup */
    }
    this.iframe?.remove();
    this.iframe = null;
  }

  private status(s: EngineStatus) {
    this.onStatus?.(s);
  }
}

/** "core-option|current; one|two|three" per line → something a menu can show */
export function readOptions(raw: string, chosen: Record<string, string>): CoreOption[] {
  return raw.split("\n").flatMap((line) => {
    const [head = "", tail = ""] = line.split("; ");
    const [key = "", current] = head.split("|");
    const choices = tail.split("|").filter(Boolean).map((c) => c.replace("(Default) ", ""));
    if (!key || choices.length < 2) return [];
    const words = key.replace(/^[^-_]+[-_]/, "").replace(/[_-]+/g, " ").trim();
    return [{
      key,
      label: words.charAt(0).toUpperCase() + words.slice(1),
      value: chosen[key] ?? current ?? choices[0]!,
      choices,
    }];
  });
}

/** the file the core opens, plus everything it expects to find next to it */
async function gatherFiles(
  opts: EngineLoadOptions,
): Promise<{ entry: GameFile; extras: GameFile[] }> {
  const { rom } = opts;
  const bios = opts.bios ?? [];
  if (rom.kind === "url") {
    const res = await fetch(rom.url);
    if (!res.ok) throw new Error(`the game file could not be loaded (${res.status})`);
    return { entry: { name: safeFileName(rom.fileName), blob: await res.blob() }, extras: bios };
  }
  const entry = rom.files.find((f) => f.name === rom.entry);
  if (!entry) throw new Error("the game's main file is missing");
  return { entry, extras: [...bios, ...rom.files.filter((f) => f !== entry)] };
}

/**
 * EmulatorJS keeps every game's saves in one shared folder, named after the file.
 * Two games called game.nes would load each other's progress. Swap the shared
 * folder for an empty in-memory one holding only this game's saves; rk8 stores
 * them itself, under the game's fingerprint.
 */
function mountSaves(fs: any, emu: any, entryName: string, saves: SaveFiles | undefined): void {
  fs.unmount(SAVE_DIR);
  fs.mount(fs.filesystems.MEMFS, {}, SAVE_DIR);
  for (const [path, data] of Object.entries(saves ?? {})) {
    const rel =
      path === MAIN_SAVE ? `${stripExtension(entryName)}.${emu.saveFileExt || "srm"}` : path;
    let dir = SAVE_DIR;
    for (const part of rel.split("/").slice(0, -1)) {
      dir += `/${part}`;
      if (!fs.analyzePath(dir).exists) fs.mkdir(dir);
    }
    fs.writeFile(`${SAVE_DIR}/${rel}`, data);
  }
}

function readTree(fs: any, root: string): SaveFiles {
  const out: SaveFiles = {};
  const walk = (dir: string) => {
    for (const name of fs.readdir(dir) as string[]) {
      if (name === "." || name === "..") continue;
      const path = `${dir}/${name}`;
      if (fs.isDir(fs.stat(path).mode)) walk(path);
      else out[path.slice(root.length + 1)] = new Uint8Array(fs.readFile(path));
    }
  };
  walk(root);
  return out;
}

/** "Download Game Core 45%" → "loading emulator 45%" */
function plainProgress(text: string): string {
  const pct = /\d+(\.\d+)?%/.exec(text)?.[0] ?? "";
  if (/core/i.test(text)) return `loading emulator ${pct}`.trim();
  if (/decompress/i.test(text)) return `unpacking ${pct}`.trim();
  return "reading the game...";
}

function plainError(text: string, hasBios: boolean): string {
  if (/graphics/i.test(text)) return "this machine needs newer graphics support than this browser has";
  if (/core|site owner|runtime|network/i.test(text))
    return "the emulator could not be loaded. reload the page, or run `npm run setup:engines` if you host rk8 yourself";
  return hasBios
    ? "the game did not start. the file may be damaged, or this game needs a BIOS file"
    : "the game did not start. the file may be damaged or not made for this machine";
}
