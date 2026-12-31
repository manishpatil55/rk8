import { asset } from "@/lib/site";
import { unzip, unzipSync, type UnzipFileInfo } from "fflate";

/** zip / 7z / rar. Everything happens on the player's device. */

export type ArchiveKind = "zip" | "7z" | "rar";

export interface PackedFile {
  path: string;
  data: Uint8Array;
}

/** unpacking happens in memory, so very large archives are refused up front */
export const MAX_ARCHIVE_BYTES = 1_200 * 1024 * 1024;

export class ArchiveError extends Error {}

export function archiveKind(head: Uint8Array): ArchiveKind | null {
  const is = (...v: number[]) => v.every((x, i) => head[i] === x);
  if (is(0x50, 0x4b, 0x03, 0x04) || is(0x50, 0x4b, 0x05, 0x06)) return "zip";
  if (is(0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c)) return "7z";
  if (is(0x52, 0x61, 0x72, 0x21, 0x1a, 0x07)) return "rar";
  return null;
}

/** folders, macOS leftovers and path tricks never count as files */
function wanted(path: string): boolean {
  return (
    !path.endsWith("/") &&
    !/(^|\/)(__MACOSX\/|\._|\.DS_Store$|Thumbs\.db$|desktop\.ini$)/i.test(path)
  );
}

/** names and sizes only: cheap even for a huge zip */
export function listZip(data: Uint8Array): { path: string; size: number }[] {
  const out: { path: string; size: number }[] = [];
  unzipSync(data, {
    filter: (f: UnzipFileInfo) => {
      if (wanted(f.name)) out.push({ path: f.name, size: f.originalSize });
      return false;
    },
  });
  return out;
}

function extractZip(data: Uint8Array): Promise<PackedFile[]> {
  const filter = (f: UnzipFileInfo) => wanted(f.name);
  const toList = (r: Record<string, Uint8Array>) =>
    Object.entries(r).map(([path, d]) => ({ path, data: d }));
  // fflate's async path needs a real Worker; tests run in plain Node
  if (typeof Worker === "undefined") return Promise.resolve(toList(unzipSync(data, { filter })));
  return new Promise((resolve, reject) =>
    unzip(data, { filter }, (err, r) => (err ? reject(err) : resolve(toList(r)))),
  );
}

const WORKER_BASE = asset("/engines/emulatorjs/data/compression/");

/** 7z and rar reuse the decoders EmulatorJS already ships and we self-host */
async function extractWithWorker(kind: "7z" | "rar", data: Uint8Array): Promise<PackedFile[]> {
  let url: string;
  if (kind === "7z") {
    url = `${WORKER_BASE}extract7z.js`;
  } else {
    const js = await (await fetch(`${WORKER_BASE}libunrar.js`)).text();
    const wasm = new URL(`${WORKER_BASE}libunrar.wasm`, location.href).href;
    const shim = `
      let queued = null, ready = false;
      const run = () => {
        if (!queued || !ready) return;
        try {
          const root = readRARContent([{ name: "a.rar", content: queued }], null, () => {});
          const walk = (e) => {
            if (!e) return;
            if (e.type === "file") postMessage({ t: 2, file: e.fullFileName, data: e.fileContent });
            else Object.keys(e.ls || {}).forEach((k) => walk(e.ls[k]));
          };
          walk(root);
          postMessage({ t: 1 });
        } catch (err) { postMessage({ t: 9, error: String(err) }); }
      };
      Module = {
        monitorRunDependencies: (left) => { if (left === 0) setTimeout(() => { ready = true; run(); }, 100); },
        onRuntimeInitialized: () => {},
        locateFile: () => ${JSON.stringify(wasm)},
      };
      ${js}
      onmessage = (e) => { queued = e.data; run(); };`;
    url = URL.createObjectURL(new Blob([shim], { type: "application/javascript" }));
  }
  const worker = new Worker(url);
  try {
    return await new Promise<PackedFile[]>((resolve, reject) => {
      const out: PackedFile[] = [];
      worker.onerror = () => reject(new ArchiveError("could not be unpacked"));
      worker.onmessage = (e) => {
        const m = e.data;
        if (!m) return;
        if (m.t === 2 && wanted(m.file)) out.push({ path: m.file, data: new Uint8Array(m.data) });
        else if (m.t === 1) resolve(out);
        else if (m.t === 9) reject(new ArchiveError("could not be unpacked"));
      };
      worker.postMessage(data);
    });
  } finally {
    worker.terminate();
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
  }
}

export async function extract(kind: ArchiveKind, data: Uint8Array): Promise<PackedFile[]> {
  try {
    const files = kind === "zip" ? await extractZip(data) : await extractWithWorker(kind, data);
    if (files.length === 0) throw new ArchiveError("is empty or password-protected");
    return files;
  } catch (e) {
    if (e instanceof ArchiveError) throw e;
    throw new ArchiveError("is damaged or password-protected");
  }
}
