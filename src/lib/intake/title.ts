/**
 * File name → something you would print on a shelf label.
 * Handles the two naming habits old dumps use: "Name (USA) (Rev 1)" and
 * "Name (U) [!]".
 */

export interface TitleInfo {
  title: string;
  region: string | null;
  /** 1-based disc/disk/side number when the name carries one */
  disc: number | null;
}

const REGIONS: Record<string, string> = {
  usa: "USA", u: "USA", us: "USA",
  europe: "Europe", e: "Europe", eu: "Europe",
  japan: "Japan", j: "Japan", jp: "Japan",
  world: "World", w: "World",
  korea: "Korea", k: "Korea",
  brazil: "Brazil", b: "Brazil",
  germany: "Germany", g: "Germany",
  france: "France", f: "France",
  spain: "Spain", s: "Spain",
  italy: "Italy", i: "Italy",
  australia: "Australia", a: "Australia",
  asia: "Asia",
};

const DISC_RE = /[\s_-]*[([]?\b(?:disc|disk|cd|side)[\s_-]*([0-9]{1,2}|[a-d])\b(?:\s*of\s*\d+)?[)\]]?/i;

export function stripExtension(name: string): string {
  return name.replace(/(?!^)\.[a-z0-9]{1,6}$/i, "");
}

export function extensionOf(name: string): string {
  const m = /(?!^)\.[a-z0-9]{1,6}$/i.exec(name);
  return m ? m[0].toLowerCase() : "";
}

export function basename(path: string): string {
  return path.slice(Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1);
}

export function discNumber(name: string): number | null {
  const m = DISC_RE.exec(stripExtension(name));
  if (!m) return null;
  const v = m[1]!.toLowerCase();
  return /\d/.test(v) ? parseInt(v, 10) : v.charCodeAt(0) - 96;
}

export function parseTitle(fileName: string): TitleInfo {
  const raw = stripExtension(basename(fileName));
  const disc = discNumber(raw);

  let region: string | null = null;
  for (const m of raw.matchAll(/\(([^)]*)\)/g)) {
    const hit = m[1]!.split(",").map((p) => REGIONS[p.trim().toLowerCase()]).find(Boolean);
    if (hit) {
      region = hit;
      break;
    }
  }

  let t = raw
    .replace(DISC_RE, " ")
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/_/g, " ");
  // "some.game.name" but not "Dr. Something" or "v1.2"
  if (!/\s/.test(t.trim()) && (t.match(/\./g)?.length ?? 0) >= 2) t = t.replace(/\./g, " ");
  t = t
    .replace(/^\s*\d{3,4}\s*-\s+/, "") // "0123 - Name" collection numbering
    .replace(/\s+/g, " ")
    .replace(/[\s-]+$/, "")
    .trim();
  // "Name, The - Subtitle" → "The Name - Subtitle"
  t = t.replace(/^(.+?), (The|A|An|Le|La|Les|Der|Die|Das|El)(?= - |$)/, "$2 $1");

  return { title: t || raw.trim() || "untitled", region, disc };
}

/** a name every emulated file system accepts, with the extension kept */
export function safeFileName(name: string): string {
  const base = stripExtension(basename(name))
    .normalize("NFKD")
    .replace(/[^\w .()\-]+/g, "_")
    .replace(/\s+/g, " ")
    .replace(/^[ .]+|[ .]+$/g, "")
    .slice(0, 80);
  return `${base || "game"}${extensionOf(name)}`;
}
