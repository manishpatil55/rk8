"use client";

import { asset } from "@/lib/site";
import { strFromU8, unzipSync } from "fflate";
import { dosboxConf, launchLines } from "@/lib/intake/dos";
import { addScript, openFrame } from "./frame";
import {
  NO_CAPABILITIES,
  type CoreOption,
  type EmulationEngine,
  type EngineLoadOptions,
  type EngineStatus,
  type SaveFiles,
} from "./types";

const JSDOS_BASE = asset("/engines/jsdos/");
const BOOT_TIMEOUT_MS = 60_000;
/** the one entry DOS games keep in SaveFiles: a zip of every file they changed */
const CHANGES = "changes.zip";

/**
 * js-dos v8 adapter — DOS games, either as .jsdos bundles (a zip with a
 * dosbox.conf inside) or as a plain zipped game folder plus the program to start.
 * v8 ships its own touch keyboard + virtual controls for mobile. It has no
 * machine states, but games save to disk, so the changed files are kept instead.
 */
export class JsDosEngine implements EmulationEngine {
  readonly id = "jsdos" as const;
  readonly capabilities = { ...NO_CAPABILITIES, screenshots: true };

  private props: any = null;
  /** js-dos's handle on the running machine */
  private ci: any = null;
  private iframe: HTMLIFrameElement | null = null;
  private disposed = false;
  private onStatus: ((s: EngineStatus) => void) | undefined;

  async load(opts: EngineLoadOptions): Promise<void> {
    this.onStatus = opts.onStatus;
    this.onStatus?.({ phase: "mounting", message: "reading the disk..." });

    const zip = await readGame(opts);
    if (this.disposed) return;
    const program = opts.rom.kind === "files" ? opts.rom.program : undefined;
    const conf = program ? dosboxConf(launchLines(program)) : bundledConf(zip);
    if (!conf) throw new Error("this zip has no DOS program to start");

    const iframe = openFrame(
      opts.mount, `${opts.title}, running`, "#game{width:100%;height:100%}",
      `<link rel="stylesheet" href="${JSDOS_BASE}js-dos.css"><div id="game"></div>`,
    );
    this.iframe = iframe;
    await addScript(iframe.contentDocument!, `${JSDOS_BASE}js-dos.js`);
    if (this.disposed) return;
    const w = iframe.contentWindow as any;
    // js-dos checks for its own window's kind of array
    const bytes = (data: Uint8Array) => w.Uint8Array.from(data);

    const changes = opts.saves?.[CHANGES];
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(
        () => reject(new Error("the DOS game did not start")),
        BOOT_TIMEOUT_MS,
      );
      this.props = w.Dos(w.document.getElementById("game"), {
        dosboxConf: conf,
        // later layers win, so last session's files replace the originals
        initFs: changes ? [bytes(zip), bytes(changes)] : [bytes(zip)],
        pathPrefix: `${JSDOS_BASE}emulators/`,
        theme: "dark",
        noNetworking: true,
        noCloud: true,
        autoStart: true,
        kiosk: true,
        onEvent: (event: string, arg: unknown) => {
          if (event !== "ci-ready") return;
          window.clearTimeout(timer);
          this.ci = arg;
          this.onStatus?.({ phase: "running" });
          resolve();
        },
      });
    });
  }

  saveState(): Uint8Array {
    throw new Error("js-dos v8 does not expose machine states");
  }

  loadState(): void {
    throw new Error("js-dos v8 does not expose machine states");
  }

  async readSaves(): Promise<SaveFiles | null> {
    if (!this.ci) return null;
    const changed = await this.ci.persist(true);
    return changed?.length > 0
      ? { [CHANGES]: new Uint8Array(changed) }
      : null;
  }

  async screenshot(): Promise<Blob | null> {
    try {
      const shot: ImageData | undefined = await this.ci?.screenshot();
      if (shot) {
        const canvas = document.createElement("canvas");
        canvas.width = shot.width;
        canvas.height = shot.height;
        canvas.getContext("2d")!.putImageData(shot, 0, 0);
        return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
      }
    } catch {
      /* no frame yet */
    }
    return null;
  }

  restart(): void {
    /* a DOS machine restarts by loading the game again; the player does that */
  }

  setVolume(volume: number): void {
    try {
      this.props?.setVolume?.(volume);
    } catch {
      /* best-effort */
    }
  }

  setFastForward(): void {}
  setRewind(): void {}
  setLook(): void {}
  setTyping(): void {}

  setPaused(on: boolean): void {
    if (on) this.ci?.pause();
    else this.ci?.resume();
  }

  input(): void {}
  videoSize(): null {
    return null;
  }
  discs(): { count: number; current: number } {
    return { count: 0, current: 0 };
  }
  setDisc(): void {}
  options(): CoreOption[] {
    return [];
  }
  setOption(): void {}

  keyWindow(): Window | null {
    return this.iframe?.contentWindow ?? null;
  }

  focus(): void {
    this.iframe?.contentWindow?.focus();
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    this.ci = null;
    try {
      await this.props?.stop?.();
    } catch {
      /* host removal guarantees cleanup */
    }
    this.props = null;
    this.iframe?.remove();
    this.iframe = null;
    this.onStatus?.({ phase: "disposed" });
  }
}

async function readGame({ rom }: EngineLoadOptions): Promise<Uint8Array> {
  if (rom.kind === "url") {
    const res = await fetch(rom.url);
    if (!res.ok) throw new Error(`the game file could not be loaded (${res.status})`);
    return new Uint8Array(await res.arrayBuffer());
  }
  const file = rom.files.find((f) => f.name === rom.entry);
  if (!file) throw new Error("the game's main file is missing");
  return new Uint8Array(await file.blob.arrayBuffer());
}

/** a .jsdos bundle carries its own configuration */
function bundledConf(zip: Uint8Array): string | null {
  try {
    const conf = unzipSync(zip, { filter: (f) => /^\.jsdos\/dosbox\.conf$/i.test(f.name) });
    const text = Object.values(conf)[0];
    return text ? strFromU8(text) : null;
  } catch {
    return null;
  }
}
