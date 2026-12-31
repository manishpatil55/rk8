"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FoundGame } from "@/app/library.json/route";
import { GameMedia } from "@/components/arcade/GameMedia";
import { BlobImage } from "@/components/BlobImage";
import { CoverImage } from "@/components/games/CoverImage";
import { Icon } from "@/components/Icon";
import { playHref } from "@/components/shelf/IntakeProvider";
import { getSystem, SYSTEMS } from "@/config/systems.config";
import { best } from "@/lib/client/search";
import { listGames, type ShelfGame } from "@/lib/client/shelf";
import { asset, FILES_ONLY } from "@/lib/site";

interface Hit {
  key: string;
  href: string;
  title: string;
  sub: string;
  /** which machine's plastic it is drawn in; pages have none */
  systemId?: string | null;
  cover?: { blob: Blob; pixelated: boolean } | { src: string };
}

const PAGES: Hit[] = [
  { key: "p1", title: "My games", sub: "Your shelf", href: "/" },
  { key: "p2", title: "Free games", sub: "Play straight away", href: "/library" },
  { key: "p4", title: "Controls", sub: "Change the keys", href: "/controls" },
  { key: "p5", title: "BIOS files", sub: "For the few machines that need one", href: "/bios" },
  ...(FILES_ONLY ? [] : [
    { key: "p3", title: "Most played", sub: "Free games by plays", href: "/charts" },
    { key: "p6", title: "Share a game you made", sub: "Contribute", href: "/contribute" },
  ]),
];
const nameOf = (id: string | null) => (id ? getSystem(id)?.name.split(" / ")[0] ?? id : "Which machine?");

const mine = (g: ShelfGame): Hit => ({
  key: g.id, title: g.title, sub: nameOf(g.systemId), systemId: g.systemId,
  href: g.systemId ? playHref(g.id) : "/",
  cover: g.cover && { blob: g.cover, pixelated: !g.coverChosen },
});
const free = (g: FoundGame): Hit => ({
  key: g.id, title: g.title, sub: nameOf(g.systemId), systemId: g.systemId,
  href: `/play/${g.systemId}/${g.slug}`,
  cover: g.cover ? { src: g.cover } : undefined,
});
const MACHINES: Hit[] = SYSTEMS.map((s) => ({
  key: `m-${s.id}`, title: s.name, sub: `From ${s.yearIntro}`, systemId: s.id, href: `/machine/${s.id}`,
}));

