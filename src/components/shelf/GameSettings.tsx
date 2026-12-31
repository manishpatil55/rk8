"use client";

import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { FileButton } from "@/components/ui/FileButton";
import { HoldButton } from "@/components/ui/HoldButton";
import { Alert, Field } from "@/components/ui/Page";
import { Toggle } from "@/components/ui/Toggle";
import { getSystem } from "@/config/systems.config";
import { shrink } from "@/lib/client/picture";
import { attachFiles, sizeOf, updateGame, type ShelfGame } from "@/lib/client/shelf";
import { bytes, duration } from "@/lib/client/words";
import { useIntake } from "./IntakeProvider";
import { MachineSelect } from "./MachineSelect";

/** everything a player might want to correct about one of their games */
export function GameSettings({
  game, onClose,
}: {
  /** null = closed */
  game: ShelfGame | null;
  onClose: () => void;
}) {
  const { remove } = useIntake();
  const [error, setError] = useState<string | null>(null);
  const [alsoSaves, setAlsoSaves] = useState(false);
  useEffect(() => {
    setError(null);
    setAlsoSaves(false);
  }, [game?.id]);

  const attempt = async (fn: () => Promise<unknown>, failed: string) => {
    setError(null);
    try {
      await fn();
    } catch {
      setError(failed);
    }
  };

  return (
    <Dialog open={!!game} onClose={onClose} title="Game settings">
      {game && (
        <div className="flex flex-col gap-6">
          <Field label="Name">
            <input
              key={game.id} className="rk8-input" defaultValue={game.title} maxLength={120}
              onBlur={(e) => {
                const title = e.target.value.trim();
                if (title && title !== game.title) void updateGame(game.id, { title });
              }}
            />
          </Field>

          <Field
            label="Machine"
            hint={
              game.systemId && getSystem(game.systemId)?.romsetSensitive
                ? "Arcade sets are made for one emulator version. If this one won't start, try the other arcade machine."
                : undefined
            }
          >
            <MachineSelect
              value={game.systemId} candidates={game.candidates} label="Machine"
              onChange={(systemId) => void updateGame(game.id, { systemId })}
            />
          </Field>

          {game.programs && (
            <Field label="Program to start" hint="Many DOS games have a setup program here too. Start it once to choose the sound.">
              <select value={game.program} onChange={(e) => void updateGame(game.id, { program: e.target.value })} className="rk8-input">
                {game.programs.map((p) => <option key={p}>{p}</option>)}
              </select>
            </Field>
          )}

          <div className="flex flex-wrap gap-3">
            <FileButton
              accept="image/*"
              onPick={([f]) =>
                attempt(
                  async () => updateGame(game.id, { cover: await shrink(f!, 640), coverChosen: true }),
                  "That picture could not be read. Try a PNG or JPEG.",
                )
              }
            >
              {game.coverChosen ? "Change the cover" : "Add a cover"}
            </FileButton>
            {game.coverChosen && (
              <button type="button" className="rk8-btn-ghost" onClick={() => void updateGame(game.id, { cover: undefined, coverChosen: false })}>
                Use screenshots
              </button>
            )}
            {game.systemId !== "dos" && (
              <FileButton
                multiple
                onPick={(files) =>
                  attempt(
                    () => attachFiles(game, files.map((f) => ({ name: f.name, blob: f }))),
                    "There was no room to store that file.",
                  )
                }
              >
                Add a file it needs
              </FileButton>
            )}
          </div>
          {error && <Alert>{error}</Alert>}

          <div>
            <p className="flex flex-wrap justify-between gap-x-6 font-semibold">
              <span>{game.files.length === 1 ? "1 file" : `${game.files.length} files`}, {bytes(sizeOf(game))}</span>
              {game.playSeconds > 0 && <span>Played for {duration(game.playSeconds)}</span>}
            </p>
            <ul className="mt-2 max-h-40 overflow-y-auto rounded-lg bg-surface-2 px-4 py-2">
              {game.files.map((f) => (
                <li key={f.name} className="flex justify-between gap-4 py-1">
                  <span className="min-w-0 break-all">{f.name}</span>
                  <span className="shrink-0 tabular-nums text-dim">{bytes(f.size)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t pt-5">
            <HoldButton label="Hold to remove" onHold={() => (remove(game, alsoSaves), onClose())} />
            <Toggle on={alsoSaves} onChange={setAlsoSaves}>Delete its saves too</Toggle>
            <p className="w-full text-sm text-dim">This takes it off your shelf. Your own copy of the file is not touched.</p>
          </div>
        </div>
      )}
    </Dialog>
  );
}
