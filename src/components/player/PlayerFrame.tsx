"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { BlobImage } from "@/components/BlobImage";
import { Icon, type IconName } from "@/components/Icon";
import { Check } from "@/components/ui/Check";
import { Decode } from "@/components/ui/Decode";
import { Segments } from "@/components/ui/Glide";
import { HoldButton } from "@/components/ui/HoldButton";
import { liveryVars } from "@/config/liveries";
import { padFor, padInputs } from "@/config/pads";
import { getSystem, missingBios } from "@/config/systems.config";
import { createEngine } from "@/engines";
import {
  NO_CAPABILITIES,
  type EmulationEngine,
  type EngineCapabilities,
  type EngineStatus,
  type GameFile,
  type Look,
  type RomSource,
  type SaveFiles,
} from "@/engines/types";
import {
  deleteSaveState,
  getBattery,
  getBios,
  getSaveState,
  listBiosKeys,
  listSaveSlots,
  putBattery,
  putSaveState,
} from "@/lib/client/idb";
import { download, isBlank, shrink } from "@/lib/client/picture";
import {
  deleteServerSave,
  fetchServerSlots,
  getServerSave,
  putServerSave,
} from "@/lib/client/server-saves";
import { isolate } from "@/lib/client/isolate";
import { BIOS_CHANGED } from "@/lib/client/shelf";
import { ago } from "@/lib/client/words";
import {
  COMMAND_NAMES, commandKeys, keyName, onSettings, readSettings, resolve, type Command,
} from "@/lib/input/bindings";
import { InputHub } from "@/lib/input/hub";
import { setPlaying } from "@/lib/input/spatial";
import { FILES_ONLY } from "@/lib/site";
import { BiosGate } from "./BiosGate";

export interface PlayerFrameProps {
  systemId: string;
  title: string;
  slug: string;
  rom: RomSource;
  /** fingerprint of the game — keys saves identically for local + library play */
  gameKey: string;
  /** library game id; fires the debounced play-count beacon when present */
  gameId?: string;
  /** signed-in on a library game → also sync save states to the server */
  canSync?: boolean;
  /** a picture of the game, now and then while it runs */
  onPicture?: (picture: Blob) => void;
  /** seconds actually played, reported in small steps */
  onPlayed?: (seconds: number) => void;
  /** where leaving goes */
  home?: string;
  /** a box in the page (moderation preview) instead of the whole screen */
  inline?: boolean;
}

interface SlotInfo {
  createdAt: number;
  thumb?: Blob | null;
}

type Toast = { text: string; tone: "info" | "good" | "error"; undo?: () => void } | null;

const TICK_SECONDS = 15;
const SLOTS = [0, 1, 2, 3, 4, 5, 6, 7];
const LOOKS: Record<Look, string> = { sharp: "Sharp", smooth: "Smooth", tv: "Old TV", curved: "Curved TV" };
const LOOK_CHOICES = (Object.keys(LOOKS) as Look[]).map((value) => ({ value, label: LOOKS[value] }));
const prefs = {
  get: (k: string) => {
    try {
      return localStorage.getItem(`rk8:${k}`);
    } catch {
      return null;
    }
  },
  set: (k: string, value: string) => {
    try {
      localStorage.setItem(`rk8:${k}`, value);
    } catch {
      /* private window: the choice lasts for this visit */
    }
  },
};

/**
 * The player: a bar, the picture, and a menu that pauses the game.
 *
 * Progress is kept without being asked: where the machine stopped, and whatever
 * the game saved itself, are written away while playing and when leaving.
 */
