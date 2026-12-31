import { BIOS_BY_SHA1, SYSTEMS, getSystem } from "@/config/systems.config";
import {
  ArchiveError,
  MAX_ARCHIVE_BYTES,
  archiveKind,
  extract,
  listZip,
  type PackedFile,
} from "./archive";
import { isWindowsProgram, packDosFolder, rankPrograms } from "./dos";
import { sha1Hex } from "./hash";
import { identify, identifyDisc, rawSectorLayout, readBytes, type Verdict } from "./identify";
import { basename, extensionOf, parseTitle, safeFileName, stripExtension } from "./title";

/**
 * Turns whatever somebody dropped (one ROM, a zip, a whole SD card) into games
 * ready for the shelf. Pure logic: no storage, no UI, no network.
 */

export interface IntakeFile {
  /** path relative to what was dropped, "/" separated */
  path: string;
  blob: Blob;
}

export interface GameFile {
  name: string;
  blob: Blob;
}

export interface GameDraft {
  title: string;
  region: string | null;
  /** null = the player has to pick from `candidates` */
  systemId: string | null;
  candidates: string[];
  files: GameFile[];
  /** the file the emulator opens */
  entry: string;
  /** what the player will recognise it by */
  sourceName: string;
  /** DOS: programs that could start it, best guess first */
  programs?: string[];
  cover?: Blob;
  /** in-game save brought over from another emulator */
  battery?: Blob;
}

export interface FoundBios {
  fileName: string;
  label: string;
  blob: Blob;
  verified: boolean;
}

export interface Intake {
  games: GameDraft[];
  bios: FoundBios[];
  rejected: { name: string; reason: string }[];
  /** readmes, box scans without a game, and other bystanders */
  ignored: number;
}

export interface CollectOptions {
  onProgress?: (done: number, total: number, name: string) => void;
}

interface Item extends IntakeFile {
  name: string;
  stem: string;
  dir: string;
  ext: string;
}

const toItem = (f: IntakeFile): Item => {
  const name = basename(f.path);
  return {
    ...f,
    name,
    stem: stripExtension(name).toLowerCase(),
    dir: f.path.slice(0, Math.max(0, f.path.length - name.length - 1)),
    ext: extensionOf(name),
  };
};

const SHEETS = new Set([".cue", ".ccd", ".mds", ".toc"]);
const IMAGES = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);
const SAVES = new Set([".srm", ".sav", ".dsv"]);
const PATCHES = new Set([".ips", ".bps", ".ups"]);
const CLUTTER = new Set([
  ".txt", ".nfo", ".diz", ".md5", ".sfv", ".sha1", ".pdf", ".htm", ".html", ".url", ".xml", ".json",
  ".dat", ".log", ".ini", ".db", ".state", ".sub", ".sbi", ".doc", ".rtf", ".me", ".1st",
]);
/** extensions that mean "a game file is in here" when seen inside an archive */
const VAGUE = new Set([".bin", ".rom", ".prg", ".20", ".40", ".60", ".a0", ".b0", ".com", ".exe", ".elf"]);
const GAME_EXT = new Set(
  SYSTEMS.flatMap((s) => s.extensions).filter((e) => !VAGUE.has(e)),
);
/** cartridge and disk formats nobody ships inside a DOS game's folder */
const CARTRIDGE = new Set([
  ".nes", ".fds", ".sfc", ".smc", ".gb", ".gbc", ".gba", ".n64", ".z64", ".v64", ".nds", ".sms", ".gg",
  ".smd", ".32x", ".pce", ".a26", ".a52", ".a78", ".lnx", ".ngp", ".ngc", ".wsc", ".adf", ".d64", ".chd",
  ".pbp", ".cso", ".swf",
]);
/** README.md is not a Mega Drive game */
const isPaperwork = (name: string) =>
  /^(read\s?_?-?me|licen[cs]e|copying|changelog|changes|credits|contributing|manual|file_id)\b/i.test(name);
const isArchiveExt = (e: string) => e === ".zip" || e === ".7z" || e === ".rar";

