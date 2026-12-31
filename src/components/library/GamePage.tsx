import Link from "next/link";
import { GameCard } from "@/components/games/GameCard";
import { PlayerFrame } from "@/components/player/PlayerFrame";
import { Facts, Page } from "@/components/ui/Page";
import type { SystemDef } from "@/config/systems.config";
import { bytes } from "@/lib/client/words";
import type { Game } from "@/lib/games";
import { FILES_ONLY, REPO, romUrl } from "@/lib/site";

interface Props {
  game: Game;
  system: SystemDef;
  related: Game[];
  signedIn: boolean;
}

/** a free game: the player, and what there is to know about the game under it */
export function GamePage({ game, system, related, signedIn }: Props) {
  return (
    <>
      <PlayerFrame
        systemId={system.id}
        title={game.title}
        slug={game.slug}
        rom={{
          kind: "url",
          url: romUrl(game),
          fileName: game.romPath.slice(game.romPath.lastIndexOf("/") + 1),
        }}
        gameKey={game.romSha256}
        gameId={game.id}
        home="/library"
        canSync={signedIn}
      />
      <Page
        title={game.title}
        intro={game.description || undefined}
        aside={
          FILES_ONLY ? (
            <a href={`${REPO}/issues`} className={REPORT}>Report a problem</a>
          ) : (
            <Link href={`/report/${game.id}`} className={REPORT}>Report a problem</Link>
          )
        }
      >
        <div className="mt-8">
          <Facts
            rows={[
              ["Machine", <Link key="m" href={`/machine/${system.id}`} className="cmd-link">{system.name}</Link>],
              ["Made by", game.publisher],
              ["Year", game.year],
              ["Kind", game.genre],
              ["Players", game.players],
              ["Licence", LICENCES[game.licenseClass] ?? game.licenseClass],
              ["Size", bytes(game.sizeBytes)],
              ["Played", game.playCount > 0 ? `${game.playCount.toLocaleString("en")} ${game.playCount === 1 ? "time" : "times"}` : null],
            ]}
          />
        </div>
        {game.licenseNote && <p className="mt-5 max-w-[68ch] break-words text-dim"><Linked text={game.licenseNote} /></p>}
        {system.experimental && <p className="mt-3 text-dim">Support for this machine is experimental, so some games won&apos;t run.</p>}
        {!signedIn && !FILES_ONLY && (
          <p className="mt-3 text-dim">
            Your saves stay on this device.{" "}
            <Link href={`/login?next=/play/${system.id}/${game.slug}`} className="cmd-link text-coin">Sign in</Link> to have them
            on your other ones too.
          </p>
        )}
        {related.length > 0 && (
          <section aria-labelledby="more" className="pt-14">
            <h2 id="more" className="mb-6 text-3xl">More for {system.name.split(" / ")[0]}</h2>
            <div className="rk8-shelf">
              {related.map((g) => <GameCard key={g.id} game={g} />)}
            </div>
          </section>
        )}
        <p className="flex flex-wrap gap-4 pb-16 pt-12">
          <Link href="/library" className="rk8-btn-ghost">Free games</Link>
          <Link href="/" className="rk8-btn-ghost">My games</Link>
        </p>
      </Page>
    </>
  );
}

const REPORT = "cmd-link font-semibold text-dim hover:text-white";
const LICENCES: Record<string, string> = { homebrew: "Homebrew", public_domain: "Public domain", open: "Open licence" };

/** a licence note with its addresses made into links */
const Linked = ({ text }: { text: string }) =>
  text.split(/(https?:\/\/\S+)/).map((part, i) =>
    i % 2 ? <a key={i} href={part} className="cmd-link">{part}</a> : part,
  );
