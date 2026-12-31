"use client";

import type { GameFile } from "@/engines/types";
import type { FoundBios, GameDraft } from "@/lib/intake/collect";
import { gameFingerprint } from "@/lib/intake/hash";
import { MAIN_SAVE } from "@/engines/types";
import { fetchFolderFile } from "./folder";
import {
  getBattery,
  idbAll,
  idbGet,
  keysOf,
  putBattery,
  putBios,
  tx,
} from "./idb";

/** The player's own games. All of it lives in this browser and nowhere else. */

export interface ShelfFile {
  name: string;
  size: number;
  /** it stays in the games folder on this computer and is read from there */
  path?: string;
}

export interface ShelfGame {
  /** fingerprint of the game's files; also the key its saves are stored under */
  id: string;
  title: string;
  region: string | null;
  /** null until the player has said which machine it is for */
  systemId: string | null;
  candidates: string[];
  entry: string;
  files: ShelfFile[];
  sourceName: string;
  /** DOS: what starts the game, and what else could */
  program?: string;
  programs?: string[];
  cover?: Blob;
  /** the player chose the cover, so screenshots leave it alone */
  coverChosen?: boolean;
  favorite: boolean;
  addedAt: number;
  lastPlayedAt: number | null;
  playSeconds: number;
  /** too big for this browser's storage: gone when the tab closes */
  temporary?: boolean;
}

export const sizeOf = (g: ShelfGame): number => g.files.reduce((n, f) => n + f.size, 0);

const CHANGED = "rk8:shelf";
export const BIOS_CHANGED = "rk8:bios";
const announce = (what: string) => window.dispatchEvent(new Event(what));

export function onShelfChange(fn: () => void): () => void {
  window.addEventListener(CHANGED, fn);
  return () => window.removeEventListener(CHANGED, fn);
}

/** games that did not fit into storage, playable until the tab closes */
const temporary = new Map<string, { game: ShelfGame; files: GameFile[] }>();

const fileKey = (id: string, name: string) => `${id}/${name}`;

export type AddResult = { game: ShelfGame; outcome: "added" | "exists" | "temporary" };

/** `links`: where each file lives in the games folder, for those that do */
export async function addGame(draft: GameDraft, links?: Map<Blob, string>): Promise<AddResult> {
  const id = await gameFingerprint(draft.files);
  const known = await getGame(id);
  if (known) {
    // taken off a moment ago and now added again: it stays
    putBack(id);
    // the file may have been moved or renamed inside the folder since
    const now = new Map(draft.files.map((f) => [f.name, links?.get(f.blob)]));
    const moved = known.files.some((f) => f.path && now.get(f.name) && now.get(f.name) !== f.path);
    if (!moved) return { game: known, outcome: "exists" };
    const files = known.files.map((f) => (f.path ? { ...f, path: now.get(f.name) ?? f.path } : f));
    return { game: (await updateGame(id, { files })) ?? known, outcome: "exists" };
  }

  const game: ShelfGame = {
    id,
    title: draft.title,
    region: draft.region,
    systemId: draft.systemId,
    candidates: draft.candidates,
    entry: draft.entry,
    files: draft.files.map((f) => {
      const path = links?.get(f.blob);
      return { name: f.name, size: f.blob.size, ...(path && { path }) };
    }),
    sourceName: draft.sourceName,
    program: draft.programs?.[0],
    programs: draft.programs?.length ? draft.programs : undefined,
    cover: draft.cover,
    coverChosen: draft.cover !== undefined,
    favorite: false,
    addedAt: Date.now(),
    lastPlayedAt: null,
    playSeconds: 0,
  };

  let outcome: AddResult["outcome"] = "added";
  try {
    // one transaction: a game is either on the shelf with all its files or not at all
    await tx(["games", "files"], "readwrite", (t) => {
      for (const f of draft.files)
        if (!links?.has(f.blob)) t.objectStore("files").put(f.blob, fileKey(id, f.name));
      t.objectStore("games").put(game, id);
    });
  } catch {
    game.temporary = true;
    temporary.set(id, { game, files: draft.files });
    outcome = "temporary";
  }
  if (draft.battery && !(await getBattery(id).catch(() => undefined))) {
    const data = new Uint8Array(await draft.battery.arrayBuffer());
    await putBattery(id, {
      files: { [MAIN_SAVE]: data },
      updatedAt: Date.now(),
      title: game.title,
    }).catch(() => {});
  }
  announce(CHANGED);
  return { game, outcome };
}

