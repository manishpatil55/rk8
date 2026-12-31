import { SYSTEMS, systemsForExtension } from "@/config/systems.config";
import { extensionOf } from "./title";

/**
 * What is this file? Contents first, name second: people's files are often
 * renamed, and ".bin" or ".iso" alone says nothing.
 *
 *   system      a machine we can run. `sure` is false when the player should
 *               confirm; candidates are ordered best guess first.
 *   unsupported we know what it is, and a browser can't run it (yet).
 *   unknown     no idea.
 */
export type Verdict =
  | { kind: "system"; systemId: string | null; sure: boolean; candidates: string[] }
  | { kind: "unsupported"; what: string }
  | { kind: "unknown" };

const HEAD_BYTES = 0x10400; // covers the SNES HiROM header behind a copier header

const sure = (systemId: string): Verdict => ({
  kind: "system",
  systemId,
  sure: true,
  candidates: [systemId],
});
const unsupported = (what: string): Verdict => ({ kind: "unsupported", what });

export async function readBytes(blob: Blob, offset: number, length: number): Promise<Uint8Array> {
  return new Uint8Array(await blob.slice(offset, offset + length).arrayBuffer());
}

export const ascii = (b: Uint8Array, off: number, len: number): string => {
  let s = "";
  for (let i = off; i < off + len && i < b.length; i++) s += String.fromCharCode(b[i]!);
  return s;
};
const has = (b: Uint8Array, off: number, s: string) => ascii(b, off, s.length) === s;
const bytes = (b: Uint8Array, off: number, ...v: number[]) => v.every((x, i) => b[off + i] === x);

/* ── discs ──────────────────────────────────────────────────────────────── */

interface DiscLayout {
  sector: number;
  data: number;
}

/** raw 2352-byte sectors start with a fixed 12-byte sync mark */
export function rawSectorLayout(b: Uint8Array): DiscLayout | null {
  const sync = b[0] === 0 && b[11] === 0 && b.slice(1, 11).every((x) => x === 0xff);
  return sync ? { sector: 2352, data: b[15] === 2 ? 24 : 16 } : null;
}

/** reads the machine's own marking from a data track / disc image */
export async function identifyDisc(blob: Blob, start = 0): Promise<Verdict | null> {
  const head = await readBytes(blob, start, 0x200);
  const layout = rawSectorLayout(head) ?? { sector: 2048, data: 0 };
  const sector = (n: number, len: number) =>
    readBytes(blob, start + n * layout.sector + layout.data, len);

  const boot = await sector(0, 0x100);
  if (has(boot, 0, "SEGADISCSYSTEM") || has(boot, 0, "SEGABOOTDISC") || has(boot, 0, "SEGADISC"))
    return sure("segacd");
  if (has(boot, 0, "SEGA SEGASATURN")) return sure("saturn");
  if (has(boot, 0, "SEGA SEGAKATANA")) return unsupported("a Dreamcast disc");
  if (bytes(boot, 0, 0x01, 0x5a, 0x5a, 0x5a, 0x5a, 0x5a)) return sure("3do");
  if (bytes(boot, 0x1c, 0xc2, 0x33, 0x9f, 0x3d)) return unsupported("a GameCube disc");
  if (bytes(boot, 0x18, 0x5d, 0x1c, 0x9e, 0xa3)) return unsupported("a Wii disc");

  // NEC discs carry their name in the first sectors of the data track
  for (const n of [0, 1]) {
    const s = ascii(await sector(n, 0x80), 0, 0x80);
    if (s.includes("PC Engine CD-ROM SYSTEM")) return sure("pcecd");
    if (s.includes("PC-FX:Hu_CD-ROM")) return sure("pcfx");
  }

  // ISO 9660: the volume descriptor names the system it was mastered for
  const pvd = await sector(16, 0x60);
  if (has(pvd, 1, "CD001")) {
    const id = ascii(pvd, 8, 32).trim();
    if (id.startsWith("PSP GAME")) return sure("psp");
    if (id.startsWith("PLAYSTATION")) {
      // SYSTEM.CNF sits near the front: BOOT2 is PlayStation 2, BOOT is 1
      const front = ascii(await readBytes(blob, start, 0x100000), 0, 0x100000);
      return /BOOT2\s*=/.test(front) || blob.size > 900 * 1024 * 1024
        ? unsupported("a PlayStation 2 disc")
        : sure("psx");
    }
  }
  if (has(await readBytes(blob, 0x10000, 20), 0, "MICROSOFT*XBOX*MEDIA"))
    return unsupported("an Xbox disc");
  return null;
}

