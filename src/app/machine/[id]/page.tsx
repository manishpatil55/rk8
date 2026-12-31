import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GameMedia } from "@/components/arcade/GameMedia";
import { MachineActions, MachineGames } from "@/components/arcade/MachineGames";
import { Grab } from "@/components/ui/Grab";
import { GameCard } from "@/components/games/GameCard";
import { liveryVars } from "@/config/liveries";
import { padFor } from "@/config/pads";
import { getManufacturer, getSystem, SYSTEMS, type SystemDef } from "@/config/systems.config";
import { listGamesFor } from "@/lib/games";

export const revalidate = 300;
export const dynamicParams = false;
export const generateStaticParams = () => SYSTEMS.map((s) => ({ id: s.id }));

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const system = getSystem((await params).id);
  return system
    ? { title: `${system.name} games`, description: `Play your own ${system.name} games in the browser, and free ones made for it.` }
    : {};
}

export default async function MachinePage({ params }: Props) {
  const system = getSystem((await params).id);
  if (!system) notFound();
  const free = await listGamesFor(system.id);
  const maker = getManufacturer(system.manufacturer).label;
  return (
    <>
      <section className="lit text-[var(--shell-ink)]" style={{ ...liveryVars(system.id), "--wall": "var(--shell)" } as React.CSSProperties}>
        <div className="mx-auto grid max-w-7xl items-end gap-x-12 px-4 pt-10 md:grid-cols-[1.5fr_1fr] md:px-8">
          <div className="pb-10">
            <h1 className="text-[clamp(2.4rem,6vw,4.8rem)] leading-[1.04]">{system.name}</h1>
            <p className="mt-4 text-lg font-medium">
              {maker === system.name ? "" : `${maker}, `}{system.yearIntro}
            </p>
            <MachineActions systemId={system.id} pad={!!padFor(system.id)} />
          </div>
          <div className="mx-auto w-52 max-md:hidden" aria-hidden>
            <Grab><GameMedia systemId={system.id} title={system.shortName} /></Grab>
          </div>
        </div>
        <div className="h-6 bg-surface-2" />
      </section>
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <MachineGames systemId={system.id} name={system.name} />
        {free.length > 0 && (
          <section aria-labelledby="free" className="pt-14">
            <h2 id="free" className="mb-6 text-3xl">Free games</h2>
            <div className="rk8-shelf">
              {free.map((g) => <GameCard key={g.id} game={g} />)}
            </div>
          </section>
        )}
        <Facts system={system} />
      </div>
    </>
  );
}

function Facts({ system }: { system: SystemDef }) {
  const needsBios = system.bios && system.bios.need !== "none";
  return (
    <section aria-labelledby="files" className="pt-14">
      <h2 id="files" className="text-3xl">Files it takes</h2>
      <p className="mt-4 max-w-[60ch] text-lg">{system.extensions.join(", ")}. Zip, 7z and rar work too.</p>
      {system.romsetSensitive && (
        <p className="mt-3 max-w-[60ch] text-dim">Arcade sets are made for one emulator version. If one won&apos;t start here, try it on the other arcade machine.</p>
      )}
      {needsBios && (
        <p className="mt-3 max-w-[60ch] text-dim">
          It needs a BIOS file from the real machine before games start.{" "}
          <Link href="/bios" className="cmd-link text-coin">Add BIOS files</Link>
        </p>
      )}
      {system.heavy && <p className="mt-3 max-w-[60ch] text-dim">This is a demanding machine. It runs best on a computer.</p>}
      {system.experimental && <p className="mt-3 max-w-[60ch] text-dim">Support for this machine is experimental, so some games won&apos;t run.</p>}
    </section>
  );
}
