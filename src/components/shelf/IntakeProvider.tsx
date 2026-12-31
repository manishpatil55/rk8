"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Decode } from "@/components/ui/Decode";
import { getSystem, SYSTEMS } from "@/config/systems.config";
import type { IntakeFile } from "@/lib/intake/collect";
import { filesFromDrop, filesFromInput } from "@/lib/client/picked";
import { forgetFolder, placeByFolder, readFolder, readNew } from "@/lib/client/folder";
import { addGame, putBack, storeBios, takeOff, UNDO_MS, updateGame, type AddResult, type ShelfGame } from "@/lib/client/shelf";

/**
 * The front door for a player's own files. Lives in the root layout, so files
 * can be dropped anywhere on the site, and the work survives a page change.
 */

export interface IntakeReport {
  results: AddResult[];
  bios: { label: string; verified: boolean }[];
  rejected: { name: string; reason: string }[];
  ignored: number;
}

const emptyReport = (): IntakeReport => ({ results: [], bios: [], rejected: [], ignored: 0 });
type Busy = { done: number; total: number; name: string };

/** recognise the files and put them away: games on the shelf, BIOS files in their place */
async function putAway(
  files: IntakeFile[],
  into: IntakeReport,
  onProgress: (b: Busy) => void,
  links?: Map<Blob, string>,
): Promise<void> {
  // the recogniser and its unpackers load only when somebody adds a file
  const { collect } = await import("@/lib/intake/collect");
  const found = await collect(files, {
    onProgress: (done, total, name) => onProgress({ done, total, name }),
  });
  into.rejected.push(...found.rejected);
  into.ignored += found.ignored;
  for (const b of found.bios) {
    try {
      await storeBios(b);
      into.bios.push({ label: b.label, verified: b.verified });
    } catch {
      into.rejected.push({ name: b.fileName, reason: "could not be stored in this browser" });
    }
  }
  for (const [i, draft] of found.games.entries()) {
    onProgress({ done: i, total: found.games.length, name: draft.title });
    into.results.push(await addGame(links ? placeByFolder(draft, files) : draft, links));
  }
}

interface IntakeApi {
  /** the games folder on this computer; null where there is none, undefined until that is known */
  folder: { dir: string; count: number } | null | undefined;
  /** look for new files in it; `again` reads every file once more */
  readGamesFolder: (again?: boolean) => Promise<void>;
  busy: Busy | null;
  report: IntakeReport | null;
  /** `stay` keeps the player on this page instead of opening the game */
  add: (files: IntakeFile[], opts?: { stay?: boolean }) => Promise<IntakeReport | null>;
  pickFiles: () => void;
  pickFolder: () => void;
  dismiss: () => void;
  setMachine: (gameId: string, systemId: string) => Promise<void>;
  /** take a game off the shelf, with a few seconds to change one's mind */
  remove: (game: ShelfGame, alsoSaves: boolean) => void;
}

const Ctx = createContext<IntakeApi | null>(null);

export function useIntake(): IntakeApi {
  const api = useContext(Ctx);
  if (!api) throw new Error("useIntake needs IntakeProvider");
  return api;
}

export const playHref = (gameId: string) => `/local/play?g=${gameId}`;

