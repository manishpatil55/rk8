import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// One throwaway data directory per test file. Files run in parallel, and a
// shared SQLite file makes them fail at random with "database is locked".
process.env.RK8_DATA_DIR = mkdtempSync(path.join(tmpdir(), "rk8-vitest-"));
