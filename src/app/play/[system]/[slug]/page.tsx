import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GamePage } from "@/components/library/GamePage";
import { Page } from "@/components/ui/Page";
import { getSystem } from "@/config/systems.config";
import { gameMeta } from "@/lib/game-meta";
import { getGameBySlug, getRelatedGames } from "@/lib/games";
import { isDmcaSuspended } from "@/lib/reports";
import { getCurrentUser } from "@/lib/auth/guards";

// dynamic, not ISR: a game past its 72h DMCA deadline must show the tombstone
// on this render (not a cached player that then 451s on the ROM fetch). The
// check below is a single indexed read — the actual status flip is deferred to
// a moderator read / scheduled sweep; the byte path refuses in lockstep.
export const dynamic = "force-dynamic";

interface Params {
  system: string;
  slug: string;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { system, slug } = await params;
  const game = await getGameBySlug(system, slug);
  if (!game) return { title: "No such game" };
  return gameMeta(game);
}

export default async function PlayPage({ params }: { params: Promise<Params> }) {
  const { system: systemId, slug } = await params;
  const system = getSystem(systemId);
  const game = await getGameBySlug(systemId, slug);
  if (!system || !game) notFound();

  /* taken down for good */
  if (game.status === "takedown") return <Ejected />;

  if (game.status !== "approved") notFound();

  // past a verified 72h DMCA deadline but not yet swept to takedown? block now
  // (read-only — no write on this hot path; the byte route refuses in lockstep).
  if (await isDmcaSuspended(game.id)) return <Ejected />;

  const [related, user] = await Promise.all([getRelatedGames(game), getCurrentUser()]);
  return <GamePage game={game} system={system} related={related} signedIn={!!user} />;
}

/** taken down, or about to be: said plainly, with nothing to play */
const Ejected = () => (
  <Page
    title="This game was taken down"
    intro={
      <>
        The rights holder asked for it.{" "}
        <Link href="/dmca" className="cmd-link text-coin">How that works</Link>
      </>
    }
  >
    <Link href="/library" className="rk8-btn-primary mt-8">Free games</Link>
  </Page>
);
