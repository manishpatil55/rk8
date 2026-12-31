import Link from "next/link";
import { GameMedia } from "@/components/arcade/GameMedia";
import { CoverImage } from "@/components/games/CoverImage";
import { getSystem } from "@/config/systems.config";
import { coverUrl } from "@/lib/site";

interface GameCardData {
  id: string;
  slug: string;
  title: string;
  systemId: string;
  coverPath: string | null;
  year: number | null;
  playCount: number;
}

/** a free game from the library, on the same shelf as the player's own */
export function GameCard({ game }: { game: GameCardData }) {
  const system = getSystem(game.systemId);
  return (
    <div>
      <div className="rk8-stand">
        <Link href={`/play/${game.systemId}/${game.slug}`} className="block" aria-label={`Play ${game.title}`}>
          <GameMedia systemId={game.systemId} title={game.title}>
            {game.coverPath && <CoverImage src={coverUrl({ id: game.id, coverPath: game.coverPath })} />}
          </GameMedia>
        </Link>
      </div>
      <div className="pr-3 pt-4">
        <p className="line-clamp-2 text-balance font-semibold leading-snug">{game.title}</p>
        <p className="mt-0.5 truncate text-sm text-dim">
          {system?.name.split(" / ")[0] ?? game.systemId}
          {game.year ? `, ${game.year}` : ""}
        </p>
      </div>
    </div>
  );
}
