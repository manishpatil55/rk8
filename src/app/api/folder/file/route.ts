import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { NextRequest, NextResponse } from "next/server";
import { fileInside, gamesDir } from "@/lib/folder/disk";

export const dynamic = "force-dynamic";

/** one file from the games folder of this computer */
export async function GET(req: NextRequest) {
  const dir = gamesDir(req);
  const found = dir && (await fileInside(dir, req.nextUrl.searchParams.get("path") ?? ""));
  if (!found) return NextResponse.json({ error: "not found" }, { status: 404 });
  return new Response(Readable.toWeb(createReadStream(found.file)) as ReadableStream, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(found.size),
      "Content-Disposition": "attachment",
      "Cache-Control": "no-store",
    },
  });
}
