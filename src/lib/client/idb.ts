"use client";

import type { SaveFiles } from "@/engines/types";

/**
 * Tiny promise wrapper over IndexedDB — RK8's client-side vault. Everything a
 * player brings stays in here, on their own device.
 *
 *   saves   : save states keyed `${gameKey}:${slot}`, plus `${gameKey}:auto`
 *             for "carry on where I stopped"
 *   battery : what the game itself saved (memory cards, DOS files), by gameKey
 *   games   : the shelf: one record per game, by fingerprint
 *   files   : the game files, keyed `${gameId}/${fileName}`. Apart from the
 *             records, so listing the shelf never touches a 700 MB disc
 *   bios    : user-supplied BIOS files keyed by the name cores expect
 */

const DB_NAME = "rk8";
const DB_VERSION = 2;
const STORES = ["saves", "bios", "games", "files", "battery"] as const;
export type StoreName = (typeof STORES)[number];

export interface SavedState {
  data: Uint8Array;
  createdAt: number;
  title: string;
  /** states only load in the core that made them */
  core?: string;
  thumb?: Blob | null;
}

export interface SavedBattery {
  files: SaveFiles;
  updatedAt: number;
  title: string;
}

export interface StoredBios {
  blob: Blob;
  /** matched a known-good fingerprint */
  verified: boolean;
  storedAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES)
          if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
      };
      req.onsuccess = () => {
        const db = req.result;
        // a newer rk8 in another tab must be able to upgrade the database
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        reject(req.error);
      };
    });
  }
  return dbPromise;
}

/** Runs one transaction and resolves once it is safely on disk. */
export async function tx<T>(
  stores: StoreName | StoreName[],
  mode: IDBTransactionMode,
  fn: (t: IDBTransaction) => IDBRequest<T> | void,
): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(stores, mode);
    const req = fn(t);
    t.oncomplete = () => resolve(req ? req.result : (undefined as T));
    t.onerror = t.onabort = () => reject(t.error ?? req?.error);
  });
}

export const idbGet = <T>(store: StoreName, key: string): Promise<T | undefined> =>
  tx(store, "readonly", (t) => t.objectStore(store).get(key));
export const idbPut = (store: StoreName, key: string, value: unknown): Promise<void> =>
  tx<void>(store, "readwrite", (t) => void t.objectStore(store).put(value, key));
export const idbDelete = (store: StoreName, key: string): Promise<void> =>
  tx(store, "readwrite", (t) => t.objectStore(store).delete(key));
export const idbKeys = (store: StoreName): Promise<string[]> =>
  tx(store, "readonly", (t) => t.objectStore(store).getAllKeys() as IDBRequest<string[]>);
export const idbAll = <T>(store: StoreName): Promise<T[]> =>
  tx(store, "readonly", (t) => t.objectStore(store).getAll() as IDBRequest<T[]>);

/** every key that belongs to one game: "abc:0" … "abc:auto", "abc/disc1.bin" … */
export const keysOf = (gameKey: string, sep: ":" | "/"): IDBKeyRange =>
  IDBKeyRange.bound(`${gameKey}${sep}`, `${gameKey}${sep}\uffff`);

/* ── save states ────────────────────────────────────────────────────────── */

export type Slot = number | "auto";
export const saveKey = (gameKey: string, slot: Slot) => `${gameKey}:${slot}`;

export const putSaveState = (gameKey: string, slot: Slot, state: SavedState) =>
  idbPut("saves", saveKey(gameKey, slot), state);
export const getSaveState = (gameKey: string, slot: Slot) =>
  idbGet<SavedState>("saves", saveKey(gameKey, slot));
export const deleteSaveState = (gameKey: string, slot: Slot) =>
  idbDelete("saves", saveKey(gameKey, slot));

/** which of the 10 slots are occupied for a game */
export async function listSaveSlots(gameKey: string): Promise<Map<number, SavedState>> {
  const out = new Map<number, SavedState>();
  await Promise.all(
    Array.from({ length: 10 }, async (_, slot) => {
      const v = await getSaveState(gameKey, slot);
      if (v) out.set(slot, v);
    }),
  );
  return out;
}

/* ── in-game saves ──────────────────────────────────────────────────────── */

export const putBattery = (gameKey: string, saved: SavedBattery) =>
  idbPut("battery", gameKey, saved);
export const getBattery = (gameKey: string) => idbGet<SavedBattery>("battery", gameKey);

/* ── bios vault ─────────────────────────────────────────────────────────── */

export const putBios = (fileName: string, entry: StoredBios) => idbPut("bios", fileName, entry);
export const getBios = (fileName: string) => idbGet<StoredBios>("bios", fileName);
export const deleteBios = (fileName: string) => idbDelete("bios", fileName);
export const listBiosKeys = () => idbKeys("bios");
