"use client";

import { SYSTEMS } from "@/config/systems.config";
import type { GameDraft, IntakeFile } from "@/lib/intake/collect";
import { FILES_ONLY } from "@/lib/site";
import { machineFromPath, planReads, stampOf, type FolderFile, type Seen } from "@/lib/folder/plan";

/** The browser's side of the games folder: ask what is new, read only that. */

export interface FolderListing {
  dir: string;
  files: FolderFile[];
  /** something is still being copied in: ask again in a moment */
  copying: boolean;
}

const SEEN = "rk8:folder";
const AT_ONCE = 6;

export async function readFolder(): Promise<FolderListing | null> {
  if (FILES_ONLY) return null;
  try {
    const res = await fetch("/api/folder");
    return res.ok ? ((await res.json()) as FolderListing) : null;
  } catch {
    return null;
  }
}

export const showFolder = () => fetch("/api/folder", { method: "POST" }).then((r) => r.ok, () => false);

export async function fetchFolderFile(path: string): Promise<Blob> {
  const res = await fetch(`/api/folder/file?path=${encodeURIComponent(path)}`);
  if (!res.ok) throw new Error(`${path} is no longer in your games folder. Put it back, or take the game off the shelf`);
  return res.blob();
}

function loadSeen(): Seen {
  try {
    return JSON.parse(localStorage.getItem(SEEN) ?? "{}") as Seen;
  } catch {
    return {};
  }
}
function saveSeen(seen: Seen): void {
  try {
    localStorage.setItem(SEEN, JSON.stringify(seen));
  } catch {
    /* full or private: the folder is read again next time */
  }
}
export const forgetFolder = () => saveSeen({});

/** Reads what is new, batch by batch. A file counts as read once `take` is done
 *  with it, so closing the tab half way loses nothing. */
export async function readNew(
  listing: FolderListing,
  take: (files: IntakeFile[], links: Map<Blob, string>) => Promise<void>,
  onProgress: (done: number, total: number, name: string) => void,
): Promise<void> {
  const known = loadSeen();
  const here = new Set(listing.files.map((f) => f.path));
  const seen: Seen = Object.fromEntries(Object.entries(known).filter(([p]) => here.has(p)));
  const batches = planReads(listing.files, seen);
  const total = batches.reduce((n, b) => n + b.length, 0);
  let done = 0;
  for (const batch of batches) {
    const files: IntakeFile[] = [];
    const links = new Map<Blob, string>();
    const queue = [...batch];
    const read: FolderFile[] = [];
    const worker = async () => {
      for (let f = queue.shift(); f; f = queue.shift()) {
        onProgress(done++, total, f.path.split("/").pop()!);
        try {
          const blob = await fetchFolderFile(f.path);
          files.push({ path: f.path, blob });
          links.set(blob, f.path);
          read.push(f);
        } catch {
          /* moved away meanwhile */
        }
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));
    files.sort((a, b) => a.path.localeCompare(b.path));
    await take(files, links);
    for (const f of read) seen[f.path] = stampOf(f);
    saveSeen(seen);
  }
  if (batches.length === 0) saveSeen(seen);
}

/** a game that fits several machines: see if its folder is named after one */
export function placeByFolder(draft: GameDraft, files: IntakeFile[]): GameDraft {
  if (draft.systemId) return draft;
  const from = files.find((f) => f.path.split("/").pop() === draft.sourceName);
  const systemId = from ? machineFromPath(from.path, SYSTEMS) : null;
  return systemId ? { ...draft, systemId } : draft;
}
