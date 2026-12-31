"use client";

import { useCallback, useEffect, useState } from "react";
import { Check } from "@/components/ui/Check";
import { FileButton } from "@/components/ui/FileButton";
import { exportSaves, importSaves } from "@/lib/client/backup";
import { download } from "@/lib/client/picture";
import { keepStorage, measureRoom, onShelfChange, type Room } from "@/lib/client/shelf";
import { bytes } from "@/lib/client/words";

type Note = { text: string; tone: "good" | "plain" | "bad" };

/** how much room is left, and how to keep progress safe outside this browser */
export function StoragePanel() {
  const [room, setRoom] = useState<Room | null>(null);
  const [note, setNote] = useState<Note | null>(null);

  const refresh = useCallback(() => void measureRoom().then(setRoom), []);
  useEffect(() => {
    refresh();
    return onShelfChange(refresh);
  }, [refresh]);

  const backup = async () => {
    const out = await exportSaves().catch(() => null);
    if (!out) return setNote({ text: "There are no saves to back up yet.", tone: "plain" });
    download(out.blob, `rk8-saves-${new Date().toISOString().slice(0, 10)}.zip`);
    setNote({ text: `The saves of ${out.games} game${out.games === 1 ? "" : "s"} are in the download.`, tone: "good" });
  };
  const restore = async (file: File) => {
    try {
      const { restored, kept } = await importSaves(file);
      setNote({
        text: `${restored} save${restored === 1 ? "" : "s"} restored${kept ? `, ${kept} already newer here` : ""}.`,
        tone: "good",
      });
    } catch (e) {
      setNote({ text: e instanceof Error ? e.message : "That file could not be restored.", tone: "bad" });
    }
  };
  const protect = async () => {
    const ok = await keepStorage();
    setNote(
      ok
        ? { text: "This browser will keep your games, even when the disk gets full.", tone: "good" }
        : { text: "This browser won't promise that yet. Bookmarking RK8 or installing it as an app usually helps.", tone: "plain" },
    );
    refresh();
  };

  const share = room && room.quota > 0 ? Math.min(1, room.used / room.quota) : 0;
  return (
    <section aria-labelledby="storage" className="pt-16">
      <h2 id="storage" className="text-3xl">On this device</h2>
      <p className="mt-4 max-w-[62ch] text-dim">
        Your games and saves live in this browser. Clearing its site data removes them, so back up the saves you care about.
      </p>
      <div className="mt-6 max-w-xl">
        <div className="h-3 overflow-hidden rounded-full bg-surface-2">
          <div
            className={`h-full origin-left transition-transform duration-300 ${share > 0.9 ? "bg-stop" : "bg-coin"}`}
            style={{ transform: `scaleX(${room ? Math.max(share, 0.008) : 0})` }}
          />
        </div>
        <p className="mt-2 min-h-6 tabular-nums">
          {room && <>{bytes(room.used)} used of the {bytes(room.quota)} this browser allows</>}
        </p>
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className="rk8-btn-ghost" onClick={() => void backup()}>Back up saves</button>
        <FileButton accept=".zip" onPick={([f]) => void restore(f!)}>Restore saves</FileButton>
        {room && !room.persisted && (
          <button type="button" className="rk8-btn-ghost" onClick={() => void protect()}>Protect from clean-up</button>
        )}
      </div>
      <p
        role="status"
        className={`mt-4 flex min-h-6 items-center gap-2 ${note?.tone === "bad" ? "text-stop" : note?.tone === "good" ? "text-go" : ""}`}
      >
        {note?.tone === "good" && <Check key={note.text} />}
        {note?.text}
      </p>
    </section>
  );
}
