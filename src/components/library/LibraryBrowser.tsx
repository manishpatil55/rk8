"use client";

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { FilterRow, FilterSelect, type FilterOption } from "@/components/arcade/Filter";
import { GameCard } from "@/components/games/GameCard";
import { Odometer } from "@/components/ui/Odometer";
import { Page } from "@/components/ui/Page";
import { liveryOf } from "@/config/liveries";
import { getSystem, SYSTEMS } from "@/config/systems.config";
import { FILES_ONLY } from "@/lib/site";

export interface LibraryGame {
  id: string;
  slug: string;
  title: string;
  altTitles: string | null;
  systemId: string;
  year: number | null;
  players: number | null;
  region: string | null;
  genre: string | null;
  coverPath: string | null;
  playCount: number;
}

const KEYS = ["q", "system", "genre", "players", "sort"] as const;
type Filters = Record<(typeof KEYS)[number], string>;
const EMPTY: Filters = { q: "", system: "", genre: "", players: "", sort: "" };

const byTitle = (a: LibraryGame, b: LibraryGame) => a.title.localeCompare(b.title, undefined, { numeric: true });
const SORTS: Record<string, (a: LibraryGame, b: LibraryGame) => number> = {
  "": (a, b) => b.playCount - a.playCount || byTitle(a, b),
  title: byTitle,
  year: (a, b) => (b.year ?? 0) - (a.year ?? 0) || byTitle(a, b),
};

const unique = <T extends string | number>(list: (T | null)[]): T[] =>
  [...new Set(list.filter((v): v is T => v !== null))].sort((a, b) =>
    String(a).localeCompare(String(b), undefined, { numeric: true }),
  );

/** The free games: search, a machine, a genre. What is chosen lives in the address. */
export function LibraryBrowser({ games }: { games: LibraryGame[] }) {
  const [f, setF] = useState<Filters>(EMPTY);
  // the page arrives with every game in it; an address with a choice in it narrows it down
  useLayoutEffect(() => {
    const asked = new URLSearchParams(window.location.search);
    if (KEYS.some((k) => asked.get(k))) setF(Object.fromEntries(KEYS.map((k) => [k, asked.get(k) ?? ""])) as Filters);
  }, []);
  const change = (next: Filters) => {
    setTouched(true);
    setF(next);
  };
  const set = (k: keyof Filters, v: string) => change({ ...f, [k]: v });

  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!touched) return;
    const next = new URLSearchParams(KEYS.flatMap((k) => (f[k] ? [[k, f[k]]] : [])));
    window.history.replaceState(null, "", window.location.pathname + (next.size ? `?${next}` : ""));
  }, [f, touched]);

  const machines = useMemo<FilterOption[]>(
    () => [
      { value: "", label: "All", count: games.length },
      ...SYSTEMS.flatMap((s) => {
        const count = games.filter((g) => g.systemId === s.id).length;
        return count ? [{ value: s.id, label: s.name.split(" / ")[0]!, count, color: liveryOf(s.id).shell }] : [];
      }),
    ],
    [games],
  );
  const genres = useMemo(() => unique(games.map((g) => g.genre)), [games]);
  const players = useMemo(() => unique(games.map((g) => g.players)), [games]);

  const shown = useMemo(() => {
    const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
    return games
      .filter((g) => {
        if (f.system && g.systemId !== f.system) return false;
        if (f.genre && g.genre !== f.genre) return false;
        if (f.players && String(g.players) !== f.players) return false;
        const hay = `${g.title} ${g.altTitles ?? ""} ${g.genre ?? ""} ${getSystem(g.systemId)?.name ?? ""}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      })
      .sort(SORTS[f.sort] ?? SORTS[""]);
  }, [games, f]);

  return (
    <Page
      title="Free games"
      intro="New games for old machines, given away by the people who made them. Press one and it plays."
    >
      <div className="mt-8 grid grid-cols-2 gap-3 md:flex">
        <input
          type="search" value={f.q} onChange={(e) => set("q", e.target.value)}
          placeholder="Search free games" aria-label="Search free games" className="rk8-input col-span-2 min-w-0 md:flex-1"
        />
        <FilterSelect options={machines} value={f.system} onChange={(v) => set("system", v)} label="Machine" />
        {genres.length > 1 && (
          <select value={f.genre} onChange={(e) => set("genre", e.target.value)} aria-label="Kind of game" className="rk8-input min-w-0">
            <option value="">Any kind</option>
            {genres.map((g) => <option key={g}>{g}</option>)}
          </select>
        )}
        {players.length > 1 && (
          <select value={f.players} onChange={(e) => set("players", e.target.value)} aria-label="Players" className="rk8-input min-w-0">
            <option value="">Any players</option>
            {players.map((p) => <option key={p} value={p}>{p === 1 ? "1 player" : `${p} players`}</option>)}
          </select>
        )}
        <select value={f.sort} onChange={(e) => set("sort", e.target.value)} aria-label="Sort by" className="rk8-input min-w-0">
          {/* plays are only counted where there is a server */}
          {!FILES_ONLY && <option value="">Most played</option>}
          <option value={FILES_ONLY ? "" : "title"}>A to Z</option>
          <option value="year">Newest first</option>
        </select>
      </div>
      <FilterRow options={machines} value={f.system} onChange={(v) => set("system", v)} label="Machine" className="mt-5" />

      <p role="status" className="mb-4 mt-6 text-dim">
        <Odometer value={shown.length} /> {shown.length === 1 ? "game" : "games"}
      </p>
      {shown.length > 0 ? (
        <div className="rk8-shelf">
          {shown.map((g) => <GameCard key={g.id} game={g} />)}
        </div>
      ) : (
        <div className="flex flex-col items-start gap-4">
          <p>No free game matches that.</p>
          <button type="button" className="rk8-btn-ghost" onClick={() => change(EMPTY)}>Show all games</button>
        </div>
      )}
    </Page>
  );
}