/** Finds a game, a machine or a page. Rolls out of its icon in the header. */
export function Search() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [shelf, setShelf] = useState<Hit[]>([]);
  /** null until the list has come */
  const [library, setLibrary] = useState<Hit[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const show = useCallback(() => {
    setQ("");
    setPicked(null);
    setOpen(true);
    void listGames().then((list) =>
      setShelf(list.sort((a, b) => (b.lastPlayedAt ?? b.addedAt) - (a.lastPlayedAt ?? a.addedAt)).map(mine)),
    );
    fetch(asset("/library.json"))
      .then((r) => r.json())
      .then((list: FoundGame[]) => setLibrary(list.map(free)))
      // offline: your own games and the machines are still found
      .catch(() => setLibrary((now) => now ?? []));
  }, []);
  const hide = useCallback(() => dialog.current?.close(), []);
  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    field.current?.focus();
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      if (dialog.current?.open) hide();
      else show();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show, hide]);

  const groups = useMemo(() => {
    const words = (h: Hit): [string, string] => [h.title, `${h.sub} ${h.systemId ? getSystem(h.systemId)?.shortName ?? "" : ""}`];
    const find = (list: Hit[], limit: number) => best(list, q, words, limit);
    const all: [string, Hit[]][] = q.trim()
      ? [["My games", find(shelf, 5)], ["Free games", find(library ?? [], 6)], ["Machines", find(MACHINES, 5)], ["Pages", find(PAGES, 3)]]
      : [["Played last", shelf.slice(0, 5)], ["Pages", PAGES]];
    return all.filter(([, hits]) => hits.length > 0);
  }, [q, shelf, library]);
  const flat = groups.flatMap(([, hits]) => hits);
  const now = flat.find((h) => h.key === picked) ?? flat[0];

  const step = (e: React.KeyboardEvent) => {
    const by = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (by) {
      e.preventDefault();
      const links = [...dialog.current!.querySelectorAll<HTMLElement>("[data-hit]")];
      const at = links.indexOf(document.activeElement as HTMLElement);
      if (at + by < 0) field.current?.focus();
      else links[Math.min(at + by, links.length - 1)]?.focus();
    } else if (document.activeElement !== field.current && (e.key.length === 1 && e.key !== " " || e.key === "Backspace") && !e.metaKey && !e.ctrlKey) {
      // typing goes on where it left off
      field.current?.focus();
    }
  };

  return (
    <>
      <button type="button" onClick={show} aria-label="Search" aria-expanded={open} className="grid h-11 w-11 place-items-center text-dim hover:text-white">
        <Icon name="search" />
      </button>
      <dialog
        ref={dialog} aria-label="Search" onKeyDown={step}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === dialog.current && hide()}
        className="fixed inset-x-0 top-2 mx-auto mb-0 mt-0 max-h-none w-full max-w-7xl overflow-visible bg-transparent px-4 text-text md:px-8"
      >
        {open && (
          <div className="rk8-unroll ml-auto max-w-3xl overflow-hidden rounded-xl bg-surface">
            <form
              className="flex items-center gap-1 pr-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (!now) return;
                hide();
                router.push(now.href);
              }}
            >
              <input
                ref={field} type="search" value={q} aria-label="Search games, machines and pages"
                placeholder="A game, a machine, a page" autoComplete="off" spellCheck={false} enterKeyHint="go"
                className="h-14 min-w-0 flex-1 rounded-xl bg-transparent px-5 text-lg placeholder:text-dim placeholder:opacity-100 focus-visible:-outline-offset-3 [&::-webkit-search-cancel-button]:hidden"
                onChange={(e) => {
                  setQ(e.target.value);
                  setPicked(null);
                }}
              />
              <button type="button" data-nav-back onClick={hide} aria-label="Close search" className="grid h-11 w-11 place-items-center text-dim hover:text-white">
                <Icon name="close" />
              </button>
            </form>
            <div className="grid h-[min(27rem,calc(100dvh-9rem))] border-t md:grid-cols-[1fr_15rem]">
              <div className="min-h-0 overflow-y-auto overscroll-contain p-2">
                {groups.map(([name, hits]) => (
                  <section key={name} aria-label={name} className="pb-2">
                    <h2 className="px-3 pb-1 pt-2 font-sans text-sm font-semibold text-dim">{name}</h2>
                    {hits.map((h) => (
                      <Link
                        key={h.key} href={h.href} data-hit onClick={hide}
                        onFocus={() => setPicked(h.key)} onPointerMove={() => setPicked(h.key)}
                        className={`flex min-h-13 items-center gap-3 rounded-lg px-3 py-1.5 focus-visible:-outline-offset-3 ${h === now ? "bg-surface-3" : ""}`}
                      >
                        {h.systemId !== undefined && (
                          <span aria-hidden className="w-10 shrink-0">
                            <GameMedia systemId={h.systemId} title=""><Cover hit={h} /></GameMedia>
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{h.title}</span>
                          <span className="block truncate text-sm text-dim">{h.sub}</span>
                        </span>
                      </Link>
                    ))}
                  </section>
                ))}
                {flat.length === 0 && (
                  <p className="px-3 py-4">
                    {library ? "Nothing here is called that. Try part of the name, or the machine." : "Looking through the free games"}
                  </p>
                )}
              </div>
              {/* what the title on the left looks like */}
              <div aria-hidden className="hidden content-end bg-surface-2 px-6 pb-6 md:grid">
                {now && (
                  <div key={now.key} className="rk8-arrive">
                    {now.systemId !== undefined && <GameMedia systemId={now.systemId} title={now.title}>{now.cover && <Cover hit={now} />}</GameMedia>}
                    <p className="mt-4 line-clamp-3 text-lg font-semibold leading-snug">{now.title}</p>
                    <p className="mt-1 text-dim">{now.sub}</p>
                  </div>
                )}
              </div>
            </div>
            <p role="status" className="sr-only">{q && library ? `${flat.length} found` : ""}</p>
          </div>
        )}
      </dialog>
    </>
  );
}

function Cover({ hit }: { hit: Hit }) {
  if (!hit.cover) return <span />;
  return "blob" in hit.cover
    ? <BlobImage blob={hit.cover.blob} alt="" className="h-full w-full object-cover" pixelated={hit.cover.pixelated} />
    : <CoverImage src={hit.cover.src} />;
}
