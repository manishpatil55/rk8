import { mkdir, readdir, realpath, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { FolderFile } from "./plan";

/**
 * The games folder on the computer rk8 runs on. Whatever its owner puts in
 * there shows up on the shelf. It is for the person at that computer only: the
 * requests must come from it, and a production build needs the folder named.
 */

const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);
/** a file that changed this recently may still be copying */
const SETTLE_MS = 2500;
const MAX_FILES = 20_000;

const README = `Put your games in this folder and rk8 adds them to your shelf.

Cartridge dumps, discs, arcade sets, zips and BIOS files all work, in any
folders you like. If rk8 can't tell which machine a file is for, a folder named
after the machine tells it, for example "Mega Drive".
`;

/** null = switched off here, or somebody else is asking */
export function gamesDir(req: Request): string | null {
  const named = process.env.RK8_GAMES_DIR;
  if (named === "off" || (!named && process.env.NODE_ENV === "production")) return null;
  const host = (req.headers.get("host") ?? "").replace(/:\d+$/, "").toLowerCase();
  if (!LOCAL.has(host)) return null;
  // other websites open in the same browser don't get to look
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return null;
  return path.resolve(named || path.join(process.cwd(), "my-games"));
}

export async function readGamesDir(root: string): Promise<{ files: FolderFile[]; copying: boolean }> {
  try {
    await stat(root);
  } catch {
    await mkdir(root, { recursive: true });
    await writeFile(path.join(root, "Read me.txt"), README);
  }
  const files: FolderFile[] = [];
  let copying = false;
  const now = Date.now();
  const walk = async (dir: string, rel: string): Promise<void> => {
    const entries = await readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      if (e.name.startsWith(".") || files.length >= MAX_FILES) continue;
      const at = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) await walk(path.join(dir, e.name), at);
      else if (e.isFile() && at !== "Read me.txt") {
        const s = await stat(path.join(dir, e.name)).catch(() => null);
        if (!s) continue;
        if (now - s.ctimeMs < SETTLE_MS) copying = true;
        else files.push({ path: at, size: s.size, mtime: Math.round(s.mtimeMs) });
      }
    }
  };
  await walk(root, "");
  return { files, copying };
}

/** the full path of a file inside the folder; null for anything outside it */
export async function fileInside(root: string, rel: string): Promise<{ file: string; size: number } | null> {
  if (!rel || rel.split("/").some((p) => p === ".." || p.startsWith("."))) return null;
  try {
    const base = await realpath(root);
    const file = await realpath(path.join(base, rel));
    if (!file.startsWith(base + path.sep)) return null;
    const s = await stat(file);
    return s.isFile() ? { file, size: s.size } : null;
  } catch {
    return null;
  }
}
