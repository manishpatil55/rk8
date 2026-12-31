import { zipSync, type Zippable } from "fflate";
import { basename, stripExtension } from "./title";
import type { PackedFile } from "./archive";

/** which program in a DOS game's folder actually starts the game */

const isProgram = (p: string) => /\.(exe|com|bat)$/i.test(p);

/** helpers and installers that are never the game */
const HELPER =
  /^(setup|install|uninst|config|cfg|sndsetup|setsound|setblast|soundset|readme|register|order|catalog|help|helpme|vendor|dos4gw|dos32a|cwsdpmi|pmodew|univbe|uvconfig|loadpats|dwango|ipxsetup|sersetup|modem|makeboot|deice|pkunzip|unzip|vesa|test|diag)/i;

/** a Windows program: useless to DOS, and common in repackaged old games */
export function isWindowsProgram(data: Uint8Array): boolean {
  if (data[0] !== 0x4d || data[1] !== 0x5a) return false;
  const at = data[0x3c]! | (data[0x3d]! << 8);
  const tag = String.fromCharCode(data[at] ?? 0, data[at + 1] ?? 0);
  return tag === "PE" || tag === "NE";
}

const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** programs that could start the game, most likely first */
export function rankPrograms(files: PackedFile[], folderName: string): string[] {
  const hint = letters(folderName);
  const score = (path: string): number => {
    const stem = stripExtension(basename(path));
    const s = letters(stem);
    let n = 0;
    if (HELPER.test(stem)) n -= 100;
    if (s.length >= 2 && (hint.startsWith(s) || s.startsWith(hint))) n += 40;
    else if (s.length >= 3 && hint.includes(s)) n += 20;
    if (/^(start|play|run|go|game|main)$/i.test(stem)) n += 25;
    if (/\.exe$/i.test(path)) n += 6;
    if (/\.bat$/i.test(path)) n += 3;
    n -= path.split("/").length * 8;
    return n;
  };
  return files
    .filter((f) => isProgram(f.path) && !isWindowsProgram(f.data))
    .map((f) => ({ path: f.path, score: score(f.path), size: f.data.length }))
    .sort((a, b) => b.score - a.score || b.size - a.size)
    .map((f) => f.path);
}

/** fixed timestamp: the same files always make the same zip, and the same id */
const BUNDLE_MTIME = new Date("2000-01-01T00:00:00Z");

export function packDosFolder(files: PackedFile[]): Uint8Array {
  const out: Zippable = {};
  for (const f of files) out[f.path] = f.data;
  return zipSync(out, { level: 1, mtime: BUNDLE_MTIME });
}

export function dosboxConf(autoexec: string[]): string {
  return [
    "[sdl]", "autolock=true", "",
    "[cpu]", "core=auto", "cputype=auto", "cycles=max", "",
    "[mixer]", "nosound=false", "rate=44100", "",
    "[sblaster]", "sbtype=sb16", "irq=7", "dma=1", "hdma=5", "",
    "[autoexec]", "@echo off", "mount c .", "c:", ...autoexec, "",
  ].join("\n");
}

/** DOS commands that change into the program's folder and start it */
export function launchLines(program: string): string[] {
  const parts = program.split("/");
  const exe = parts.pop()!;
  const dirs = parts.filter(Boolean);
  return [...(dirs.length ? [`cd ${dirs.join("\\")}`] : []), /\.bat$/i.test(exe) ? `call ${exe}` : exe];
}
