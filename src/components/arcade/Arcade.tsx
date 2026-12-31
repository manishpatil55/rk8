"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BlobImage } from "@/components/BlobImage";
import { Icon } from "@/components/Icon";
import { AddButton } from "@/components/shelf/AddButton";
import { AddReport } from "@/components/shelf/AddReport";
import { GamesFolder } from "@/components/shelf/GamesFolder";
import { GameSettings } from "@/components/shelf/GameSettings";
import { busyText, playHref, useIntake } from "@/components/shelf/IntakeProvider";
import { ShelfCard } from "@/components/shelf/ShelfCard";
import { StoragePanel } from "@/components/shelf/StoragePanel";
import { Decode } from "@/components/ui/Decode";
import { Odometer } from "@/components/ui/Odometer";
import { liveryOf, liveryVars } from "@/config/liveries";
import { getSystem, SYSTEM_COUNT, SYSTEMS } from "@/config/systems.config";
import { listGames, onShelfChange, type ShelfGame } from "@/lib/client/shelf";
import { ago, duration } from "@/lib/client/words";
import { FilterRow, FilterSelect, type FilterOption } from "./Filter";
import { MachineWall, type FreeCounts } from "./MachineWall";
import { clearOutline, noteOutline } from "./returning";
import { Slot, SlotParade } from "./Slot";

type Sort = "recent" | "title" | "played";
const SORTS: Record<Sort, (a: ShelfGame, b: ShelfGame) => number> = {
  recent: (a, b) => (b.lastPlayedAt ?? b.addedAt) - (a.lastPlayedAt ?? a.addedAt),
  title: (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }),
  played: (a, b) => b.playSeconds - a.playSeconds,
};
const FAVOURITES = "favourites";
/** with fewer games than this there is nothing to search */
const MANY = 8;

/** The front page: the player's own games, or the invitation to put one in. */
export function Arcade({ free, children }: { free: FreeCounts; children: React.ReactNode }) {
  // null = still reading this browser's storage
  const [games, setGames] = useState<ShelfGame[] | null>(null);
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  /** the outline lies over the real shelf for a moment and fades off it */
  const [leaving, setLeaving] = useState(false);
  const hero = useRef<HTMLDivElement>(null);
  const tools = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const refresh = () => void listGames().then(setGames);
    refresh();
    return onShelfChange(refresh);
  }, []);
  const openSettings = useCallback((g: ShelfGame) => setSettingsFor(g.id), []);
  const closeSettings = useCallback(() => setSettingsFor(null), []);

  const last = games?.filter((g) => g.lastPlayedAt && g.systemId).sort(SORTS.recent)[0];
  const has = !!games && games.length > 0;

  // the outline goes in the same frame as the real shelf arrives, never before
  useLayoutEffect(() => {
    if (!games) return;
    if (clearOutline() && games.length > 0) setLeaving(true);
    noteOutline(
      games.length > 0
        ? {
            n: games.length, width: window.innerWidth, tools: tools.current?.offsetHeight ?? 0,
            ...(last && { wall: liveryOf(last.systemId).shell, hero: hero.current?.offsetHeight }),
          }
        : null,
    );
  }, [games, last]);

  return (
    <>
      <div ref={hero}>{last ? <CarryOn game={last} onSettings={openSettings} /> : <NoSignal small={has} />}</div>
      {!games && <div aria-hidden className="rk8-waiting-hero lit h-[var(--hero-h,24rem)] border-b-[1.5rem] border-surface-2" />}
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <AddReport />
        <div className="relative">
          {has && <MyShelf games={games} onSettings={openSettings} toolsRef={tools} />}
          {(!games || leaving) && <ShelfOutline onGone={leaving ? () => setLeaving(false) : undefined} />}
        </div>
        <GamesFolder />
        {children}
        <MachineWall games={games ?? []} free={free} />
        {has && <StoragePanel />}
      </div>
      <GameSettings game={games?.find((g) => g.id === settingsFor) ?? null} onClose={closeSettings} />
    </>
  );
}