/** arcade support sets: not games, but other sets need them alongside */
const ARCADE_BIOS = new Set([
  "neogeo", "neocdz", "pgm", "decocass", "isgsm", "midssio", "skns", "nmk004", "ym2608", "cchip",
  "bubsys", "namcoc69", "namcoc70", "namcoc75", "coh1000c", "coh1002m", "cpzn1", "cpzn2", "hng64",
  "konamigx", "megaplay", "megatech", "playch10", "stvbios", "taitofx1", "tps", "acpsx", "qsound",
  "qsound_hle", "spec1282a", "spectrum", "msx_msx",
]);

const BIOS_FILES = SYSTEMS.flatMap((s) => (s.bios?.files ?? []).map((file) => ({ system: s, file })));
const BIOS_BY_NAME = new Map(BIOS_FILES.map((b) => [b.file.fileName.toLowerCase(), b.file]));
const MAX_BIOS_BYTES = 4 * 1024 * 1024;

type ZipShape = "container" | "arcade" | "dos" | "jsdos" | "nothing";

/** reads an archive's table of contents the way a person would */
export function archiveShape(archiveName: string, paths: string[]): ZipShape {
  if (paths.some((p) => /^\.jsdos\//i.test(p))) return "jsdos";
  const exts = paths.map(basename).filter((n) => !isPaperwork(n)).map(extensionOf);
  const hasProgram = exts.some((e) => e === ".exe" || e === ".com" || e === ".bat");
  if (hasProgram && !exts.some((e) => CARTRIDGE.has(e))) return "dos";
  if (exts.some((e) => GAME_EXT.has(e) || e === ".rar")) return "container";
  const solid = exts.filter((e) => !CLUTTER.has(e) && !IMAGES.has(e));
  if (solid.length === 0) return "nothing";
  // arcade sets are named like chips and boards: "mslug.zip", never "Metal Slug (World).zip"
  const setName = /^[a-z0-9_]+$/i.test(stripExtension(basename(archiveName)));
  if (solid.length === 1 && VAGUE.has(solid[0]!) && !setName) return "container";
  if (solid.every((e) => VAGUE.has(e)) && (!setName || solid.length === 1)) return "container";
  return "arcade";
}

function arcadeSystem(paths: string[]): string {
  const neo = paths.filter((p) => /[-_.](p[1-9]|c[1-9]|m1|s1|v[1-9]\d?|sp2)(\.(bin|rom))?$/i.test(p));
  return neo.length >= 3 ? "neogeo" : "arcade-fbneo";
}

const ARCADE_SYSTEMS = SYSTEMS.filter((s) => s.manufacturer === "arcade").map((s) => s.id);
const asBlob = (d: Uint8Array) => new Blob([d as Uint8Array<ArrayBuffer>]);

export async function collect(input: IntakeFile[], opts: CollectOptions = {}): Promise<Intake> {
  const out: Intake = { games: [], bios: [], rejected: [], ignored: 0 };
  const items: Item[] = [];
  const reject = (name: string, reason: string): void => {
    out.rejected.push({ name, reason });
  };

  /* 1 · unpack archives, keep arcade and DOS sets whole */
  let done = 0;
  const open = async (file: Item, depth: number): Promise<void> => {
    const kind = archiveKind(await readBytes(file.blob, 0, 8));
    if (!kind) {
      if (isArchiveExt(file.ext)) reject(file.name, "is damaged: it isn't really an archive");
      else items.push(file);
      return;
    }
    if (file.ext === ".jsdos") return void out.games.push(dosDraft(file.name, file.blob, []));
    if (ARCADE_BIOS.has(file.stem) && kind !== "rar") {
      out.bios.push({
        fileName: file.name.toLowerCase(),
        label: `${file.name.toLowerCase()} (arcade support set)`,
        blob: file.blob,
        verified: false,
      });
      return;
    }
    if (depth > 2) return reject(file.name, "has too many archives inside each other");
    if (file.blob.size > MAX_ARCHIVE_BYTES)
      return reject(file.name, "is too big to unpack in a browser. Unzip it first, then drop the files");

    const data = new Uint8Array(await file.blob.arrayBuffer());
    let unpacked: PackedFile[] | null = null;
    let paths: string[];
    try {
      if (kind === "zip") paths = listZip(data).map((f) => f.path);
      else {
        unpacked = await extract(kind, data);
        paths = unpacked.map((f) => f.path);
      }
      const shape = archiveShape(file.name, paths);
      if (shape === "nothing") return reject(file.name, "has no game inside");
      if (shape === "jsdos") return void out.games.push(dosDraft(file.name, file.blob, []));
      if (shape === "arcade") {
        if (kind === "rar") return reject(file.name, "is an arcade set in a rar. Repack it as a zip");
        const systemId = arcadeSystem(paths);
        out.games.push({
          ...parseTitle(file.name),
          title: stripExtension(file.name),
          systemId,
          candidates: [systemId, ...ARCADE_SYSTEMS.filter((id) => id !== systemId)],
          // the emulator recognises a set by its exact file name
          files: [{ name: file.name, blob: file.blob }],
          entry: file.name,
          sourceName: file.name,
        });
        return;
      }
      unpacked ??= await extract(kind, data);
    } catch (e) {
      return reject(file.name, e instanceof ArchiveError ? e.message : "could not be read");
    }

    if (archiveShape(file.name, paths) === "dos") return addDos(file.name, unpacked);
    for (const f of unpacked)
      await open(toItem({ path: `${file.path}/${f.path}`, blob: asBlob(f.data) }), depth + 1);
  };

  const addDos = (name: string, files: PackedFile[]) => {
    const programs = rankPrograms(files, stripExtension(name));
    if (programs.length === 0)
      return reject(
        name,
        files.some((f) => isWindowsProgram(f.data))
          ? "is a Windows program, and only DOS games run here"
          : "has no DOS program to start",
      );
    out.games.push(dosDraft(name, asBlob(packDosFolder(files)), programs));
  };

  /* loose DOS game folders: a program next to its data, and nothing that says console */
  const roots = input.map(toItem);
  const dosDirs = new Set<string>();
  for (const f of roots) {
    if (!f.dir || !/^\.(exe|com)$/.test(f.ext)) continue;
    const siblings = roots.filter((o) => o.dir === f.dir);
    if (!siblings.some((o) => CARTRIDGE.has(o.ext)))
      dosDirs.add(f.dir);
  }
  const topDos = [...dosDirs].filter((d) => ![...dosDirs].some((o) => o !== d && d.startsWith(`${o}/`)));
  const inDos = (f: Item) => topDos.find((d) => f.dir === d || f.dir.startsWith(`${d}/`));
  for (const dir of topDos) {
    const files: PackedFile[] = [];
    for (const f of roots.filter((r) => inDos(r) === dir))
      files.push({
        path: f.path.slice(dir.length + 1),
        data: new Uint8Array(await f.blob.arrayBuffer()),
      });
    addDos(basename(dir), files);
  }

  const queue = roots.filter((f) => !inDos(f));
  for (const f of queue) {
    opts.onProgress?.(done++, queue.length, f.name);
    try {
      await open(f, 0);
    } catch {
      reject(f.name, "could not be read");
    }
  }

  /* 2 · BIOS files, by content first and by name second */
  const used = new Set<Item>();
  for (const it of items) {
    // .pce and .img double as BIOS formats; other game formats can skip the hash
    if (it.blob.size > MAX_BIOS_BYTES) continue;
    if (GAME_EXT.has(it.ext) && it.ext !== ".pce" && it.ext !== ".img") continue;
    const hit = BIOS_BY_SHA1.get(await sha1Hex(await it.blob.arrayBuffer()));
    const named = hit?.file ?? BIOS_BY_NAME.get(it.name.toLowerCase());
    if (!named) continue;
    used.add(it);
    out.bios.push({ fileName: named.fileName, label: named.label, blob: it.blob, verified: !!hit });
  }

  const find = (dir: string, name: string) => {
    const want = basename(name.trim()).toLowerCase();
    return items.find((i) => i.dir === dir && i.name.toLowerCase() === want);
  };

  /* 3 · disc sheets claim their tracks */
  const drafts: (GameDraft & { disc: number | null; dir: string; item: Item })[] = [];
  const add = (item: Item, v: Verdict, files: GameFile[], entry: string) => {
    if (v.kind === "unsupported") return reject(item.name, `is ${v.what}`);
    if (v.kind === "unknown") return reject(item.name, "isn't a file type any machine here can open");
    const t = parseTitle(item.name);
    drafts.push({
      ...t,
      systemId: v.systemId,
      candidates: v.candidates,
      files,
      entry,
      sourceName: item.name,
      dir: item.dir,
      item,
    });
  };

  for (const sheet of items.filter((i) => SHEETS.has(i.ext))) {
    if (used.has(sheet)) continue;
    used.add(sheet);
    const base = stripExtension(safeFileName(sheet.name));
    const discFallback: Verdict = {
      kind: "system",
      systemId: null,
      sure: false,
      candidates: SYSTEMS.filter((s) => s.media === "disc" && s.extensions.includes(sheet.ext)).map((s) => s.id),
    };

    if (sheet.ext === ".ccd" || sheet.ext === ".mds") {
      const mainExt = sheet.ext === ".ccd" ? ".img" : ".mdf";
      const main = items.find((i) => i.dir === sheet.dir && i.stem === sheet.stem && i.ext === mainExt);
      if (!main) {
        reject(sheet.name, `is missing its ${mainExt} file. Drop both together`);
        continue;
      }
      const sub = items.find((i) => i.dir === sheet.dir && i.stem === sheet.stem && i.ext === ".sub");
      const parts = [sheet, main, ...(sub ? [sub] : [])];
      parts.forEach((p) => used.add(p));
      add(
        sheet,
        (await identifyDisc(main.blob)) ?? discFallback,
        parts.map((p) => ({ name: `${base}${p.ext}`, blob: p.blob })),
        `${base}${sheet.ext}`,
      );
      continue;
    }

    const parsed = parseSheet(await sheet.blob.text());
    const missing: string[] = [];
    const rename = new Map<string, string>();
    const files: GameFile[] = [];
    let probe: { blob: Blob; start: number } | null = null;
    for (const [n, ref] of parsed.files.entries()) {
      // renamed sets are common: with a single track, any lone .bin beside it will do
      const lone = items.filter((i) => i.dir === sheet.dir && i.ext === ".bin" && !used.has(i));
      const item =
        find(sheet.dir, ref.name) ??
        (parsed.files.length === 1
          ? (lone.find((i) => i.stem === sheet.stem) ?? (lone.length === 1 ? lone[0] : undefined))
          : undefined);
      if (!item) {
        missing.push(basename(ref.name));
        continue;
      }
      used.add(item);
      const name =
        parsed.files.length === 1 ? `${base}${item.ext}` : `${base} (Track ${n + 1})${item.ext}`;
      rename.set(ref.name, name);
      files.push({ name, blob: item.blob });
      if (!probe && ref.dataStart !== null) probe = { blob: item.blob, start: ref.dataStart };
    }
    if (missing.length > 0 || files.length === 0) {
      reject(
        sheet.name,
        missing.length > 0
          ? `is missing ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? ` and ${missing.length - 3} more` : ""}. Drop all its files together`
          : "lists no tracks",
      );
      continue;
    }
    const text = parsed.rewrite(rename);
    add(
      sheet,
      (probe && (await identifyDisc(probe.blob, probe.start))) ?? discFallback,
      [{ name: `${base}${sheet.ext}`, blob: new Blob([text]) }, ...files],
      `${base}${sheet.ext}`,
    );
  }

  /* 4 · raw tracks nobody claimed: write the missing cue sheet */
  const rawTracks: Item[] = [];
  for (const it of items) {
    if (used.has(it) || (it.ext !== ".bin" && it.ext !== ".img")) continue;
    const isTrack = /\(track \d+\)/i.test(it.name);
    if (isTrack || rawSectorLayout(await readBytes(it.blob, 0, 16))) rawTracks.push(it);
  }
  const trackSets = new Map<string, Item[]>();
  for (const it of rawTracks) {
    const key = `${it.dir}|${it.stem.replace(/\s*\(track \d+\)/i, "")}`;
    trackSets.set(key, [...(trackSets.get(key) ?? []), it]);
  }
  for (const set of trackSets.values()) {
    const no = (i: Item) => parseInt(/\(track (\d+)\)/i.exec(i.name)?.[1] ?? "1", 10);
    set.sort((a, b) => no(a) - no(b));
    set.forEach((i) => used.add(i));
    const first = set[0]!;
    const base = stripExtension(safeFileName(first.name.replace(/\s*\(track \d+\)/i, "")));
    const files: GameFile[] = [];
    let cue = "";
    let verdict: Verdict | null = null;
    for (const [i, it] of set.entries()) {
      const head = await readBytes(it.blob, 0, 16);
      const layout = rawSectorLayout(head);
      const name = set.length === 1 ? `${base}${it.ext}` : `${base} (Track ${i + 1})${it.ext}`;
      const type = layout ? (layout.data === 24 ? "MODE2/2352" : "MODE1/2352") : "AUDIO";
      cue += `FILE "${name}" BINARY\n  TRACK ${String(i + 1).padStart(2, "0")} ${type}\n    INDEX 01 00:00:00\n`;
      files.push({ name, blob: it.blob });
      if (layout) verdict ??= await identifyDisc(it.blob);
    }
    verdict ??= await identify(`${base}.cue`, new Blob([cue]));
    add(first, verdict, [{ name: `${base}.cue`, blob: new Blob([cue]) }, ...files], `${base}.cue`);
  }

  /* 5 · playlists only confirm what step 7 groups by itself */
  for (const it of items) if (it.ext === ".m3u") used.add(it);

  /* 6 · everything else stands on its own */
  const sidecars: Item[] = [];
  for (const it of items) {
    if (used.has(it)) continue;
    if (IMAGES.has(it.ext) || SAVES.has(it.ext) || PATCHES.has(it.ext) || it.ext === ".sbi") {
      sidecars.push(it);
      continue;
    }
    if (CLUTTER.has(it.ext) || isPaperwork(it.name) || (it.ext === "" && it.blob.size < 512)) {
      out.ignored++;
      continue;
    }
    if (it.ext === ".exe" || it.ext === ".com") {
      addDos(it.name, [{ path: it.name, data: new Uint8Array(await it.blob.arrayBuffer()) }]);
      continue;
    }
    const v = it.ext === ".chd" ? await identifyChd(it.blob) : await identify(it.name, it.blob);
    const name = safeFileName(it.name);
    add(it, v, [{ name, blob: it.blob }], name);
  }

  /* 7 · "Disc 1", "Disc 2" … become one game with a disc menu */
  const sets = new Map<string, typeof drafts>();
  for (const d of drafts) {
    const canSwap = d.systemId && getSystem(d.systemId)?.extensions.includes(".m3u");
    const key = d.disc && canSwap ? `${d.systemId}|${d.dir}|${d.title.toLowerCase()}|${d.region}` : null;
    if (key) sets.set(key, [...(sets.get(key) ?? []), d]);
  }
  const merged = new Set<GameDraft>();
  for (const discs of sets.values()) {
    if (discs.length < 2) continue;
    discs.sort((a, b) => a.disc! - b.disc!);
    discs.forEach((d) => merged.add(d));
    const first = discs[0]!;
    const entry = `${stripExtension(safeFileName(`${first.title}.x`))}.m3u`;
    drafts.push({
      ...first,
      disc: null,
      files: [
        { name: entry, blob: new Blob([discs.map((d) => d.entry).join("\n") + "\n"]) },
        ...discs.flatMap((d) => d.files),
      ],
      entry,
      sourceName: `${first.title} (${discs.length} discs)`,
    });
  }

  /* 8 · covers, saves and patches lying next to their game */
  const games = drafts.filter((d) => !merged.has(d));
  for (const side of sidecars) {
    const stem = side.stem;
    const owner =
      games.find((g) => g.item.stem === stem) ??
      games.find((g) => stripTags(g.item.stem) === stripTags(stem)) ??
      (games.length === 1 && !IMAGES.has(side.ext) ? games[0] : undefined);
    if (!owner) {
      out.ignored++;
      continue;
    }
    if (IMAGES.has(side.ext)) owner.cover ??= side.blob;
    else if (SAVES.has(side.ext)) owner.battery ??= side.blob;
    // same name as the game: the emulator applies patches it finds that way
    else owner.files.push({ name: `${stripExtension(owner.entry)}${side.ext}`, blob: side.blob });
  }

  for (const g of games) {
    const { disc: _d, dir: _dir, item, ...draft } = g;
    // "SMW.SFC" inside "Super Game World (USA).zip": the archive has the better name
    const parent = basename(item.dir);
    if (isArchiveExt(extensionOf(parent)) && /^[^\s]{1,8}$/.test(stripExtension(item.name))) {
      const alone = games.filter((o) => o.item.dir === item.dir).length === 1;
      const better = parseTitle(parent);
      if (alone && better.title.length > draft.title.length) {
        draft.title = better.title;
        draft.region ??= better.region;
      }
    }
    out.games.push(draft);
  }
  opts.onProgress?.(queue.length, queue.length, "");
  return out;
}

const stripTags = (stem: string) => stem.replace(/\([^)]*\)|\[[^\]]*\]/g, "").trim();

