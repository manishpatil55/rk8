import { mkdirSync, mkdtempSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fileInside, gamesDir, readGamesDir } from "./disk";

let top: string;
let root: string;
beforeEach(() => {
  top = mkdtempSync(path.join(tmpdir(), "rk8-folder-"));
  root = path.join(top, "games");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  rmSync(top, { recursive: true, force: true });
});

const ask = (headers: Record<string, string>) => new Request("http://x/", { headers });

describe("gamesDir", () => {
  it("answers only the person at this computer", () => {
    vi.stubEnv("RK8_GAMES_DIR", root);
    expect(gamesDir(ask({ host: "localhost:3088" }))).toBe(root);
    expect(gamesDir(ask({ host: "rk8.example" }))).toBeNull();
    expect(gamesDir(ask({ host: "localhost.evil.example" }))).toBeNull();
    expect(gamesDir(ask({ host: "localhost:3088", "sec-fetch-site": "cross-site" }))).toBeNull();
  });

  it("stays off in production unless the folder is named", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RK8_GAMES_DIR", "");
    expect(gamesDir(ask({ host: "localhost" }))).toBeNull();
    vi.stubEnv("NODE_ENV", "development");
    expect(gamesDir(ask({ host: "localhost" }))).toMatch(/my-games$/);
    vi.stubEnv("RK8_GAMES_DIR", "off");
    expect(gamesDir(ask({ host: "localhost" }))).toBeNull();
  });
});

describe("readGamesDir", () => {
  it("makes the folder, then lists it without hidden files or its own note", async () => {
    expect((await readGamesDir(root)).files).toEqual([]);
    mkdirSync(path.join(root, "snes"));
    writeFileSync(path.join(root, "snes", "a.sfc"), "12345");
    writeFileSync(path.join(root, ".DS_Store"), "x");
    expect(await readGamesDir(root)).toEqual({ files: [], copying: true });
    vi.useFakeTimers({ now: Date.now() + 10_000, toFake: ["Date"] });
    utimesSync(path.join(root, "snes", "a.sfc"), 5, 5);
    expect(await readGamesDir(root)).toEqual({ files: [{ path: "snes/a.sfc", size: 5, mtime: 5000 }], copying: false });
  });
});

describe("fileInside", () => {
  it("never leaves the folder", async () => {
    mkdirSync(root);
    writeFileSync(path.join(top, "secret.txt"), "s");
    writeFileSync(path.join(root, "a.nes"), "abc");
    symlinkSync(path.join(top, "secret.txt"), path.join(root, "link.nes"));
    expect((await fileInside(root, "a.nes"))?.size).toBe(3);
    expect(await fileInside(root, "../secret.txt")).toBeNull();
    expect(await fileInside(root, "link.nes")).toBeNull();
    expect(await fileInside(root, "")).toBeNull();
    expect(await fileInside(root, "nope.nes")).toBeNull();
  });
});