export function PlayerFrame(props: PlayerFrameProps) {
  const { systemId, gameKey, gameId, title } = props;
  const system = getSystem(systemId);
  const program = props.rom.kind === "files" ? props.rom.program : undefined;
  const mountRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<EmulationEngine | null>(null);

  const [status, setStatus] = useState<EngineStatus>({
    phase: "mounting",
    message: "starting...",
  });
  const [caps, setCaps] = useState<EngineCapabilities>(NO_CAPABILITIES);
  const [slots, setSlots] = useState<Map<number, SlotInfo>>(new Map());
  const [activeSlot, setActiveSlot] = useState(0);
  const [toast, setToast] = useState<Toast>(null);
  const [biosMissing, setBiosMissing] = useState<string[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [filled, setFilled] = useState(false);
  const [menu, setMenu] = useState(false);
  const [volume, setVolume] = useState(1);
  const [look, setLook] = useState<Look>("sharp");
  const [typing, setTyping] = useState(false);
  const hubRef = useRef<InputHub | null>(null);

  // sync only makes sense for a signed-in user playing a real library game
  const canSync = !!props.canSync && !!gameId;
  const running = status.phase === "running";

  const toastTimer = useRef(0);
  const say = useCallback(
    (text: string, tone: "info" | "good" | "error" = "info", undo?: () => void) => {
      setToast({ text, tone, undo });
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), undo ? 9000 : 2600);
    },
    [],
  );

  /** callbacks the running emulator reaches for; always the latest ones */
  const live = useRef({
    command: (_name: Command, _on: boolean) => {},
    picture: props.onPicture,
    played: props.onPlayed,
  });

  /** set when the next boot should begin at the title screen */
  const freshStart = useRef(false);

  const startOver = useCallback(() => {
    void deleteSaveState(gameKey, "auto");
    setToast(null);
    const engine = engineRef.current;
    if (engine?.id === "ejs") {
      engine.restart();
      engine.focus();
    } else {
      freshStart.current = true;
      setAttempt((n) => n + 1);
    }
  }, [gameKey]);

  /* boot, keep progress, shut down */
  useLayoutEffect(() => {
    if (!system || !mountRef.current) return;
    let cancelled = false;
    let started = false;
    let core: string | undefined;
    let picture: Blob | null = null;
    let lastSaves = "";
    const engine = createEngine(system.engine);
    engineRef.current = engine;
    setStatus({ phase: "mounting", message: "starting..." });
    setBiosMissing(null);
    setCaps(NO_CAPABILITIES);
    setMenu(false);
    setTyping(false);
    let failed = false;
    let hub: InputHub | null = null;
    let stopSettings = () => {};

    const storeSaves = (files: SaveFiles | null) => {
      if (!files || Object.keys(files).length === 0) return;
      const now = digest(files);
      if (now === lastSaves) return;
      lastSaves = now;
      putBattery(gameKey, { files, updatedAt: Date.now(), title }).catch(() => {
        lastSaves = "";
      });
    };
    const keepSaves = (): Promise<void> => {
      if (!started) return Promise.resolve();
      const files = engine.readSaves();
      // when the engine can answer at once, store it before the page is gone
      if (files instanceof Promise) return files.then(storeSaves).catch(() => {});
      storeSaves(files);
      return Promise.resolve();
    };
    const keepState = () => {
      if (!started || !engine.capabilities.saveStates) return;
      try {
        const data = engine.saveState();
        putSaveState(gameKey, "auto", { data, createdAt: Date.now(), title, core, thumb: picture }).catch(
          () => {},
        );
      } catch {
        /* some cores have no states; their in-game saves are kept all the same */
      }
    };
    const takePicture = async () => {
      const shot = await engine.screenshot().catch(() => null);
      if (!shot || cancelled || (await isBlank(shot).catch(() => true))) return;
      picture = await shrink(shot);
      if (!cancelled) live.current.picture?.(picture);
    };

    const boot = async () => {
      if (system.heavy && (await isolate())) return;
      // the player's own BIOS files, plus the shared sets arcade games ask for
      const stored = await listBiosKeys().catch(() => []);
      const missing = missingBios(system, new Set(stored));
      if (missing.length > 0) {
        if (!cancelled) setBiosMissing(missing);
        return;
      }
      const wanted = stored.filter((n) =>
        system.bios?.files.some((f) => f.fileName === n) ||
        (system.manufacturer === "arcade" && /\.(zip|7z)$/i.test(n)),
      );
      const bios: GameFile[] = [];
      for (const name of wanted) {
        const entry = await getBios(name);
        if (entry) bios.push({ name, blob: entry.blob });
      }
      const saves = (await getBattery(gameKey).catch(() => undefined))?.files;
      if (saves) lastSaves = digest(saves);
      if (cancelled) return;

      await engine.load({
        system,
        rom: props.rom,
        mount: mountRef.current!,
        gameKey,
        title,
        bios,
        saves,
        onStatus: (s) => {
          // shutting down after a failure must not replace the reason
          if (cancelled || failed) return;
          if (s.core) core = s.core;
          setStatus(s);
        },
      });
      if (cancelled) return;
      started = true;
      setCaps(engine.capabilities);
      hub = new InputHub(engine.capabilities.pad ? padFor(system.id) : null, readSettings(), {
        input: (player, id, value) => engine.input(player, id, value),
        command: (name, on) => live.current.command(name, on),
      });
      hubRef.current = hub;
      hub.listen(window);
      const inside = engine.keyWindow();
      if (inside && inside !== window) hub.listen(inside);
      stopSettings = onSettings(() => hub?.configure(readSettings()));
      const wantedLook = prefs.get("look") as Look | null;
      if (wantedLook && wantedLook in LOOKS && engine.capabilities.looks) {
        engine.setLook(wantedLook);
        setLook(wantedLook);
      }
      engine.focus();

      const auto = freshStart.current
        ? undefined
        : await getSaveState(gameKey, "auto").catch(() => undefined);
      freshStart.current = false;
      if (auto && !cancelled && engine.capabilities.saveStates && sameCore(auto.core, core)) {
        picture = auto.thumb ?? null;
        engine.loadState(auto.data);
        say("picked up where you left off", "info", startOver);
      }

      // debounced play-count beacon — one per boot, fire-and-forget
      if (gameId && !FILES_ONLY) {
        navigator.sendBeacon?.(`/api/play/${gameId}`) ||
          fetch(`/api/play/${gameId}`, { method: "POST", keepalive: true });
      }
    };
    boot().catch((e) => {
      if (cancelled) return;
      failed = true;
      void engine.dispose();
      setStatus({ phase: "error", message: e instanceof Error ? e.message : "boot failed" });
    });

    let ticks = 0;
    const timer = window.setInterval(() => {
      if (!started || document.visibilityState !== "visible") return;
      ticks++;
      live.current.played?.(TICK_SECONDS);
      if (ticks % 2 === 0) void keepSaves();
      // big machines take a noticeable moment to freeze, so do it less often
      if (ticks % (system.heavy ? 12 : 4) === 0) keepState();
      if (ticks === 1 || ticks % 4 === 0) void takePicture();
    }, TICK_SECONDS * 1000);

    const leaving = () => {
      if (document.visibilityState !== "hidden") return;
      keepState();
      void keepSaves();
    };
    document.addEventListener("visibilitychange", leaving);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", leaving);
      stopSettings();
      hub?.dispose();
      hubRef.current = null;
      // runs before React removes the emulator from the page, so it can still answer
      keepState();
      void keepSaves().finally(() => engine.dispose());
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [systemId, gameKey, program, attempt]);

  /* a missing BIOS file just arrived: try again */
  useEffect(() => {
    if (!biosMissing) return;
    const retry = () => setAttempt((n) => n + 1);
    window.addEventListener(BIOS_CHANGED, retry);
    return () => window.removeEventListener(BIOS_CHANGED, retry);
  }, [biosMissing]);

  /* occupied slots — union of the local IndexedDB vault and (if signed in) the
     server, so cross-device saves show up on a fresh browser */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const merged = new Map<number, SlotInfo>();
      const local = await listSaveSlots(gameKey).catch(() => new Map());
      for (const [k, v] of local) merged.set(k, { createdAt: v.createdAt, thumb: v.thumb });
      if (canSync && gameId) {
        try {
          for (const s of await fetchServerSlots(gameId)) {
            const cur = merged.get(s.slot);
            // keep the freshest timestamp across local/server
            if (!cur || s.createdAt > cur.createdAt)
              merged.set(s.slot, { createdAt: s.createdAt, thumb: cur?.thumb });
          }
        } catch {
          /* offline / server hiccup — local slots still show */
        }
      }
      if (!cancelled) setSlots(merged);
    })();
    return () => {
      cancelled = true;
    };
  }, [gameKey, gameId, canSync]);

  /* controller toast */
  useEffect(() => {
    const plugged = () => say("controller connected");
    const gone = () => say("controller disconnected");
    window.addEventListener("gamepadconnected", plugged);
    window.addEventListener("gamepaddisconnected", gone);
    return () => {
      window.removeEventListener("gamepadconnected", plugged);
      window.removeEventListener("gamepaddisconnected", gone);
    };
  }, [say]);

  /* a controller doesn't count as activity, so the screen would go dark */
  useEffect(() => {
    if (!running) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const hold = async () => {
      if (document.visibilityState !== "visible") return;
      lock = (await navigator.wakeLock?.request("screen").catch(() => null)) ?? null;
      if (done) void lock?.release();
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, [running]);

  const doSave = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || !running) return;
    try {
      const data = engine.saveState();
      const now = Date.now();
      const shot = await engine.screenshot().catch(() => null);
      const thumb = shot ? await shrink(shot, 320).catch(() => null) : null;
      // local vault always (offline + anonymous)
      await putSaveState(gameKey, activeSlot, { data, createdAt: now, title, core: status.core, thumb });
      setSlots((m) => new Map(m).set(activeSlot, { createdAt: now, thumb }));
      // server sync (best-effort) with a thumbnail for the slot
      if (canSync && gameId) {
        try {
          await putServerSave(gameId, activeSlot, data, shot);
          return say(`saved in slot ${activeSlot + 1}, and to your account`, "good");
        } catch {
          return say(`saved in slot ${activeSlot + 1}, on this device only`, "good");
        }
      }
      say(`saved in slot ${activeSlot + 1}`, "good");
    } catch (e) {
      say(e instanceof Error ? e.message : "save failed", "error");
    }
  }, [activeSlot, canSync, gameId, gameKey, running, say, status.core, title]);

  const doLoad = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || !running) return;
    try {
      // prefer the local copy; fall back to the server (fresh device / cleared cache)
      const local = await getSaveState(gameKey, activeSlot);
      if (local && !sameCore(local.core, status.core))
        return say(`slot ${activeSlot + 1} was made with another emulator (${local.core})`, "error");
      let data = local?.data ?? null;
      let fromServer = false;
      if (!data && canSync && gameId) {
        data = await getServerSave(gameId, activeSlot);
        fromServer = !!data;
      }
      if (!data) return say(`slot ${activeSlot + 1} is empty`, "error");
      engine.loadState(data);
      // warm the local vault so a server-sourced state is offline-available next time
      if (fromServer)
        await putSaveState(gameKey, activeSlot, { data, createdAt: Date.now(), title });
      say(`back to slot ${activeSlot + 1}`);
    } catch (e) {
      say(e instanceof Error ? e.message : "load failed", "error");
    }
  }, [activeSlot, canSync, gameId, gameKey, running, say, status.core, title]);

  const doDelete = useCallback(async () => {
    await deleteSaveState(gameKey, activeSlot);
    if (canSync && gameId) await deleteServerSave(gameId, activeSlot).catch(() => {});
    setSlots((m) => {
      const n = new Map(m);
      n.delete(activeSlot);
      return n;
    });
    say(`slot ${activeSlot + 1} is empty again`);
  }, [activeSlot, canSync, gameId, gameKey, say]);

  const doScreenshot = useCallback(async () => {
    const blob = await engineRef.current?.screenshot();
    if (!blob) return say("this machine can't take pictures", "error");
    download(blob, `${props.slug}-${Date.now()}.png`);
    say("picture saved to your downloads", "good");
  }, [props.slug, say]);

  /** iPhones have no fullscreen for pages, so fill the window there instead */
  const doFullscreen = useCallback(() => {
    const frame = frameRef.current;
    const ask = frame?.requestFullscreen?.();
    if (ask) ask.catch(() => setFilled(true));
    else setFilled(true);
    engineRef.current?.focus();
  }, []);

  const openMenu = useCallback((open: boolean) => {
    const engine = engineRef.current;
    hubRef.current?.setLive(!open);
    engine?.setPaused(open);
    setMenu(open);
    if (!open) engine?.focus();
  }, []);

  /* while a game runs the controller belongs to it, not to the page */
  useEffect(() => {
    setPlaying(running && !menu);
    return () => setPlaying(false);
  }, [running, menu]);

  useEffect(() => {
    live.current = {
      picture: props.onPicture,
      played: props.onPlayed,
      command: (name, on) => {
        const engine = engineRef.current;
        if (name === "fast") return engine?.setFastForward(on);
        if (name === "rewind") return engine?.setRewind(on);
        if (!on) return;
        if (name === "menu") openMenu(!menu);
        else if (name === "save") void doSave();
        else if (name === "load") void doLoad();
        else {
          const next = (activeSlot + 1) % SLOTS.length;
          setActiveSlot(next);
          say(`slot ${next + 1}`);
        }
      },
    };
  });

  if (!system) return <p className="p-6 text-stop">RK8 has no machine for this game.</p>;

  const changeVolume = (v: number) => {
    setVolume(v);
    engineRef.current?.setVolume(v);
  };
  const changeLook = (next: Look) => {
    setLook(next);
    prefs.set("look", next);
    engineRef.current?.setLook(next);
  };
  const changeTyping = () => {
    const next = !typing;
    setTyping(next);
    if (hubRef.current) hubRef.current.typing = next;
    engineRef.current?.setTyping(next);
    openMenu(false);
    say(next ? "keyboard goes to the machine, Shift + Esc for the menu" : "keyboard is the joystick again");
  };
  const stopped = !!biosMissing || status.phase === "error";

  return (
    <div
      ref={frameRef}
      className={`flex flex-col bg-black ${
        filled ? "fixed inset-0 z-[80]" : props.inline ? "relative aspect-[4/3] w-full" : "relative h-dvh w-full"
      }`}
    >
      <div
        className="flex h-14 shrink-0 items-center gap-1 bg-[var(--shell)] px-2 text-[var(--shell-ink)] [:fullscreen>&]:hidden"
        style={liveryVars(system.id)}
      >
        {!props.inline && (
          <Link href={props.home ?? "/"} className="flex h-11 items-center gap-1 px-2 font-semibold">
            <Icon name="back" /> Leave
          </Link>
        )}
        <p className="min-w-0 flex-1 truncate px-2 font-semibold">{title}</p>
        {caps.saveStates && (
          <>
            <BarButton icon="save" label="Save here" onClick={() => void doSave().then(() => engineRef.current?.focus())} />
            <BarButton icon="load" label="Go back to the save" onClick={() => void doLoad().then(() => engineRef.current?.focus())} />
          </>
        )}
        <BarButton icon={volume ? "sound" : "mute"} label={volume ? "Mute" : "Sound on"} onClick={() => { changeVolume(volume ? 0 : 1); engineRef.current?.focus(); }} />
        {!props.inline && <BarButton icon="full" label="Full screen" onClick={filled ? () => setFilled(false) : doFullscreen} />}
        <BarButton icon="menu" label="Menu" onClick={() => openMenu(!menu)} disabled={!running} />
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div ref={mountRef} className={`h-full w-full ${running ? "rk8-tune-in" : ""} ${stopped ? "hidden" : ""}`} />
        {biosMissing ? (
          <BiosGate system={system} missing={biosMissing} />
        ) : status.phase === "error" ? (
          <div className="lit absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center" style={{ "--wall": "var(--color-signal)" } as React.CSSProperties}>
            <h1 className="text-3xl">This game didn&apos;t start</h1>
            <p className="max-w-md">{status.message}</p>
            {system.romsetSensitive && (
              <p className="max-w-md">
                Arcade sets are made for one emulator version. Try the other arcade machine in this game&apos;s settings.
              </p>
            )}
            <button type="button" className="rk8-btn-primary" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          </div>
        ) : (
          !running && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black">
              <p className="osd px-6 text-center text-xl" role="status"><Decode text={status.message ?? "starting..."} /></p>
            </div>
          )
        )}

        {toast && (
          <p
            role="status"
            className={`osd absolute left-4 ${menu ? "bottom-4" : "top-4"} z-40 flex max-w-[calc(100%-2rem)] items-center gap-3 rounded-lg bg-black px-3.5 py-2 text-lg ${toast.tone === "error" ? "text-stop" : ""}`}
          >
            {toast.tone === "good" && <Check key={toast.text} />}
            {toast.text}
            {toast.undo && (
              <button type="button" className="underline underline-offset-4" onClick={toast.undo}>
                start over
              </button>
            )}
          </p>
        )}

        {menu && (
          <div className="rk8-arrive absolute inset-0 z-30 overflow-y-auto bg-bg" data-nav-scope role="dialog" aria-label="Game menu">
            <div className="mx-auto grid max-w-5xl gap-10 p-6 md:grid-cols-[16rem_1fr] md:p-10">
              <div className="flex flex-col gap-3">
                <h2 className="mb-3 text-3xl">Paused</h2>
                <button type="button" autoFocus data-nav-first data-nav-back className="rk8-btn-primary" onClick={() => openMenu(false)}>
                  Keep playing
                </button>
                {caps.keyboard && (
                  <button type="button" className="rk8-btn-ghost" onClick={changeTyping}>
                    {typing ? "Use keys as joystick" : "Type on its keyboard"}
                  </button>
                )}
                {caps.screenshots && (
                  <button type="button" className="rk8-btn-ghost" onClick={() => void doScreenshot()}>
                    Take a picture
                  </button>
                )}
                <button type="button" className="rk8-btn-ghost" onClick={() => { openMenu(false); startOver(); }}>
                  Start over
                </button>
                {!props.inline && (
                  <Link href={props.home ?? "/"} className="rk8-btn-ghost">
                    Leave the game
                  </Link>
                )}
                <label className="mt-4 flex flex-col gap-2 font-semibold">
                  Sound
                  <input type="range" min="0" max="1" step="0.05" value={volume} onChange={(e) => changeVolume(Number(e.target.value))} className="h-6" />
                </label>
              </div>
              <div className="flex min-w-0 flex-col gap-9">
                {caps.saveStates ? (
                  <section>
                    <h3 className="mb-3 text-lg font-bold">Saves</h3>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {SLOTS.map((i) => {
                        const slot = slots.get(i);
                        return (
                          <button
                            key={i} type="button" aria-pressed={i === activeSlot} onClick={() => setActiveSlot(i)}
                            className={`overflow-hidden rounded-lg bg-surface-2 text-left ${i === activeSlot ? "ring-4 ring-coin" : ""}`}
                          >
                            <span className="block aspect-[4/3] bg-black">
                              {slot?.thumb && <BlobImage blob={slot.thumb} alt="" className="h-full w-full object-contain" pixelated />}
                            </span>
                            <span className="flex justify-between gap-2 whitespace-nowrap px-2.5 py-2 text-sm">
                              <b>{i + 1}</b> <span className={slot ? "" : "text-dim"}>{slot ? ago(slot.createdAt) : "Empty"}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button type="button" className="rk8-btn-ghost" onClick={() => void doSave()}>Save here</button>
                      <button type="button" className="rk8-btn-ghost" disabled={!slots.has(activeSlot)} onClick={() => { openMenu(false); void doLoad(); }}>Go back to this save</button>
                      <HoldButton label="Hold to delete" disabled={!slots.has(activeSlot)} onHold={() => void doDelete()} />
                    </div>
                  </section>
                ) : (
                  <p className="text-dim">Save inside the game itself. RK8 keeps what it writes.</p>
                )}
                {caps.looks && (
                  <section>
                    <h3 className="mb-3 text-lg font-bold">Picture</h3>
                    <Segments options={LOOK_CHOICES} value={look} onChange={changeLook} label="Picture" />
                  </section>
                )}
                <Keys systemId={system.id} pad={caps.pad} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function BarButton({ icon, label, onClick, disabled }: { icon: IconName; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} disabled={disabled} className="grid h-11 w-11 place-items-center rounded-md hover:bg-black/15 disabled:opacity-40">
      <Icon name={icon} />
    </button>
  );
}

/** which key is which button, for this machine */
function Keys({ systemId, pad }: { systemId: string; pad: boolean }) {
  const def = pad ? padFor(systemId) : null;
  if (!def) return <p className="text-dim">This machine reads your keyboard and mouse directly. Shift + Esc opens this menu.</p>;
  const settings = readSettings();
  const { keys } = resolve(def, settings.pads[def.id], 0);
  const commands = Object.entries(commandKeys(settings)) as [Command, string | null][];
  const rows: [string, string][] = [
    ...padInputs(def).filter((i) => keys[i.id]).map((i): [string, string] => [i.name, keyName(keys[i.id])]),
    ...commands.map(([name, code]): [string, string] => [COMMAND_NAMES[name], keyName(code)]),
  ];
  return (
    <section>
      <h3 className="mb-3 text-lg font-bold">Keys</h3>
      <dl className="grid gap-x-10 gap-y-2 sm:grid-cols-2">
        {rows.map(([name, key]) => (
          <div key={name} className="flex items-center justify-between gap-4">
            <dt>{name}</dt>
            <dd className="rounded-md bg-white px-2.5 py-1 text-sm font-bold text-ink">{key}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** a state without a core name predates them and came from the usual core */
const sameCore = (a: string | undefined, b: string | undefined) => !a || !b || a === b;

/** cheap "did anything change" check, so an idle game never rewrites its save */
function digest(files: SaveFiles): string {
  return Object.keys(files)
    .sort()
    .map((path) => {
      const data = files[path]!;
      let h = 0x811c9dc5;
      for (let i = 0; i < data.length; i++) h = Math.imul(h ^ data[i]!, 0x01000193);
      return `${path}:${data.length}:${h >>> 0}`;
    })
    .join("|");
}