function dosDraft(name: string, blob: Blob, programs: string[]): GameDraft {
  const t = parseTitle(name);
  const entry = programs.length > 0 ? "game.zip" : "game.jsdos";
  return {
    title: t.title,
    region: t.region,
    systemId: "dos",
    candidates: ["dos"],
    files: [{ name: entry, blob }],
    entry,
    sourceName: name,
    programs,
  };
}

/* ── cue / toc ──────────────────────────────────────────────────────────── */

interface SheetFile {
  name: string;
  /** byte offset of the first data track in this file, null if audio only */
  dataStart: number | null;
}

export function parseSheet(text: string): {
  files: SheetFile[];
  rewrite: (names: ReadonlyMap<string, string>) => string;
} {
  const files: SheetFile[] = [];
  const fileLine = /^(\s*(?:DATA|AUDIO)?FILE\s+)(?:"([^"]+)"|(\S+))(.*)$/i;
  let current: SheetFile | null = null;
  let sector = 0;
  for (const line of text.split(/\r?\n/)) {
    const f = fileLine.exec(line);
    if (f) {
      const name = (f[2] ?? f[3])!;
      current = files.find((x) => x.name === name) ?? null;
      if (!current) files.push((current = { name, dataStart: null }));
      sector = 0;
      continue;
    }
    const track = /^\s*TRACK\s+(?:\d+\s+)?(MODE[12][^\s]*|AUDIO|CD[IG][^\s]*)/i.exec(line);
    if (track) sector = /^MODE/i.test(track[1]!) ? parseInt(track[1]!.split("/")[1] ?? "2352", 10) || 2352 : 0;
    const index = /^\s*INDEX\s+01\s+(\d+):(\d+):(\d+)/i.exec(line);
    if (index && current && sector && current.dataStart === null)
      current.dataStart = ((+index[1]! * 60 + +index[2]!) * 75 + +index[3]!) * sector;
  }
  return {
    files,
    rewrite: (names) =>
      text
        .split(/\r?\n/)
        .map((line) => {
          const f = fileLine.exec(line);
          if (!f) return line;
          const name = (f[2] ?? f[3])!;
          return `${f[1]}"${names.get(name) ?? name}"${f[4]}`;
        })
        .join("\n"),
  };
}

