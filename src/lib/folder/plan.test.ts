import { describe, expect, it } from "vitest";
import { SYSTEMS } from "@/config/systems.config";
import { machineFromPath, planReads, stampOf, type FolderFile } from "./plan";

const f = (path: string, size = 10, mtime = 1): FolderFile => ({ path, size, mtime });
const paths = (batches: FolderFile[][]) => batches.map((b) => b.map((x) => x.path));
const seenAll = (files: FolderFile[]) => Object.fromEntries(files.map((x) => [x.path, stampOf(x)]));

describe("planReads", () => {
  it("reads nothing twice, and a changed file again", () => {
    const files = [f("a.nes"), f("b.nes")];
    expect(planReads(files, {})).toHaveLength(1);
    expect(planReads(files, seenAll(files))).toEqual([]);
    expect(paths(planReads([f("a.nes", 11), f("b.nes")], seenAll(files)))).toEqual([["a.nes"]]);
  });

  it("brings a disc sheet along when its track arrives later", () => {
    const cue = f("psx/Game.cue");
    expect(paths(planReads([cue, f("psx/Game (Track 1).bin")], seenAll([cue])))).toEqual([
      ["psx/Game.cue", "psx/Game (Track 1).bin"],
    ]);
  });

  it("keeps a DOS game with its data folders", () => {
    const exe = f("dos/KEEN/KEEN.EXE");
    expect(paths(planReads([exe, f("dos/KEEN/DATA/L1.DAT"), f("dos/other.zip")], seenAll([exe, f("dos/other.zip")])))).toEqual([
      ["dos/KEEN/KEEN.EXE", "dos/KEEN/DATA/L1.DAT"],
    ]);
  });

  it("does not take the whole folder for one DOS game", () => {
    expect(paths(planReads([f("RUN.EXE"), f("a.nes")], { "a.nes": stampOf(f("a.nes")) }))).toEqual([["RUN.EXE"]]);
  });

  it("splits big folders but never a group", () => {
    const files = [f("a.nes", 60), f("b.nes", 60), f("c/x.cue", 90), f("c/x.bin", 90)];
    expect(paths(planReads(files, {}, 100))).toEqual([["a.nes"], ["b.nes"], ["c/x.cue", "c/x.bin"]]);
    expect(planReads(files, {}, 1000, 2)).toHaveLength(2);
  });
});

describe("machineFromPath", () => {
  it("understands folder names the way people write them", () => {
    expect(machineFromPath("snes/x.bin", SYSTEMS)).toBe("snes");
    expect(machineFromPath("My roms/Famicom Disk System/x.bin", SYSTEMS)).toBe("fds");
    expect(machineFromPath("stuff/x.bin", SYSTEMS)).toBeNull();
    expect(machineFromPath("x.bin", SYSTEMS)).toBeNull();
  });
});
