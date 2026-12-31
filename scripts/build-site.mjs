/**
 * Builds rk8 as plain files, for a host that only serves files (GitHub Pages).
 *
 *   npm run build:site        → out/, ready to live at SITE_URL
 *
 * The pages come from src/, with the ones in site/app put over them and the ones
 * that need a server left out. The free games are copied from data/, so run
 * `npm run seed` first. Nothing of the player's own is copied: not my-games, not
 * accounts, not saves.
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "out");
const DATA = process.env.RK8_DATA_DIR ?? path.join(ROOT, "data");
const SITE_URL = (process.env.SITE_URL ?? "https://manishpatil55.github.io/rk8").replace(/\/+$/, "");

/** pages that need a server */
const SERVER_ONLY = ["api", "admin", "login", "profile", "contribute", "report", "charts", "dmca", "local/page.tsx"];
/** games whose makers never said in writing that others may share them */
const LEFT_OUT = ["astro-force", "bit-quest", "anguna-2600"];

if (!existsSync(path.join(DATA, "rk8.db"))) throw new Error("no free games yet: run `npm run seed` first");
if (!existsSync(path.join(ROOT, "public/engines/emulatorjs"))) throw new Error("no emulators yet: run `npm run setup:engines` first");

// outside the project: Tailwind skips folders that git ignores
let games = [];
const work = mkdtempSync(path.join(tmpdir(), "rk8-site-"));
try {
  for (const f of ["src", "package.json", "tsconfig.json", "next.config.ts", "postcss.config.mjs"])
    cpSync(path.join(ROOT, f), path.join(work, f), { recursive: true });
  for (const p of SERVER_ONLY) rmSync(path.join(work, "src/app", p), { recursive: true });
  rmSync(path.join(work, "src/middleware.ts"));
  cpSync(path.join(ROOT, "site/app"), path.join(work, "src/app"), { recursive: true });
  symlinkSync(path.join(ROOT, "node_modules"), path.join(work, "node_modules"));

  // a copy of the library with only the shared games in it, and nobody's play counts
  const data = path.join(work, "data");
  mkdirSync(data);
  const source = new Database(path.join(DATA, "rk8.db"), { readonly: true });
  await source.backup(path.join(data, "rk8.db"));
  source.close();
  const db = new Database(path.join(data, "rk8.db"));
  db.pragma("foreign_keys = OFF");
  db.prepare(`DELETE FROM games WHERE status != 'approved' OR submitted_by IS NOT NULL OR slug IN (${LEFT_OUT.map(() => "?")})`).run(...LEFT_OUT);
  db.exec("UPDATE games SET play_count = 0");
  games = db.prepare("SELECT rom_path AS rom, cover_path AS cover FROM games").all();
  db.close();

  const built = spawnSync("npx", ["next", "build"], {
    cwd: work,
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_FILES_ONLY: "1",
      NEXT_PUBLIC_BASE_PATH: new URL(SITE_URL).pathname.replace(/\/+$/, ""),
      APP_URL: SITE_URL,
      RK8_DATA_DIR: data,
      NEXT_TELEMETRY_DISABLED: "1",
    },
  });
  if (built.status !== 0) throw new Error("the build failed");

  rmSync(OUT, { recursive: true, force: true });
  cpSync(path.join(work, "out"), OUT, { recursive: true });
} finally {
  rmSync(work, { recursive: true, force: true });
}

cpSync(path.join(ROOT, "site/public"), OUT, { recursive: true });
const skip = /\.(map|symbols|d\.ts)$|\/(types|\.rk8-version|\.DS_Store)$/;
cpSync(path.join(ROOT, "public/engines"), path.join(OUT, "engines"), { recursive: true, filter: (f) => !skip.test(f) });
for (const f of games.flatMap((g) => [g.rom, g.cover]).filter(Boolean)) {
  mkdirSync(path.dirname(path.join(OUT, f)), { recursive: true });
  cpSync(path.join(DATA, "storage", f), path.join(OUT, f));
}
// GitHub would otherwise leave out folders that start with an underscore
writeFileSync(path.join(OUT, ".nojekyll"), "");
console.log(`[rk8:site] ${games.length} free games, ready in out/ for ${SITE_URL}/`);
