import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { archiveShape, collect, identifyChd, parseSheet, type IntakeFile } from "./collect";
import { launchLines, rankPrograms } from "./dos";
import { gameFingerprint } from "./hash";
import { identify } from "./identify";
import { discNumber, parseTitle, safeFileName } from "./title";

/* ── fixtures: headers only, no real game data ──────────────────────────── */

const at = (size: number, ...marks: [number, string | number[]][]): Uint8Array<ArrayBuffer> => {
  const b = new Uint8Array(size);
  for (const [o, v] of marks) b.set(typeof v === "string" ? strToU8(v) : v, o);
  return b;
};
const nes = (n = 1) => at(40_976, [0, "NES\x1a"], [100, [n]]);
const md = () => at(0x20000, [0x100, "SEGA MEGA DRIVE "]);
const SYNC = [0, ...Array(10).fill(255), 0];

/** a raw 2352-byte-sector track with an ISO volume descriptor */
function rawTrack(system: string, opts: { mode?: 1 | 2; boot?: string; cnf?: string; tag?: number } = {}) {
  const { mode = 2, boot = "", cnf = "", tag = 0 } = opts;
  const data = mode === 2 ? 24 : 16;
  const b = new Uint8Array(2352 * 24);
  for (let i = 0; i < 24; i++) b.set([...SYNC, 0, 0, i, mode], i * 2352);
  b.set(strToU8(boot), data);
  if (system) b.set(strToU8("\x01CD001\x01\0" + system.padEnd(32)), 16 * 2352 + data);
  b.set(strToU8(cnf), 20 * 2352 + data);
  b[b.length - 1] = tag;
  return b;
}
const f = (path: string, data: Uint8Array<ArrayBuffer> | string): IntakeFile => ({
  path,
  blob: new Blob([data]),
});
const verdictOf = async (name: string, data: Uint8Array<ArrayBuffer>) => identify(name, new Blob([data]));

/* ── titles ─────────────────────────────────────────────────────────────── */

describe("titles", () => {
  it.each([
    ["Super Quest (USA) (Rev 1).sfc", "Super Quest", "USA"],
    ["Legend of Foo, The - The Bar (Europe) (En,Fr).gba", "The Legend of Foo - The Bar", "Europe"],
    ["space_blaster_(J)_[!].nes", "space blaster", "Japan"],
    ["0123 - Pocket Thing (U).gba", "Pocket Thing", "USA"],
    ["Dr. Example.nes", "Dr. Example", null],
    ["my.cool.game.v2.gb", "my cool game v2", null],
  ])("%s", (name, title, region) => {
    expect(parseTitle(name)).toMatchObject({ title, region });
  });

  it("finds disc numbers without mangling normal names", () => {
    expect(discNumber("Epic (USA) (Disc 2).cue")).toBe(2);
    expect(discNumber("Workbench (Disk 1 of 3).adf")).toBe(1);
    expect(discNumber("Adventure - Side B.d64")).toBe(2);
    expect(discNumber("Discworld (Europe).cue")).toBeNull();
  });

  it("makes names every emulator file system accepts", () => {
    expect(safeFileName("Pokémon #1: Go? <x>.gba")).toBe("Poke_mon _1_ Go_ _x_.gba");
    expect(safeFileName("???.nes")).toBe("_.nes");
  });
});

/* ── single files ───────────────────────────────────────────────────────── */