export async function getGame(id: string): Promise<ShelfGame | undefined> {
  return temporary.get(id)?.game ?? (await idbGet<ShelfGame>("games", id).catch(() => undefined));
}

export async function listGames(): Promise<ShelfGame[]> {
  const stored = await idbAll<ShelfGame>("games").catch(() => []);
  return [...[...temporary.values()].map((t) => t.game), ...stored].filter((g) => !leaving.has(g.id));
}

export async function loadFiles(game: ShelfGame): Promise<GameFile[]> {
  const temp = temporary.get(game.id);
  if (temp) return temp.files;
  return Promise.all(
    game.files.map(async ({ name, path }) => {
      if (path) return { name, blob: await fetchFolderFile(path) };
      const blob = await idbGet<Blob>("files", fileKey(game.id, name));
      if (!blob) throw new Error(`${name} is no longer in this browser's storage. Add the game again`);
      return { name, blob };
    }),
  );
}

export async function updateGame(
  id: string,
  patch: Partial<Omit<ShelfGame, "id">>,
): Promise<ShelfGame | undefined> {
  const temp = temporary.get(id);
  if (temp) {
    Object.assign(temp.game, patch);
    announce(CHANGED);
    return temp.game;
  }
  // read and write in one transaction, so two quick edits can't undo each other
  let next: ShelfGame | undefined;
  await tx("games", "readwrite", (t) => {
    const store = t.objectStore("games");
    const read = store.get(id) as IDBRequest<ShelfGame | undefined>;
    read.onsuccess = () => {
      if (!read.result) return;
      next = { ...read.result, ...patch };
      store.put(next, id);
    };
  });
  announce(CHANGED);
  return next;
}

/** a parent set, a missing track, a patch: anything the game needs next to it */
export async function attachFiles(game: ShelfGame, extra: GameFile[]): Promise<void> {
  const names = new Set(extra.map((f) => f.name));
  const files = [
    ...game.files.filter((f) => !names.has(f.name)),
    ...extra.map((f) => ({ name: f.name, size: f.blob.size })),
  ];
  const temp = temporary.get(game.id);
  if (temp) temp.files = [...temp.files.filter((f) => !names.has(f.name)), ...extra];
  else
    await tx("files", "readwrite", (t) => {
      for (const f of extra) t.objectStore("files").put(f.blob, fileKey(game.id, f.name));
    });
  await updateGame(game.id, { files });
}

/** long enough to notice a mistake */
export const UNDO_MS = 9000;
/** games on their way out: gone from the shelf, but nothing of them deleted yet */
const leaving = new Map<string, ReturnType<typeof setTimeout>>();

/** Takes a game off the shelf now and deletes it when nobody has said `putBack`
 *  in time. Closing the page before that keeps the game, never the other way round. */
export function takeOff(id: string, alsoSaves: boolean, wait = UNDO_MS): void {
  clearTimeout(leaving.get(id));
  leaving.set(
    id,
    setTimeout(() => {
      void removeGame(id, alsoSaves).finally(() => leaving.delete(id));
    }, wait),
  );
  announce(CHANGED);
}

export function putBack(id: string): void {
  if (!leaving.has(id)) return;
  clearTimeout(leaving.get(id));
  leaving.delete(id);
  announce(CHANGED);
}

/** Deletes a game for good. Its saves stay unless asked, in case it comes back */
async function removeGame(id: string, alsoSaves: boolean): Promise<void> {
  temporary.delete(id);
  await tx(["games", "files", "saves", "battery"], "readwrite", (t) => {
    t.objectStore("games").delete(id);
    t.objectStore("files").delete(keysOf(id, "/"));
    if (!alsoSaves) return;
    t.objectStore("saves").delete(keysOf(id, ":"));
    t.objectStore("battery").delete(id);
  });
  announce(CHANGED);
}

export async function storeBios(found: FoundBios): Promise<void> {
  await putBios(found.fileName, {
    blob: found.blob,
    verified: found.verified,
    storedAt: Date.now(),
  });
  announce(BIOS_CHANGED);
}

/* ── room on the device ─────────────────────────────────────────────────── */

export interface Room {
  used: number;
  quota: number;
  /** the browser promised not to clear rk8 when the disk fills up */
  persisted: boolean;
}

export async function measureRoom(): Promise<Room | null> {
  try {
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    return { used: usage, quota, persisted: await navigator.storage.persisted() };
  } catch {
    return null;
  }
}

/** Browsers may clear a site's data when space runs low, unless asked not to */
export async function keepStorage(): Promise<boolean> {
  try {
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}
