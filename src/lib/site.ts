/**
 * rk8 comes in two builds. The full one runs on a server. The files-only one is
 * plain files for a host like GitHub Pages: no accounts, sharing or play counts,
 * and it can live in a folder of somebody's site (see scripts/build-site.mjs).
 */
export const FILES_ONLY = process.env.NEXT_PUBLIC_FILES_ONLY === "1";
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** the address of a file; `<Link>` and the router add the folder by themselves */
export const asset = (path: string) => `${BASE}${path}`;

export const REPO = "https://github.com/manishpatil55/rk8";

/** stored files keep their storage names in the files-only build */
export const coverUrl = (g: { id: string; coverPath: string }) =>
  asset(FILES_ONLY ? `/${g.coverPath}` : `/api/cover/${g.id}`);
export const romUrl = (g: { id: string; romPath: string }) =>
  asset(FILES_ONLY ? `/${g.romPath}` : `/api/rom/${g.id}`);