describe("identify", () => {
  it.each<[string, string, Uint8Array<ArrayBuffer>]>([
    ["nes", "renamed.bin", nes()],
    ["genesis", "game.bin", md()],
    ["sega32x", "game.bin", at(0x20000, [0x100, "SEGA 32X        "])],
    ["gb", "x.gb", at(0x8000, [0x104, [0xce, 0xed, 0x66, 0x66]])],
    ["gbc", "x.gb", at(0x8000, [0x104, [0xce, 0xed, 0x66, 0x66]], [0x143, [0xc0]])],
    ["gba", "x.bin", at(0x8000, [4, [0x24, 0xff, 0xae, 0x51]])],
    ["nds", "x.nds", at(0x8000, [0xc0, [0x24, 0xff, 0xae, 0x51]])],
    ["n64", "x.bin", at(0x8000, [0, [0x37, 0x80, 0x40, 0x12]])],
    ["sms", "x.sms", at(0x8000, [0x7ff0, "TMR SEGA"], [0x7fff, [0x4c]])],
    ["gamegear", "x.sms", at(0x8000, [0x7ff0, "TMR SEGA"], [0x7fff, [0x6c]])],
    ["atari7800", "x.a78", at(0x8080, [1, "ATARI7800"])],
    ["doom", "x.wad", at(4096, [0, "IWAD"])],
    ["flash", "x.swf", at(4096, [0, "CWS"])],
    ["dos", "game.exe", at(4096, [0, "MZ"])],
  ])("%s from contents (%s)", async (system, name, data) => {
    expect(await verdictOf(name, data)).toMatchObject({ kind: "system", systemId: system, sure: true });
  });

  it("recognises SNES by checksum, with or without a copier header", async () => {
    const mark: [number, number[]] = [0x7fdc, [0x34, 0x12, 0xcb, 0xed]];
    expect(await verdictOf("x.bin", at(0x8000, mark))).toMatchObject({ systemId: "snes" });
    expect(await verdictOf("x.smc", at(0x8200, [0x81dc, mark[1]]))).toMatchObject({ systemId: "snes" });
  });

  it("tells disc systems apart by their own marking", async () => {
    const pick = async (d: Uint8Array<ArrayBuffer>) => verdictOf("disc.bin", d);
    expect(await pick(rawTrack("PLAYSTATION", { cnf: "BOOT = cdrom:\\X.EXE" }))).toMatchObject({ systemId: "psx" });
    expect(await pick(rawTrack("", { mode: 1, boot: "SEGADISCSYSTEM  " }))).toMatchObject({ systemId: "segacd" });
    expect(await pick(rawTrack("", { mode: 1, boot: "SEGA SEGASATURN " }))).toMatchObject({ systemId: "saturn" });
  });

  it("explains what it can't run instead of failing silently", async () => {
    expect(await verdictOf("a.bin", rawTrack("PLAYSTATION", { cnf: "BOOT2 = cdrom0:\\X" }))).toEqual({
      kind: "unsupported",
      what: "a PlayStation 2 disc",
    });
    expect(await verdictOf("a.gdi", at(64))).toMatchObject({ kind: "unsupported" });
    expect(await verdictOf("a.exe", at(4096, [0, "MZ"], [0x3c, [0x80]], [0x80, "PE\0\0"]))).toMatchObject({
      kind: "unsupported",
    });
    expect(await verdictOf("a.xyz", at(64))).toEqual({ kind: "unknown" });
  });

  it("asks when it can't know, best guess first", async () => {
    const v = await verdictOf("mystery.bin", at(4096));
    expect(v).toMatchObject({ kind: "system", sure: false, systemId: null });
    expect(v.kind === "system" && v.candidates[0]).toBe("atari2600");
  });

  it("reads a CHD's track list", async () => {
    const chd = (text: string) => {
      const b = at(512, [0, "MComprHD"], [140, text]);
      const v = new DataView(b.buffer);
      v.setUint32(12, 5);
      v.setBigUint64(48, 124n);
      v.setUint32(124, 0x43485432);
      v.setUint32(128, text.length);
      return new Blob([b]);
    };
    expect(await identifyChd(chd("TRACK:1 TYPE:MODE2_RAW SUBTYPE:NONE"))).toMatchObject({ systemId: "psx" });
    expect(await identifyChd(chd("TRACK:1 TYPE:MODE1_RAW SUBTYPE:NONE"))).toMatchObject({ systemId: null });
  });
});

/* ── archives ───────────────────────────────────────────────────────────── */