/** the shelf's own shape, for the moment before it is read */
function ShelfOutline({ onGone }: { onGone?: () => void }) {
  return (
    <div
      aria-hidden onAnimationEnd={onGone}
      className={`pt-12 ${onGone ? "rk8-leave pointer-events-none absolute inset-0 overflow-hidden bg-bg" : "rk8-waiting"}`}
    >
      <div className="h-[var(--tools-h,5rem)]">
        <p className="font-display text-3xl leading-[1.12]">My games</p>
      </div>
      <div className="rk8-shelf rk8-ghosts">
        {Array.from({ length: 13 }, (_, i) => (
          <div key={i}>
            <div className="rk8-stand">
              <span className="rk8-media"><span className="rk8-ghost absolute inset-x-[14%] bottom-0 top-[14%]" /></span>
            </div>
            <span className="rk8-ghost mt-5 h-4 w-3/5" />
            <span className="rk8-ghost mt-2.5 h-3.5 w-2/5" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** nothing in the slot: the television is blue */
function NoSignal({ small }: { small: boolean }) {
  const { pickFolder, busy } = useIntake();
  return (
    <section className="rk8-newcomer lit" style={{ "--wall": "var(--color-signal)" } as React.CSSProperties}>
      <div className="mx-auto grid max-w-7xl items-end gap-x-12 gap-y-10 px-4 pt-10 md:grid-cols-[1.25fr_1fr] md:px-8 md:pt-14">
        <div className="self-center pb-9 md:pb-14">
          <h1 className="max-w-[11ch] text-[clamp(2.9rem,7.2vw,5.6rem)] leading-[1.02]">Put a game in</h1>
          <p className="mt-6 max-w-[46ch] text-lg text-white">
            A cartridge dump, a disc, an arcade set, a zip or a whole folder. RK8 works out which of {SYSTEM_COUNT}{" "}
            machines it belongs to and starts it. The file stays on this device.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <AddButton label="Choose files" className="rk8-btn-big max-sm:w-full" data-nav-first />
            <button type="button" className="rk8-btn-ghost rk8-btn-big max-sm:w-full" onClick={pickFolder} disabled={!!busy}>
              Choose a folder
            </button>
          </div>
          <p role="status" className="osd mt-6 min-h-7 text-lg max-md:hidden">
            <Decode text={busy ? busyText(busy) : "or drop them anywhere on this page"} />
          </p>
        </div>
        <div className={`-mb-6 ${small ? "max-md:hidden" : ""}`}>
          <SlotParade />
        </div>
      </div>
      <div className="h-6 bg-surface-2" />
    </section>
  );
}

/** the last game is still in the slot, and the room has its colours */
function CarryOn({ game, onSettings }: { game: ShelfGame; onSettings: (g: ShelfGame) => void }) {
  const router = useRouter();
  const system = getSystem(game.systemId!);
  const played = game.playSeconds >= 60 ? `, played for ${duration(game.playSeconds)}` : "";
  const colours = liveryVars(game.systemId);
  return (
    <section
      className="lit text-[var(--shell-ink)]"
      style={{ ...colours, "--wall": "var(--shell)" } as React.CSSProperties}
    >
      <div className="mx-auto grid max-w-7xl items-end gap-x-12 gap-y-8 px-4 pt-8 md:grid-cols-[1.25fr_1fr] md:px-8 md:pt-10">
        <div className="rk8-arrive self-center pb-9 md:pb-12">
          <h1 className="line-clamp-3 max-w-[16ch] break-words pb-1 text-[clamp(2.2rem,5.4vw,4.4rem)] leading-[1.06]">{game.title}</h1>
          <p className="mt-4 text-lg font-medium">
            {system?.name}
            {played}. Last time: {ago(game.lastPlayedAt!)}.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <Link href={playHref(game.id)} className="rk8-btn-primary rk8-btn-big" data-nav-first>
              Carry on
            </Link>
            <button type="button" className="rk8-btn-ghost rk8-btn-big" onClick={() => onSettings(game)}>
              Settings
            </button>
          </div>
        </div>
        <div className="-mb-6 max-md:hidden">
          <Slot systemId={game.systemId} title={game.title} on onPress={() => router.push(playHref(game.id))}>
            {game.cover && (
              <BlobImage blob={game.cover} alt="" className="h-full w-full object-cover" pixelated={!game.coverChosen} />
            )}
          </Slot>
        </div>
      </div>
      <div className="h-6 bg-surface-2" />
    </section>
  );
}

function MyShelf({
  games, onSettings, toolsRef,
}: {
  games: ShelfGame[]; onSettings: (g: ShelfGame) => void; toolsRef: React.Ref<HTMLDivElement>;
}) {
  const { pickFiles, pickFolder, busy } = useIntake();
  const [q, setQ] = useState("");
  const [only, setOnly] = useState("");
  const [sort, setSort] = useState<Sort>("recent");

  const options = useMemo(() => {
    const by = new Map<string, number>();
    for (const g of games) if (g.systemId) by.set(g.systemId, (by.get(g.systemId) ?? 0) + 1);
    const stars = games.filter((g) => g.favorite).length;
    const list: FilterOption[] = [{ value: "", label: "All", count: games.length }];
    if (stars > 0) list.push({ value: FAVOURITES, label: "Favourites", count: stars });
    if (by.size > 1)
      for (const s of SYSTEMS)
        if (by.has(s.id))
          list.push({ value: s.id, label: s.name.split(" / ")[0]!, count: by.get(s.id)!, color: liveryOf(s.id).shell });
    return list;
  }, [games]);

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return games
      .filter((g) => {
        if (only === FAVOURITES ? !g.favorite : only && g.systemId !== only) return false;
        const system = g.systemId ? getSystem(g.systemId) : undefined;
        const hay = `${g.title} ${system?.name ?? ""} ${system?.shortName ?? ""}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      })
      .sort(SORTS[sort]);
  }, [games, q, only, sort]);

  // the last game that matched a filter was removed while it was on
  useEffect(() => {
    if (!options.some((o) => o.value === only)) setOnly("");
  }, [only, options]);

  const many = games.length >= MANY;
  const choices = options.length > 1;
  return (
    <section aria-labelledby="my-games" className="pt-12">
      <div ref={toolsRef} className="pb-6">
        <div className="flex flex-wrap items-center gap-4">
          <h2 id="my-games" className="mr-auto text-3xl max-md:w-full">
            My games
          </h2>
          {(many || choices) && (
            <div className="grid grid-cols-2 gap-3 max-md:w-full md:flex">
              {many && (
                <input
                  type="search" value={q} onChange={(e) => setQ(e.target.value)}
                  placeholder="Search my games" aria-label="Search my games" className="rk8-input min-w-0 max-md:col-span-2 md:w-60"
                />
              )}
              {choices && <FilterSelect options={options} value={only} onChange={setOnly} label="Show" className={many ? "" : "col-span-2"} />}
              {many && (
                <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort by" className="rk8-input min-w-0">
                  <option value="recent">Last played</option>
                  <option value="title">A to Z</option>
                  <option value="played">Most played</option>
                </select>
              )}
            </div>
          )}
        </div>
        {choices && <FilterRow options={options} value={only} onChange={setOnly} label="Show" className="mt-6" />}
        {(q || only) && (
          <p role="status" className="mt-5 text-dim">
            <Odometer value={shown.length} /> of {games.length} games
          </p>
        )}
      </div>

      <div className="rk8-shelf">
        {!q && !only && (
          <div>
            <div className="rk8-stand">
              <button type="button" onClick={pickFiles} disabled={!!busy} className="block w-full" aria-label="Add games">
                <span className="rk8-media">
                  <span className="absolute inset-x-[7%] bottom-0 top-[12%] grid place-items-center rounded-t-lg border-[3px] border-b-0 border-dashed border-rim text-coin">
                    <Icon name="plus" size={44} />
                  </span>
                </span>
              </button>
            </div>
            <div className="pr-3 pt-4">
              <p className="font-semibold leading-snug">Add games</p>
              <button type="button" onClick={pickFolder} disabled={!!busy} className="cmd-link min-h-9 text-sm text-dim hover:text-white">
                Or a whole folder
              </button>
            </div>
          </div>
        )}
        {shown.map((g) => (
          <ShelfCard key={g.id} game={g} onSettings={onSettings} />
        ))}
      </div>
      {shown.length === 0 && (
        <div className="flex flex-col items-start gap-4">
          <p>None of your games match that.</p>
          <button type="button" className="rk8-btn-ghost" onClick={() => (setQ(""), setOnly(""))}>Show all games</button>
        </div>
      )}
    </section>
  );
}