/* ── cartridges, tapes, disks ───────────────────────────────────────────── */

function snesHeader(b: Uint8Array, size: number): boolean {
  const copier = size % 1024 === 512 ? 512 : 0;
  return [0x7fc0, 0xffc0].some((o) => {
    const at = o + copier;
    if (at + 0x20 > b.length) return false;
    const inverse = b[at + 0x1c]! | (b[at + 0x1d]! << 8);
    const sum = b[at + 0x1e]! | (b[at + 0x1f]! << 8);
    return (inverse ^ sum) === 0xffff && sum !== 0 && inverse !== 0;
  });
}

function identifyCartridge(b: Uint8Array, size: number, ext: string): Verdict | null {
  if (has(b, 0, "NES\x1a") || has(b, 0, "UNIF")) return sure("nes");
  if (has(b, 0, "FDS\x1a") || has(b, 0, "\x01*NINTENDO-HVC*")) return sure("fds");
  if (bytes(b, 0x104, 0xce, 0xed, 0x66, 0x66)) return sure(b[0x143]! & 0x80 ? "gbc" : "gb");
  if (bytes(b, 0xc0, 0x24, 0xff, 0xae, 0x51)) return sure("nds");
  if (bytes(b, 0x04, 0x24, 0xff, 0xae, 0x51)) return sure("gba");
  if (
    bytes(b, 0, 0x80, 0x37, 0x12, 0x40) ||
    bytes(b, 0, 0x37, 0x80, 0x40, 0x12) ||
    bytes(b, 0, 0x40, 0x12, 0x37, 0x80)
  )
    return sure("n64");
  if (has(b, 0x100, "SEGA 32X")) return sure("sega32x");
  if (has(b, 0x100, "SEGA") || has(b, 0x101, "SEGA")) return sure("genesis");
  if (ext === ".smd" && bytes(b, 8, 0xaa, 0xbb)) return sure("genesis");
  for (const at of [0x7ff0, 0x3ff0, 0x1ff0])
    if (has(b, at, "TMR SEGA")) return sure((b[at + 15]! >> 4) >= 5 ? "gamegear" : "sms");
  if (has(b, 0, "LYNX")) return sure("lynx");
  if (has(b, 1, "ATARI7800")) return sure("atari7800");
  if (has(b, 0, "COPYRIGHT BY SNK") || has(b, 0, " LICENSED BY SNK")) return sure("ngp");
  if (has(b, 0, "IWAD")) return sure("doom");
  if (has(b, 0, "PWAD")) return unsupported("a DOOM add-on, which needs the full game file it extends");
  if (/^[FCZ]WS/.test(ascii(b, 0, 3))) return sure("flash");
  if (has(b, 0, "C64 CARTRIDGE") || has(b, 0, "C64-TAPE-RAW") || has(b, 0, "C64S tape"))
    return sure("c64");
  if (has(b, 0, "CAPS") || (has(b, 0, "DOS") && size === 901_120)) return sure("amiga");
  if (has(b, 0, "CISO")) return sure("psp");
  if (has(b, 0, "\0PBP")) {
    // the PSP wraps PS1 discs in the same container; PSISOIMG gives them away
    const psar = b[0x24]! | (b[0x25]! << 8) | (b[0x26]! << 16) | (b[0x27]! << 24);
    return psar > 0 && psar + 8 < b.length && /^PS(ISO|TITLE)IMG/.test(ascii(b, psar, 10))
      ? sure("psx")
      : null;
  }
  if (has(b, 0x100, "NCSD") || has(b, 0x100, "NCCH")) return unsupported("a Nintendo 3DS game");
  if (has(b, 0, "PFS0") || has(b, 0x100, "HEAD")) return unsupported("a Nintendo Switch game");
  if (snesHeader(b, size) && [".sfc", ".smc", ".swc", ".fig", ".bin", ""].includes(ext))
    return sure("snes");
  return null;
}

