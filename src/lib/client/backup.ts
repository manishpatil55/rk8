"use client";

import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";
import {
  getBattery,
  idbGet,
  idbKeys,
  putBattery,
  putSaveState,
  type SavedBattery,
  type SavedState,
  type Slot,
} from "./idb";

/** All progress in one zip: every save state and every in-game save. Game files
 *  and BIOS files are left out, so the backup stays small and holds only what
 *  the player made themselves. */

const FORMAT = "rk8-saves";

interface Manifest {
  format: typeof FORMAT;
  version: 1;
  states: { gameKey: string; slot: Slot; title: string; core?: string; createdAt: number; file: string }[];
  battery: { gameKey: string; title: string; updatedAt: number; files: { path: string; file: string }[] }[];
}

export async function exportSaves(): Promise<{ blob: Blob; games: number } | null> {
  const zip: Zippable = {};
  const manifest: Manifest = { format: FORMAT, version: 1, states: [], battery: [] };
  for (const key of await idbKeys("saves")) {
    const s = await idbGet<SavedState>("saves", key);
    const [gameKey, slot] = key.split(":") as [string, string];
    if (!s) continue;
    const file = `states/${gameKey.slice(0, 16)}-${slot}.state`;
    zip[file] = s.data;
    manifest.states.push({
      gameKey,
      slot: slot === "auto" ? "auto" : Number(slot),
      title: s.title,
      core: s.core,
      createdAt: s.createdAt,
      file,
    });
  }
  for (const gameKey of await idbKeys("battery")) {
    const b = await idbGet<SavedBattery>("battery", gameKey);
    if (!b) continue;
    const files = Object.entries(b.files).map(([path, data], i) => {
      const file = `saves/${gameKey.slice(0, 16)}/${i}`;
      zip[file] = data;
      return { path, file };
    });
    manifest.battery.push({ gameKey, title: b.title, updatedAt: b.updatedAt, files });
  }
  const games = new Set([...manifest.states, ...manifest.battery].map((x) => x.gameKey)).size;
  if (games === 0) return null;
  zip["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));
  return {
    blob: new Blob([zipSync(zip, { level: 6 }) as Uint8Array<ArrayBuffer>], { type: "application/zip" }),
    games,
  };
}

/** Puts a backup back. Where both sides have a save, the newer one stays. */
export async function importSaves(blob: Blob): Promise<{ restored: number; kept: number }> {
  let entries: Record<string, Uint8Array>;
  let manifest: Manifest;
  try {
    entries = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    manifest = JSON.parse(strFromU8(entries["manifest.json"]!));
    if (manifest.format !== FORMAT) throw new Error();
  } catch {
    throw new Error("that isn't an rk8 save backup");
  }
  let restored = 0;
  let kept = 0;
  for (const s of manifest.states) {
    const data = entries[s.file];
    if (!data) continue;
    const mine = await idbGet<SavedState>("saves", `${s.gameKey}:${s.slot}`);
    if (mine && mine.createdAt >= s.createdAt) {
      kept++;
      continue;
    }
    await putSaveState(s.gameKey, s.slot, {
      data,
      createdAt: s.createdAt,
      title: s.title,
      core: s.core,
    });
    restored++;
  }
  for (const b of manifest.battery) {
    const mine = await getBattery(b.gameKey);
    if (mine && mine.updatedAt >= b.updatedAt) {
      kept++;
      continue;
    }
    await putBattery(b.gameKey, {
      files: Object.fromEntries(b.files.flatMap((f) => (entries[f.file] ? [[f.path, entries[f.file]!]] : []))),
      updatedAt: b.updatedAt,
      title: b.title,
    });
    restored++;
  }
  return { restored, kept };
}
