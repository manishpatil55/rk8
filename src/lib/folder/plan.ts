import type { SystemDef } from "@/config/systems.config";

/** Decides what to read from the games folder. Pure logic, no disk, no network. */

export interface FolderFile {
  /** relative to the games folder, "/" separated */
  path: string;
  size: number;
  mtime: number;
}

/** path -> stamp of every file that has been read already */
export type Seen = Record<string, string>;

export const stampOf = (f: FolderFile): string => `${f.size}:${f.mtime}`;

const dirOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));
const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const SHEET = /\.(cue|ccd|mds|toc|gdi|m3u)$/i;
const PROGRAM = /\.(exe|com)$/i;

/** Files that only make sense together: a disc with its tracks, a DOS game with
 *  its data, a cartridge with its save and its picture. */
function groupFiles(files: FolderFile[]): FolderFile[][] {
  const sheets = new Set(files.filter((f) => SHEET.test(f.path)).map((f) => dirOf(f.path)));
  const programs = new Set(files.filter((f) => PROGRAM.test(f.path)).map((f) => dirOf(f.path)));
  programs.delete("");
  const groups = new Map<string, FolderFile[]>();
  for (const f of files) {
    const dir = dirOf(f.path);
    const parts = dir.split("/");
    const program = parts.map((_, i) => parts.slice(0, i + 1).join("/")).find((d) => programs.has(d));
    const key =
      program !== undefined ? `${program}/`
      : sheets.has(dir) ? `${dir}/`
      : `${dir}/${nameOf(f.path).replace(/\.[^.]+$/, "").toLowerCase()}`;
    const group = groups.get(key);
    if (group) group.push(f);
    else groups.set(key, [f]);
  }
  return [...groups.values()];
}

/** The groups with something new in them, packed into batches that fit in memory.
 *  A group is never split, however big it is. */
export function planReads(files: FolderFile[], seen: Seen, maxBytes = 256 * 1024 * 1024, maxFiles = 200): FolderFile[][] {
  const batches: FolderFile[][] = [];
  let batch: FolderFile[] = [];
  let bytes = 0;
  for (const group of groupFiles(files)) {
    if (group.every((f) => seen[f.path] === stampOf(f))) continue;
    const size = group.reduce((n, f) => n + f.size, 0);
    if (batch.length > 0 && (bytes + size > maxBytes || batch.length + group.length > maxFiles)) {
      batches.push(batch);
      batch = [];
      bytes = 0;
    }
    batch.push(...group);
    bytes += size;
  }
  if (batch.length > 0) batches.push(batch);
  return batches;
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** "Mega Drive/game.bin": the folder says what the file can't */
export function machineFromPath(path: string, systems: readonly SystemDef[]): string | null {
  for (const dir of dirOf(path).split("/").reverse()) {
    const want = plain(dir);
    if (!want) continue;
    const hit = systems.find((s) =>
      [s.id, s.shortName, s.name, ...s.name.split("/")].some((n) => plain(n) === want),
    );
    if (hit) return hit.id;
  }
  return null;
}
