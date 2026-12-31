import { execFile } from "node:child_process";
import { NextRequest, NextResponse } from "next/server";
import { gamesDir, readGamesDir } from "@/lib/folder/disk";

export const dynamic = "force-dynamic";

const off = () => NextResponse.json({ error: "not found" }, { status: 404 });

/** what is in the games folder of this computer */
export async function GET(req: NextRequest) {
  const dir = gamesDir(req);
  if (!dir) return off();
  try {
    return NextResponse.json({ dir, ...(await readGamesDir(dir)) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "the games folder can't be read" }, { status: 500 });
  }
}

/** show the folder in the Finder, or whatever this computer uses */
export async function POST(req: NextRequest) {
  const dir = gamesDir(req);
  if (!dir || req.headers.get("sec-fetch-site") !== "same-origin") return off();
  await readGamesDir(dir);
  const program = { darwin: "open", win32: "explorer" }[process.platform as string] ?? "xdg-open";
  execFile(program, [dir], () => {});
  return NextResponse.json({ ok: true });
}
