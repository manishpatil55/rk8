"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PlayerFrame } from "@/components/player/PlayerFrame";
import { Alert, Page } from "@/components/ui/Page";
import { getSystem } from "@/config/systems.config";
import type { GameFile } from "@/engines/types";
import { getGame, loadFiles, onShelfChange, updateGame, type ShelfGame } from "@/lib/client/shelf";
import { MachineSelect } from "./MachineSelect";

/** /local/play?g=… — one of the player's own games */
export function ShelfPlayer() {
  const id = useSearchParams().get("g") ?? "";
  // undefined = still looking, null = not on this device
  const [game, setGame] = useState<ShelfGame | null | undefined>(undefined);
  const [files, setFiles] = useState<GameFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    const refresh = () => void getGame(id).then((g) => !gone && setGame(g ?? null));
    refresh();
    const stop = onShelfChange(refresh);
    return () => {
      gone = true;
      stop();
    };
  }, [id]);

  const names = game?.files.map((f) => f.name).join("/");
  useEffect(() => {
    if (!game) return;
    let gone = false;
    setFiles(null);
    setError(null);
    loadFiles(game).then(
      (f) => !gone && setFiles(f),
      (e: Error) => !gone && setError(e.message),
    );
    return () => {
      gone = true;
    };
    // the files only change when one is added
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.id, names]);

  const onPicture = useCallback(
    async (picture: Blob) => {
      const g = await getGame(id);
      if (g && !g.coverChosen) await updateGame(id, { cover: picture });
    },
    [id],
  );
  const onPlayed = useCallback(
    async (seconds: number) => {
      const g = await getGame(id);
      if (g) await updateGame(id, { playSeconds: g.playSeconds + seconds, lastPlayedAt: Date.now() });
    },
    [id],
  );

  // playing counts from the moment it opens, not from the first quarter minute
  const opened = !!game && !!files && !!game.systemId;
  useEffect(() => {
    if (opened) void updateGame(id, { lastPlayedAt: Date.now() });
  }, [opened, id]);

  if (game === undefined) return <Screen />;
  if (game === null)
    return (
      <Page
        title="That game isn't on this device"
        intro="Your games stay in the browser you added them with. Add the file here to play it on this one."
      >
        <Link href="/" className="rk8-btn-primary mt-8">My games</Link>
      </Page>
    );

  const system = game.systemId ? getSystem(game.systemId) : undefined;
  if (system && files && !error)
    return (
      <PlayerFrame
        key={`${system.id}/${names}`}
        systemId={system.id}
        title={game.title}
        slug={game.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "rk8"}
        rom={{ kind: "files", files, entry: game.entry, program: game.program }}
        gameKey={game.id}
        onPicture={onPicture}
        onPlayed={onPlayed}
      />
    );
  if (system && !error) return <Screen />;
  return (
    <Page title={game.title}>
      <div className="mt-8 flex flex-col items-start gap-8">
        {!system ? (
          <div className="rk8-panel w-full max-w-md p-5 md:p-6">
            <p className="mb-3">{game.sourceName} fits more than one machine. Which one is it for?</p>
            <MachineSelect
              value={null} candidates={game.candidates} label="Machine"
              onChange={(systemId) => void updateGame(id, { systemId })}
            />
          </div>
        ) : (
          <Alert>{error}</Alert>
        )}
        <Link href="/" className="rk8-btn-ghost">Back to my games</Link>
      </div>
    </Page>
  );
}

/** the screen the game is about to be on, so nothing jumps when it comes */
export const Screen = () => (
  <div className="grid h-dvh place-items-center bg-black">
    <p className="osd text-xl" role="status">reading the game...</p>
  </div>
);
