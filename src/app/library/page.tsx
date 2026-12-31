import { LibraryBrowser } from "@/components/library/LibraryBrowser";
import { listApprovedGames } from "@/lib/games";

/** library changes only on moderation events — ISR keeps it CDN-cacheable */
export const revalidate = 300;

export const metadata = {
  title: "Free games",
  description: "Free, openly licensed games for old consoles, handhelds and computers. They play in the browser.",
};

export default async function LibraryPage() {
  const games = await listApprovedGames();
  const items = games.map((g) => ({
    id: g.id,
    slug: g.slug,
    title: g.title,
    altTitles: g.altTitles,
    systemId: g.systemId,
    year: g.year,
    players: g.players,
    region: g.region,
    genre: g.genre,
    coverPath: g.coverPath,
    playCount: g.playCount,
  }));

  return <LibraryBrowser games={items} />;
}
