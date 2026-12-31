"use client";

import Link from "next/link";
import { Check } from "@/components/ui/Check";
import { playHref, useIntake } from "./IntakeProvider";
import { MachineSelect } from "./MachineSelect";

/** what became of the files somebody just added */
export function AddReport() {
  const { report, busy, dismiss, setMachine } = useIntake();
  if (!report || busy) return null;

  const count = (o: string) => report.results.filter((r) => r.outcome === o).length;
  const [added, temporary, exists] = [count("added"), count("temporary"), count("exists")];
  const unsure = report.results.filter((r) => r.game.systemId === null);
  const only = report.results.length === 1 ? report.results[0]!.game : null;
  const facts = [
    added > 0 && `${added} added`,
    temporary > 0 && `${temporary} for this visit only`,
    exists > 0 && `${exists} already on your shelf`,
    report.bios.length > 0 && `${report.bios.length} BIOS file${report.bios.length === 1 ? "" : "s"} stored`,
    report.rejected.length > 0 && `${report.rejected.length} skipped`,
  ].filter(Boolean);

  return (
    <section aria-label="files you added" className="rk8-panel mt-8 p-5" role="status">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2.5 text-lg font-semibold">
          {added + temporary + report.bios.length > 0 && <Check size={24} className="text-go" />}
          {facts.length > 0 ? `${facts.join(", ")}.` : "There was nothing playable in there."}
        </p>
        <div className="flex gap-3">
          {only?.systemId && (
            <Link href={playHref(only.id)} className="rk8-btn-primary" aria-label={`Play ${only.title}`}>
              Play it
            </Link>
          )}
          <button type="button" className="rk8-btn-ghost" onClick={dismiss}>
            Close
          </button>
        </div>
      </div>
      {temporary > 0 && (
        <p className="mt-3 max-w-[65ch] text-dim">
          This browser has no room left to keep them. They play until you close the tab, and your saves are still kept.
        </p>
      )}
      {unsure.length > 0 && (
        <div className="mt-5 border-t pt-5">
          <p className="mb-3">These fit more than one machine. Which one are they for?</p>
          <ul className="flex flex-col gap-3">
            {unsure.map(({ game }) => (
              <li key={game.id} className="grid items-center gap-2 sm:grid-cols-[1fr_18rem]">
                <span className="truncate font-semibold">{game.sourceName}</span>
                <MachineSelect
                  value={null} candidates={game.candidates} label={`Machine for ${game.title}`}
                  onChange={(id) => void setMachine(game.id, id)}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
      {report.rejected.length > 0 && (
        <ul className="mt-5 flex max-h-56 flex-col gap-1.5 overflow-y-auto border-t pt-5 text-dim">
          {report.rejected.map((r, i) => (
            <li key={i}>
              <span className="break-all font-semibold text-text">{r.name}</span> {r.reason}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