/** things people will try, that no browser emulator runs well today */
const UNSUPPORTED_EXT: Record<string, string> = {
  ".gdi": "a Dreamcast disc", ".cdi": "a Dreamcast disc",
  ".gcm": "a GameCube disc", ".gcz": "a GameCube disc", ".rvz": "a GameCube or Wii disc",
  ".wbfs": "a Wii disc", ".wia": "a Wii disc", ".wux": "a Wii U disc", ".wud": "a Wii U disc",
  ".3ds": "a Nintendo 3DS game", ".cia": "a Nintendo 3DS game", ".cci": "a Nintendo 3DS game",
  ".nsp": "a Nintendo Switch game", ".xci": "a Nintendo Switch game",
  ".xiso": "an Xbox disc", ".xex": "an Xbox 360 game",
  ".pkg": "a PlayStation 3 or 4 package", ".vpk": "a PS Vita game",
  ".apk": "an Android app", ".ipa": "an iPhone app",
  ".msi": "a Windows installer",
};

/** 2600 carts have no header, but they do have very typical sizes */
const ATARI_2600_SIZES = new Set([2048, 4096, 8192, 10_240, 12_288, 16_384, 32_768]);

const DISC_EXT = new Set([".iso", ".bin", ".img", ".mdf"]);
/** extensions one machine owns; the rest are shared and need a look inside */
const SHARED_EXT = new Set([".bin", ".rom", ".iso", ".img", ".chd", ".cue", ".ccd", ".m3u", ".toc", ".zip", ".7z", ".pbp", ".prg", ".tap", ".d64", ".d71", ".d81", ".g64", ".crt"]);

export async function identify(name: string, blob: Blob): Promise<Verdict> {
  const ext = extensionOf(name);
  const head = await readBytes(blob, 0, HEAD_BYTES);

  const cart = identifyCartridge(head, blob.size, ext);
  if (cart) return cart;

  if (DISC_EXT.has(ext) || rawSectorLayout(head)) {
    const disc = await identifyDisc(blob);
    if (disc) return disc;
  }

  if (has(head, 0, "MZ")) {
    const pe = head[0x3c]! | (head[0x3d]! << 8);
    if (has(head, pe, "PE\0\0") || has(head, pe, "NE"))
      return unsupported("a Windows program (only DOS games run here)");
    return sure("dos");
  }

  const bad = UNSUPPORTED_EXT[ext];
  if (bad) return unsupported(bad);

  const candidates = systemsForExtension(ext).map((s) => s.id);
  if (candidates.length === 0) return { kind: "unknown" };
  if (candidates.length === 1 && !SHARED_EXT.has(ext)) return sure(candidates[0]!);

  if (ext === ".bin" && ATARI_2600_SIZES.has(blob.size)) move(candidates, "atari2600");
  // a raw data track that no known machine signed: only disc systems make sense
  if (rawSectorLayout(head)) {
    const discs = candidates.filter((id) => SYSTEMS.find((s) => s.id === id)?.media === "disc");
    if (discs.length > 0) return { kind: "system", systemId: null, sure: false, candidates: discs };
  }
  // Commodore disks and tapes rarely say which machine; the C64 outsold the rest
  if (candidates.includes("c64")) {
    move(candidates, "c64");
    return { kind: "system", systemId: "c64", sure: true, candidates };
  }
  return { kind: "system", systemId: null, sure: false, candidates };
}

function move(list: string[], id: string) {
  const i = list.indexOf(id);
  if (i > 0) list.unshift(...list.splice(i, 1));
}
