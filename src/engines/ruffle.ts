"use client";

import { asset } from "@/lib/site";
import {
  NO_CAPABILITIES,
  type CoreOption,
  type EmulationEngine,
  type EngineLoadOptions,
  type EngineStatus,
} from "./types";

const RUFFLE_BASE = asset("/engines/ruffle/");

declare global {
  interface Window {
    RufflePlayer?: any;
  }
}

let ruffleScript: Promise<void> | null = null;

function loadRuffleRuntime(): Promise<void> {
  if (!ruffleScript) {
    ruffleScript = new Promise((resolve, reject) => {
      window.RufflePlayer = window.RufflePlayer || {};
      window.RufflePlayer.config = {
        publicPath: RUFFLE_BASE, // wasm fetched from our origin, never a CDN
        polyfills: false,
        autoplay: "on",
        letterbox: "on",
        contextMenu: "rightClickOnly",
        splashScreen: false,
        preferredRenderer: "wgpu-webgl",
      };
      const s = document.createElement("script");
      s.src = `${RUFFLE_BASE}ruffle.js`;
      s.onload = () => resolve();
      s.onerror = () =>
        reject(new Error("ruffle runtime missing — run `npm run setup:engines`"));
      document.head.appendChild(s);
    });
  }
  return ruffleScript;
}

/**
 * Ruffle adapter — Flash games as first-class cartridges.
 * Flash has no machine-state serialization, so save-state slots report
 * unsupported and the player chrome renders them dark with an honest note.
 */
export class RuffleEngine implements EmulationEngine {
  readonly id = "ruffle" as const;
  readonly capabilities = NO_CAPABILITIES;

  private player: any = null;
  private disposed = false;
  private onStatus: ((s: EngineStatus) => void) | undefined;

  async load(opts: EngineLoadOptions): Promise<void> {
    this.onStatus = opts.onStatus;
    this.onStatus?.({ phase: "mounting", message: "reading the game..." });

    await loadRuffleRuntime();
    if (this.disposed) return;

    const ruffle = window.RufflePlayer.newest();
    const player = ruffle.createPlayer();
    player.style.width = "100%";
    player.style.height = "100%";
    opts.mount.appendChild(player);
    this.player = player;

    const { rom } = opts;
    if (rom.kind === "url") await player.ruffle().load({ url: rom.url });
    else {
      const swf = rom.files.find((f) => f.name === rom.entry);
      if (!swf) throw new Error("the game's main file is missing");
      await player.ruffle().load({
        data: await swf.blob.arrayBuffer(),
        // Flash files its saves under the movie's address, so give each a fixed one
        swfFileName: `${opts.gameKey.slice(0, 16)}.swf`,
      });
    }
    this.onStatus?.({ phase: "running" });
  }

  saveState(): Uint8Array {
    throw new Error("flash has no save states");
  }

  loadState(): void {
    throw new Error("flash has no save states");
  }

  /** Flash saves live in this browser's own storage; Ruffle looks after them */
  readSaves(): null {
    return null;
  }

  async screenshot(): Promise<Blob | null> {
    return null; // ruffle renders into closed shadow DOM
  }

  setVolume(volume: number): void {
    try {
      this.player?.ruffle?.()?.set_volume?.(volume);
      if (this.player) this.player.volume = volume;
    } catch {
      /* best-effort */
    }
  }

  restart(): void {
    /* the player loads the movie again */
  }

  setFastForward(): void {}
  setRewind(): void {}
  setLook(): void {}
  setTyping(): void {}

  setPaused(on: boolean): void {
    try {
      const api = this.player?.ruffle?.();
      if (on) api?.suspend?.();
      else api?.resume?.();
    } catch {
      /* the movie keeps playing under the menu */
    }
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
    return window;
  }

  focus(): void {
    this.player?.focus?.();
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    try {
      this.player?.remove();
    } finally {
      this.player = null;
      this.onStatus?.({ phase: "disposed" });
    }
  }
}
