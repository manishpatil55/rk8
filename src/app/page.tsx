import Link from "next/link";
import { Arcade } from "@/components/arcade/Arcade";
import { OUTLINE_SCRIPT } from "@/components/arcade/returning";
import { GameCard } from "@/components/games/GameCard";
import { countBySystem, getApprovedCount, getMostPlayed, getRecentlyInserted, getStaffPicks, type Game } from "@/lib/games";

/** library content only changes on moderation events, so this page can be cached */
export const revalidate = 300;

export default async function HomePage() {
  const [picks, recent, popular, count, perMachine] = await Promise.all([
    getStaffPicks(), getRecentlyInserted(), getMostPlayed(), getApprovedCount(), countBySystem(),
  ]);
  const free = mixMachines([...new Map([...picks, ...popular, ...recent].map((g) => [g.id, g])).values()]).slice(0, 12);

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: OUTLINE_SCRIPT }} />
      <Arcade free={perMachine}>
        {free.length > 0 && (
          <section aria-labelledby="free" className="pt-14">
            <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
              <h2 id="free" className="text-3xl">
                Free games, ready to play
              </h2>
              <Link href="/library" className="cmd-link font-semibold text-coin">
                See all {count}
              </Link>
            </div>
            <p className="mb-7 max-w-[60ch] text-dim">
              New games for old machines, given away by the people who made them.
            </p>
            <div className="rk8-shelf">
              {free.map((g) => (
                <GameCard key={g.id} game={g} />
              ))}
            </div>
          </section>
        )}
      </Arcade>
    </>
  );
}

/** deal them out one machine at a time, so the shelf shows the range */
function mixMachines(games: Game[]): Game[] {
  const piles = new Map<string, Game[]>();
  for (const g of games) piles.set(g.systemId, [...(piles.get(g.systemId) ?? []), g]);
  const out: Game[] = [];
  while (out.length < games.length)
    for (const pile of piles.values()) {
      const next = pile.shift();
      if (next) out.push(next);
    }
  return out;
}