describe("archives", () => {
  it("reads a table of contents like a person would", () => {
    expect(archiveShape("Game (USA).zip", ["Game (USA).nes", "readme.txt"])).toBe("container");
    expect(archiveShape("mslug.zip", ["201-p1.p1", "201-c1.c1", "201-m1.m1"])).toBe("arcade");
    expect(archiveShape("pacman.zip", ["pacman.6e", "82s123.7f"])).toBe("arcade");
    expect(archiveShape("KEEN.ZIP", ["KEEN1.EXE", "EGAHEAD.CK1", "README.md"])).toBe("dos");
    expect(archiveShape("doom.zip", ["DOOM.EXE", "DOOM1.WAD"])).toBe("dos");
    expect(archiveShape("x.jsdos", [".jsdos/dosbox.conf", "A.EXE"])).toBe("jsdos");
    expect(archiveShape("scans.zip", ["front.jpg", "info.txt"])).toBe("nothing");
    expect(archiveShape("Old Cart (1982).zip", ["Old Cart (1982).bin"])).toBe("container");
  });

  it("opens a zipped cartridge, even inside another zip", async () => {
    const inner = zipSync({ "Quest (USA).nes": nes() });
    const r = await collect([f("pack.zip", zipSync({ "a/Quest (USA).zip": inner, "info.txt": strToU8("hi") }) as Uint8Array<ArrayBuffer>)]);
    expect(r.games).toHaveLength(1);
    expect(r.games[0]).toMatchObject({ title: "Quest", region: "USA", systemId: "nes", entry: "Quest (USA).nes" });
  });

  it("keeps an arcade set whole, under its exact name", async () => {
    const zip = zipSync({ "201-p1.p1": at(64), "201-c1.c1": at(64), "201-c2.c2": at(64), "201-m1.m1": at(64) });
    const r = await collect([f("mygame.zip", zip as Uint8Array<ArrayBuffer>)]);
    expect(r.games[0]).toMatchObject({ systemId: "neogeo", entry: "mygame.zip" });
    expect(r.games[0]!.files[0]!.blob.size).toBe(zip.length);
  });

  it("files neogeo.zip as a BIOS, not a game", async () => {
    const r = await collect([f("neogeo.zip", zipSync({ "sp-s2.sp1": at(64) }) as Uint8Array<ArrayBuffer>)]);
    expect(r.games).toHaveLength(0);
    expect(r.bios[0]).toMatchObject({ fileName: "neogeo.zip" });
  });

  it("uses the archive's name when the file inside is an 8.3 stub", async () => {
    const r = await collect([f("Super Long Name (Japan).zip", zipSync({ "SLN.NES": nes() }) as Uint8Array<ArrayBuffer>)]);
    expect(r.games[0]).toMatchObject({ title: "Super Long Name", region: "Japan" });
  });

  it("reports a broken archive in plain words", async () => {
    const r = await collect([f("bad.zip", at(100, [0, [0x50, 0x4b, 3, 4]])), f("fake.zip", "hello")]);
    expect(r.games).toHaveLength(0);
    expect(r.rejected).toHaveLength(2);
  });
});

/* ── DOS ────────────────────────────────────────────────────────────────── */

describe("DOS games", () => {
  const exe = (n = 100) => at(n, [0, "MZ"]);

  it("starts the game, not the installer", () => {
    const files = ["SETUP.EXE", "INSTALL.BAT", "DOS4GW.EXE", "HERO.EXE", "README.COM"].map((path) => ({ path, data: exe() }));
    expect(rankPrograms(files, "Hero Quest")[0]).toBe("HERO.EXE");
  });

  it("changes into the program's folder first", () => {
    expect(launchLines("GAMES/HERO/HERO.EXE")).toEqual(["cd GAMES\\HERO", "HERO.EXE"]);
    expect(launchLines("GO.BAT")).toEqual(["call GO.BAT"]);
  });

  it("takes a loose folder as one game and leaves the ROMs beside it alone", async () => {
    const r = await collect([
      f("card/HERO/HERO.EXE", exe()),
      f("card/HERO/DATA/LEVEL1.BIN", at(4096)),
      f("card/roms/Quest.nes", nes()),
    ]);
    expect(r.games.map((g) => g.systemId).sort()).toEqual(["dos", "nes"]);
    expect(r.games.find((g) => g.systemId === "dos")).toMatchObject({ title: "HERO", programs: ["HERO.EXE"] });
  });
});

