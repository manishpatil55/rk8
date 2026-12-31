import type { Metadata } from "next";
import { coverUrl } from "@/lib/site";
import Link from "next/link";
import { GameMedia } from "@/components/arcade/GameMedia";
import { CoverImage } from "@/components/games/CoverImage";
import { Page } from "@/components/ui/Page";
import { getSystem } from "@/config/systems.config";
import { getMostPlayed } from "@/lib/games";

// play counts drift continuously; a minute of staleness keeps this CDN-cacheable
export const revalidate = 60;

export const metadata: Metadata = {
  title: "Most played",
  description: "The free games on RK8 that get played the most.",
};

export default async function ChartsPage() {
  const games = (await getMostPlayed(50)).filter((g) => g.playCount > 0);
  return (
    <Page
      title="Most played"
      intro="The free games people start the most. Plays are counted, players are not."
      aside={<Link href="/library" className="cmd-link font-semibold text-coin">All free games</Link>}
    >
      {games.length === 0 ? (
        <p className="mt-8 text-lg">Nothing has been played yet. The first game you start goes to the top.</p>
      ) : (
        <ol className="mt-8 grid gap-x-12 md:grid-cols-2">
          {games.map((g, i) => (
            <li key={g.id} className="min-w-0 border-b">
              <Link href={`/play/${g.systemId}/${g.slug}`} className="group flex items-center gap-4 rounded-lg py-3">
                <span className={`w-8 shrink-0 text-lg font-bold tabular-nums ${i < 3 ? "text-coin" : "text-dim"}`}>{i + 1}</span>
                <span aria-hidden className="w-14 shrink-0">
                  <GameMedia systemId={g.systemId} title="">
                    {g.coverPath ? <CoverImage src={coverUrl({ id: g.id, coverPath: g.coverPath })} /> : <span />}
                  </GameMedia>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold group-hover:underline group-hover:underline-offset-4">{g.title}</span>
                  <span className="block truncate text-sm text-dim">
                    {getSystem(g.systemId)?.name.split(" / ")[0] ?? g.systemId}
                    {g.year ? `, ${g.year}` : ""}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums">
                  {g.playCount.toLocaleString("en")} {g.playCount === 1 ? "play" : "plays"}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Page>
  );
}
