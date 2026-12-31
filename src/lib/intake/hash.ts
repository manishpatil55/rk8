const hex = (d: ArrayBuffer) =>
  Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");

export async function sha1Hex(data: ArrayBuffer): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-1", data));
}

const FULL_HASH_LIMIT = 64 * 1024 * 1024;
const SAMPLE = 1024 * 1024;
const SAMPLES = 8;

/**
 * Stable identity of one file. Up to 64 MB it is the plain SHA-256, the same
 * key rk8 has always used for saves. Beyond that, hashing a whole disc would
 * mean holding it all in memory, so size plus eight spread-out 1 MB samples
 * stand in for it.
 */
export async function fileFingerprint(blob: Blob): Promise<string> {
  if (blob.size <= FULL_HASH_LIMIT)
    return hex(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
  const step = Math.floor((blob.size - SAMPLE) / (SAMPLES - 1));
  const parts: BlobPart[] = [`rk8-sampled:${blob.size}:`];
  for (let i = 0; i < SAMPLES; i++) parts.push(blob.slice(i * step, i * step + SAMPLE));
  return hex(await crypto.subtle.digest("SHA-256", await new Blob(parts).arrayBuffer()));
}

/** identity of a game that may span several files (tracks, discs) */
export async function gameFingerprint(files: { name: string; blob: Blob }[]): Promise<string> {
  if (files.length === 1) return fileFingerprint(files[0]!.blob);
  const each: string[] = [];
  for (const f of files) each.push(await fileFingerprint(f.blob));
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(each.sort().join())));
}