/* ── discs ──────────────────────────────────────────────────────────────── */

describe("discs", () => {
  const cue = (name: string, mode = "MODE2/2352") =>
    `FILE "${name}" BINARY\r\n  TRACK 01 ${mode}\r\n    INDEX 01 00:00:00\r\n`;
  const psx = (tag = 0) => rawTrack("PLAYSTATION", { cnf: "BOOT = cdrom:\\X", tag });

  it("finds the first data track behind an audio one", () => {
    const s = parseSheet('FILE "g.bin" BINARY\n TRACK 01 AUDIO\n  INDEX 01 00:00:00\n TRACK 02 MODE1/2352\n  INDEX 00 00:01:70\n  INDEX 01 00:02:00');
    expect(s.files).toEqual([{ name: "g.bin", dataStart: 150 * 2352 }]);
  });

  it("joins a cue sheet with its tracks and fixes the names inside it", async () => {
    const r = await collect([f("d/Röad #1.cue", cue("Röad #1.bin")), f("d/Röad #1.bin", psx())]);
    const g = r.games[0]!;
    expect(g).toMatchObject({ systemId: "psx" });
    expect(g.files).toHaveLength(2);
    expect(await g.files[0]!.blob.text()).toContain(`FILE "${g.files[1]!.name}" BINARY`);
    expect(g.files[1]!.name).not.toMatch(/[#ö]/);
  });

  it("says which file is missing", async () => {
    const r = await collect([f("a.cue", cue("Track one.bin") + cue("Track two.bin"))]);
    expect(r.rejected[0]!.reason).toContain("Track one.bin");
  });

  it("writes a cue sheet for a lone disc track", async () => {
    const r = await collect([f("Racer (USA).bin", psx())]);
    expect(r.games[0]).toMatchObject({ systemId: "psx", entry: "Racer (USA).cue" });
    expect(await r.games[0]!.files[0]!.blob.text()).toContain("MODE2/2352");
  });

  it("turns numbered discs into one game with a playlist", async () => {
    const r = await collect(
      [1, 2, 3].flatMap((n) => [
        f(`Epic (USA) (Disc ${n}).cue`, cue(`Epic (USA) (Disc ${n}).bin`)),
        f(`Epic (USA) (Disc ${n}).bin`, psx(n)),
      ]),
    );
    expect(r.games).toHaveLength(1);
    expect(r.games[0]).toMatchObject({ title: "Epic", entry: "Epic.m3u" });
    expect((await r.games[0]!.files[0]!.blob.text()).trim().split("\n")).toHaveLength(3);
    expect(r.games[0]!.files).toHaveLength(7);
  });
});

/* ── a whole folder ─────────────────────────────────────────────────────── */

describe("mixed drops", () => {
  it("attaches covers, saves and patches to their game and ignores clutter", async () => {
    const r = await collect([
      f("sd/Quest (USA).nes", nes()),
      f("sd/Quest (USA).srm", at(8192)),
      f("sd/Quest.png", at(64)),
      f("sd/Quest (USA).ips", "PATCH"),
      f("sd/README.md", "# hello"),
      f("sd/holiday.jpg", at(64)),
    ]);
    expect(r.games).toHaveLength(1);
    const g = r.games[0]!;
    expect(g.battery?.size).toBe(8192);
    expect(g.cover).toBeDefined();
    expect(g.files.map((x) => x.name)).toEqual(["Quest (USA).nes", "Quest (USA).ips"]);
    expect(r.ignored).toBe(2);
    expect(r.rejected).toHaveLength(0);
  });

  it("gives the same game the same id, and different games different ids", async () => {
    const id = async (n: number) => gameFingerprint([{ name: "x", blob: new Blob([nes(n)]) }]);
    expect(await id(1)).toBe(await id(1));
    expect(await id(1)).not.toBe(await id(2));
  });
});
