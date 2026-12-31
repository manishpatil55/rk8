"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { AddReport } from "@/components/shelf/AddReport";
import { GameSettings } from "@/components/shelf/GameSettings";
import { AddButton } from "@/components/shelf/AddButton";
import { ShelfCard } from "@/components/shelf/ShelfCard";
import { useShelf } from "@/components/shelf/useShelf";
import type { ShelfGame } from "@/lib/client/shelf";

/** the player's own games for one machine */
export function MachineGames({ systemId, name }: { systemId: string; name: string }) {
  const games = useShelf()?.filter((g) => g.systemId === systemId);
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const open = useCallback((g: ShelfGame) => setSettingsFor(g.id), []);
  const close = useCallback(() => setSettingsFor(null), []);
  return (
    <>
      <AddReport />
      <section aria-labelledby="mine" className="pt-12">
        <h2 id="mine" className="mb-6 text-3xl">My games</h2>
        {games && games.length > 0 ? (
          <div className="rk8-shelf">
            {games.map((g) => <ShelfCard key={g.id} game={g} onSettings={open} />)}
          </div>
        ) : (
          games && <p className="text-dim">You have no {name} games here yet. Add a file and it goes straight on this shelf.</p>
        )}
      </section>
      <GameSettings game={games?.find((g) => g.id === settingsFor) ?? null} onClose={close} />
    </>
  );
}

export function MachineActions({ systemId, pad }: { systemId: string; pad: boolean }) {
  return (
    <div className="mt-7 flex flex-wrap gap-4">
      <AddButton className="rk8-btn-big" data-nav-first />
      {pad && (
        <Link href={`/controls?machine=${systemId}`} className="rk8-btn-ghost rk8-btn-big">
          Change its controls
        </Link>
      )}
    </div>
  );
}
