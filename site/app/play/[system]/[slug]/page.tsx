import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GamePage } from "@/components/library/GamePage";
import { getSystem } from "@/config/systems.config";
import { gameMeta } from "@/lib/game-meta";
import { getGameBySlug, getRelatedGames, listApprovedGames } from "@/lib/games";

/** The files-only build: every free game's page is written out beforehand. */
export const dynamicParams = false;
export const generateStaticParams = async () =>
  (await listApprovedGames()).map((g) => ({ system: g.systemId, slug: g.slug }));

type Props = { params: Promise<{ system: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { system, slug } = await params;
  const game = await getGameBySlug(system, slug);
  return game ? gameMeta(game) : {};
}

export default async function PlayPage({ params }: Props) {
  const { system: systemId, slug } = await params;
  const system = getSystem(systemId);
  const game = await getGameBySlug(systemId, slug);
  if (!system || !game) notFound();
  return <GamePage game={game} system={system} related={await getRelatedGames(game)} signedIn={false} />;
}
