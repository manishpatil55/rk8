import type { Metadata } from "next";
import { getSystem } from "@/config/systems.config";
import type { Game } from "@/lib/games";
import { coverUrl } from "@/lib/site";

export function gameMeta(game: Game): Metadata {
  const title = `${game.title} for ${getSystem(game.systemId)?.name ?? game.systemId}`;
  const description = game.description || `Play ${game.title} in your browser.`;
  return {
    title,
    description,
    // a link to a game shows that game; one without a cover shows the site's picture
    ...(game.coverPath && {
      openGraph: {
        title, description, siteName: "RK8", type: "website",
        images: [coverUrl({ id: game.id, coverPath: game.coverPath })],
      },
    }),
  };
}
