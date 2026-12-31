"use client";

import { useState } from "react";
import { showFolder } from "@/lib/client/folder";
import { FILES_ONLY } from "@/lib/site";
import { useIntake } from "./IntakeProvider";

/** where to put games once and for all, for somebody running rk8 on their own computer */
export function GamesFolder() {
  const { folder, readGamesFolder, busy } = useIntake();
  const [failed, setFailed] = useState(false);
  if (FILES_ONLY || folder === null) return null;
  // where there will be one its place is kept from the start: the same panel, still blank
  const waiting = !folder;
  return (
    <section
      aria-labelledby="games-folder" aria-hidden={waiting || undefined}
      className={`rk8-panel mt-14 flex flex-wrap items-center gap-x-8 gap-y-5 p-5 md:p-6 ${waiting ? "rk8-waiting-folder *:invisible" : ""}`}
    >
      <div className="min-w-0 flex-1 basis-80">
        <h2 id="games-folder" className="text-2xl">
          Your games folder
        </h2>
        <p className="mt-2 max-w-[60ch] text-dim">
          Put games and BIOS files in here and they show up on your shelf by themselves. Any folders inside it are fine.
        </p>
        <p className="mt-2 break-all font-semibold">{folder?.dir ?? "/Users/somebody/Documents/rk8/my-games"}</p>
        {failed && (
          <p role="status" className="mt-2 text-stop">
            The folder could not be opened from here. Open it yourself at the place above.
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="rk8-btn-primary" onClick={() => void showFolder().then((ok) => setFailed(!ok))}>
          Open the folder
        </button>
        {folder && folder.count > 0 && (
          <button type="button" className="rk8-btn-ghost" disabled={!!busy} onClick={() => void readGamesFolder(true)}>
            Read it all again
          </button>
        )}
      </div>
    </section>
  );
}
