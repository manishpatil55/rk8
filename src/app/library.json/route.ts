import { listApprovedGames } from "@/lib/games";
import { coverUrl } from "@/lib/site";

/** The free games, just enough of each to find it by name. Changes as rarely as
 *  the library page does. */
export const dynamic = "force-static";
export const revalidate = 300;

export interface FoundGame {
  id: string;
  slug: string;
  title: string;
  systemId: string;
  /** address of its picture */
  cover: string | null;
}

export async function GET() {
  const games = await listApprovedGames();
  return Response.json(
    games.map((g): FoundGame => ({
      id: g.id, slug: g.slug, title: g.title, systemId: g.systemId, cover: g.coverPath && coverUrl({ id: g.id, coverPath: g.coverPath }),
    })),
  );
}