/* ── chd ────────────────────────────────────────────────────────────────── */

/** CHD discs are compressed, but their track list is readable text */
export async function identifyChd(blob: Blob): Promise<Verdict> {
  const all = SYSTEMS.filter((s) => s.extensions.includes(".chd")).map((s) => s.id);
  const pick = (ids: string[], one: string | null): Verdict => ({
    kind: "system",
    systemId: one,
    sure: one !== null,
    candidates: [...ids, ...all.filter((id) => !ids.includes(id))],
  });
  const head = await readBytes(blob, 0, 64);
  if (String.fromCharCode(...head.slice(0, 8)) !== "MComprHD") return { kind: "unknown" };
  const view = new DataView(head.buffer);
  if (view.getUint32(12) < 5) return pick(["psx"], null);
  let at = Number(view.getBigUint64(48));
  let tracks = "";
  for (let i = 0; i < 100 && at > 0 && at < blob.size; i++) {
    const h = await readBytes(blob, at, 16);
    const v = new DataView(h.buffer);
    const length = v.getUint32(4) & 0xffffff;
    tracks += new TextDecoder("latin1").decode(await readBytes(blob, at + 16, Math.min(length, 256))) + "\n";
    at = Number(v.getBigUint64(8));
  }
  if (/TRACK:0?1 TYPE:MODE2/.test(tracks)) return pick(["psx"], "psx");
  if (/TRACK:0?1 TYPE:AUDIO/.test(tracks) && /TYPE:MODE1/.test(tracks)) return pick(["pcecd", "pcfx"], null);
  return pick(["segacd", "saturn", "3do", "psx"], null);
}