export function IntakeProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [busy, setBusy] = useState<IntakeApi["busy"]>(null);
  const [report, setReport] = useState<IntakeReport | null>(null);
  const [hover, setHover] = useState(false);
  const working = useRef(false);
  const filesRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);

  const add = useCallback<IntakeApi["add"]>(
    async (files, opts) => {
      if (files.length === 0) return null;
      // the games folder may be being read just now: wait for it, don't drop these
      while (working.current) await new Promise((r) => window.setTimeout(r, 200));
      working.current = true;
      setReport(null);
      setBusy({ done: 0, total: files.length, name: "" });
      const next = emptyReport();
      try {
        await putAway(files, next, setBusy);
      } catch {
        next.rejected.push({ name: "these files", reason: "could not be read" });
      } finally {
        working.current = false;
        setBusy(null);
      }
      setReport(next);
      if (opts?.stay) return next;
      const [only] = next.results;
      const straightIn =
        next.results.length === 1 && next.rejected.length === 0 && only!.game.systemId !== null;
      if (straightIn) router.push(playHref(only!.game.id));
      else if (next.results.length > 0 || next.rejected.length > 0) router.push("/");
      return next;
    },
    [router],
  );

  /* the games folder: looked at on arrival and whenever the player comes back
     from the Finder, never while a game is running */
  const [folder, setFolder] = useState<IntakeApi["folder"]>();
  const noFolder = useRef(false);
  const readGamesFolder = useCallback<IntakeApi["readGamesFolder"]>(async (again) => {
    if (working.current || noFolder.current) return;
    working.current = true;
    const next = emptyReport();
    let copying = false;
    try {
      const listing = await readFolder();
      if (!listing) {
        noFolder.current = true;
        setFolder(null);
        return;
      }
      copying = listing.copying;
      setFolder({ dir: listing.dir, count: listing.files.length });
      if (again) forgetFolder();
      await readNew(
        listing,
        (files, links) => putAway(files, next, setBusy, links),
        (done, total, name) => setBusy({ done, total, name }),
      );
    } catch {
      next.rejected.push({ name: "your games folder", reason: "could not be read to the end" });
    } finally {
      working.current = false;
      setBusy(null);
    }
    if (next.results.length + next.bios.length + next.rejected.length > 0) setReport(next);
    if (copying) window.setTimeout(() => void readGamesFolder(), 3000);
  }, []);

  const playing = /\/play(\/|$)/.test(usePathname());
  useEffect(() => {
    if (playing) return;
    const look = () => {
      if (document.visibilityState === "visible") void readGamesFolder();
    };
    look();
    window.addEventListener("focus", look);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.removeEventListener("focus", look);
      document.removeEventListener("visibilitychange", look);
    };
  }, [playing, readGamesFolder]);

  const setMachine = useCallback(async (gameId: string, systemId: string) => {
    const game = await updateGame(gameId, { systemId });
    if (!game) return;
    setReport(
      (r) =>
        r && {
          ...r,
          results: r.results.map((x) => (x.game.id === gameId ? { ...x, game } : x)),
        },
    );
  }, []);

  const [removed, setRemoved] = useState<ShelfGame | null>(null);
  const remove = useCallback((game: ShelfGame, alsoSaves: boolean) => {
    takeOff(game.id, alsoSaves);
    setRemoved(game);
  }, []);
  useEffect(() => {
    if (!removed) return;
    const t = window.setTimeout(() => setRemoved(null), UNDO_MS - 300);
    return () => window.clearTimeout(t);
  }, [removed]);

  /* files dropped anywhere on the page */
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    // upload forms keep their own drop fields
    const elsewhere = (e: DragEvent) =>
      e.target instanceof Element && e.target.closest("[data-own-drop], input[type=file]");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      if (!elsewhere(e)) setHover(true);
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setHover(false);
    };
    const over = (e: DragEvent) => {
      if (hasFiles(e) && !elsewhere(e)) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      depth = 0;
      setHover(false);
      if (!hasFiles(e) || elsewhere(e)) return;
      e.preventDefault();
      void filesFromDrop(e.dataTransfer!).then((f) => add(f));
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [add]);

  /* installed app: "open with rk8" from the file manager */
  useEffect(() => {
    const queue = (window as any).launchQueue;
    queue?.setConsumer?.(async (params: { files?: FileSystemFileHandle[] }) => {
      const files = await Promise.all((params.files ?? []).map((h) => h.getFile()));
      if (files.length > 0) void add(filesFromInput(files));
    });
  }, [add]);

  const api = useMemo<IntakeApi>(
    () => ({
      busy,
      report,
      add,
      pickFiles: () => filesRef.current?.click(),
      pickFolder: () => folderRef.current?.click(),
      dismiss: () => setReport(null),
      setMachine,
      remove,
      folder,
      readGamesFolder,
    }),
    [busy, report, add, setMachine, remove, folder, readGamesFolder],
  );

  const onPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = filesFromInput(e.target.files ?? []);
    e.target.value = "";
    void add(files);
  };

  return (
    <Ctx.Provider value={api}>
      {children}
      <input ref={filesRef} type="file" multiple hidden aria-hidden tabIndex={-1} onChange={onPicked} />
      <input
        ref={folderRef}
        type="file"
        multiple
        hidden
        aria-hidden
        tabIndex={-1}
        onChange={onPicked}
        {...{ webkitdirectory: "" }}
      />
      {hover && (
        <div aria-hidden className="lit pointer-events-none fixed inset-0 z-[95] grid place-items-center p-6"
          style={{ "--wall": "var(--color-signal)" } as React.CSSProperties}>
          <div className="text-center">
            <p className="font-display text-[clamp(2.4rem,7vw,5rem)] leading-tight">Let go to put it in</p>
            <p className="osd mt-4 text-xl"><Decode text="games, discs, zips, folders, BIOS files" /></p>
          </div>
        </div>
      )}
      {removed && (
        <div
          key={removed.id} role="status"
          className="rk8-arrive fixed bottom-24 left-4 right-4 z-[70] flex items-center gap-4 rounded-xl bg-white py-2.5 pl-5 pr-2.5 text-ink md:bottom-6 md:left-8 md:right-auto md:max-w-lg"
        >
          <p className="min-w-0 flex-1 font-semibold">
            <span className="line-clamp-2">{removed.title} is off your shelf.</span>
          </p>
          <button
            type="button" className="rk8-btn-primary"
            onClick={() => {
              putBack(removed.id);
              setRemoved(null);
            }}
          >
            Undo
          </button>
        </div>
      )}
      {busy && (
        <p
          role="status"
          className="osd fixed bottom-24 left-4 z-[70] max-w-[calc(100vw-2rem)] truncate rounded-lg bg-black px-4 py-2.5 text-lg md:bottom-6"
        >
          {busyText(busy)}
        </p>
      )}
    </Ctx.Provider>
  );
}

export function busyText(busy: NonNullable<IntakeApi["busy"]>): string {
  const count = busy.total > 1 ? ` ${Math.min(busy.done + 1, busy.total)} of ${busy.total}` : "";
  return `reading${count}${busy.name ? `: ${busy.name}` : ""}`;
}

/** machines a game could belong to, best guesses first, then everything else */
export function machineChoices(candidates: string[]) {
  const likely = candidates.flatMap((id) => getSystem(id) ?? []);
  return { likely, rest: SYSTEMS.filter((s) => !candidates.includes(s.id)) };
}
