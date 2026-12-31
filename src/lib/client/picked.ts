"use client";

import type { IntakeFile } from "@/lib/intake/collect";

/** Turns a drop, a file picker or a folder picker into one flat list of files. */

export function filesFromInput(list: FileList | File[]): IntakeFile[] {
  return Array.from(list, (f) => ({ path: f.webkitRelativePath || f.name, blob: f }));
}

/** Folders only show up through the entry API, and only while the drop event is
 *  still being handled: collect the entries first, read them afterwards. */
export function filesFromDrop(data: DataTransfer): Promise<IntakeFile[]> {
  const entries = Array.from(data.items)
    .filter((i) => i.kind === "file")
    .map((i) => i.webkitGetAsEntry?.() ?? null);
  if (entries.length === 0 || entries.some((e) => e === null))
    return Promise.resolve(filesFromInput(data.files));
  return (async () => {
    const out: IntakeFile[] = [];
    for (const e of entries) await walk(e!, out);
    return out;
  })();
}

async function walk(entry: FileSystemEntry, out: IntakeFile[]): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File | null>((resolve) =>
      (entry as FileSystemFileEntry).file(resolve, () => resolve(null)),
    );
    if (file) out.push({ path: entry.fullPath.replace(/^\//, ""), blob: file });
    return;
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  // a folder arrives in batches of up to 100; an empty batch means the end
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve) =>
      reader.readEntries(resolve, () => resolve([])),
    );
    if (batch.length === 0) return;
    for (const e of batch) await walk(e, out);
  }
}
