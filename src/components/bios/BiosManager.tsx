"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BIOS_BY_SHA1,
  missingBios,
  requiresBios,
  systemsWithBios,
  type BiosFileDef,
  type SystemDef,
} from "@/config/systems.config";
import { liveryVars } from "@/config/liveries";
import { useIntake } from "@/components/shelf/IntakeProvider";
import { Check } from "@/components/ui/Check";
import { FileButton } from "@/components/ui/FileButton";
import { HoldButton } from "@/components/ui/HoldButton";
import { sha1Hex } from "@/lib/intake/hash";
import { deleteBios, getBios, listBiosKeys, type StoredBios } from "@/lib/client/idb";
import { filesFromInput } from "@/lib/client/picked";
import { BIOS_CHANGED, storeBios } from "@/lib/client/shelf";
import { bytes } from "@/lib/client/words";

const SYSTEMS = systemsWithBios();
const NEEDED = SYSTEMS.filter(requiresBios);
const OPTIONAL = SYSTEMS.filter((s) => !requiresBios(s));
const KNOWN_NAMES = new Set(SYSTEMS.flatMap((s) => s.bios!.files.map((f) => f.fileName)));

/** The player's own BIOS files. A file is recognised by its contents, whatever
 *  it is called, and stays in this browser. */
export function BiosManager() {
  const { add, busy } = useIntake();
  const [stored, setStored] = useState<Map<string, StoredBios>>(new Map());
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);

  const refresh = useCallback(async () => {
    const next = new Map<string, StoredBios>();
    for (const name of await listBiosKeys().catch(() => [])) {
      const entry = await getBios(name);
      if (entry) next.set(name, entry);
    }
    setStored(next);
  }, []);

  useEffect(() => {
    void refresh();
    const again = () => void refresh();
    window.addEventListener(BIOS_CHANGED, again);
    return () => window.removeEventListener(BIOS_CHANGED, again);
  }, [refresh]);

  /** files thrown in together: sort them by themselves */
  const onSort = async (list: File[]) => {
    setNote(null);
    const r = await add(filesFromInput(list), { stay: true });
    if (!r) return;
    setNote(
      r.bios.length > 0
        ? { text: `Stored: ${r.bios.map((b) => b.label).join(", ")}.` }
        : {
            text: "None of those is a BIOS file RK8 knows. If you are sure what it is, use the button next to its name below.",
            bad: true,
          },
    );
  };

  /** a file put next to a name on purpose: the player's word counts */
  const onUpload = async (file: BiosFileDef, picked: File) => {
    try {
      const known = BIOS_BY_SHA1.get(await sha1Hex(await picked.arrayBuffer()));
      const target = known?.file ?? file;
      await storeBios({
        fileName: target.fileName,
        label: target.label,
        blob: picked,
        verified: known !== undefined,
      });
      setNote(
        target === file
          ? null
          : { text: `That file is the ${target.label}, so it was stored there.` },
      );
    } catch {
      setNote({ text: `${picked.name} could not be stored in this browser.`, bad: true });
    }
  };

  const onRemove = async (name: string) => {
    await deleteBios(name);
    await refresh();
  };

  const present = new Set(stored.keys());
  const extras = [...present].filter((n) => !KNOWN_NAMES.has(n));

  const block = (sys: SystemDef) => (
    <SystemBlock
      key={sys.id}
      sys={sys}
      stored={stored}
      ready={missingBios(sys, present).length === 0}
      onUpload={onUpload}
      onRemove={onRemove}
    />
  );

  return (
    <>
      <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
        <FileButton multiple className="rk8-btn-primary" onPick={(files) => void onSort(files)}>
          <span className="rk8-stack">
            <span data-off={busy ? "" : undefined}>Add BIOS files</span>
            <span data-off={busy ? undefined : ""}>Reading</span>
          </span>
        </FileButton>
        <p className="max-w-[44ch] text-dim">Add them all at once, under any name. RK8 finds out which is which.</p>
      </div>
      <p role="status" className={`mt-4 flex min-h-6 items-center gap-2 ${note?.bad ? "text-stop" : "text-go"}`}>
        {note && !note.bad && <Check key={note.text} />}
        {note?.text}
      </p>

      <h2 className="mt-8 text-3xl">Machines that need one</h2>
      <div className="mt-6 grid items-start gap-5 lg:grid-cols-2">{NEEDED.map(block)}</div>

      <details className="mt-12">
        <summary className="cursor-pointer text-lg font-semibold">
          {OPTIONAL.length} more machines work without one, but can use it
        </summary>
        <div className="mt-6 grid items-start gap-5 lg:grid-cols-2">{OPTIONAL.map(block)}</div>
      </details>

      {extras.length > 0 && (
        <section className="rk8-panel mt-10 p-5">
          <h2 className="text-xl">Shared arcade files</h2>
          <p className="mt-1 text-dim">Some arcade games look for these. They go along with every arcade game.</p>
          <ul className="mt-3">
            {extras.map((name) => (
              <Row key={name} title={name} sub={bytes(stored.get(name)!.blob.size)} entry={stored.get(name)}>
                <HoldButton label="Hold to remove" onHold={() => void onRemove(name)} />
              </Row>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function SystemBlock({
  sys,
  stored,
  ready,
  onUpload,
  onRemove,
}: {
  sys: SystemDef;
  stored: Map<string, StoredBios>;
  ready: boolean;
  onUpload: (f: BiosFileDef, picked: File) => void;
  onRemove: (name: string) => void;
}) {
  const required = requiresBios(sys);
  return (
    <section className="rk8-panel overflow-hidden" style={liveryVars(sys.id)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 bg-[var(--shell)] px-5 py-3 text-[var(--shell-ink)]">
        <h3 className="text-lg font-bold">{sys.name}</h3>
        {required && <span className="font-semibold">{ready ? "Ready to play" : "Waiting for its file"}</span>}
      </div>
      <div className="px-5 pb-2 pt-4">
        <p className="text-dim">{sys.bios!.note}</p>
        <ul className="mt-2">
          {sys.bios!.files.map((f) => {
            const entry = stored.get(f.fileName);
            return (
              <Row key={f.fileName} title={f.label} sub={f.fileName} entry={entry}>
                {entry ? (
                  <HoldButton label="Hold to remove" onHold={() => onRemove(f.fileName)} />
                ) : (
                  <FileButton label={`Add ${f.label}`} onPick={([picked]) => onUpload(f, picked!)}>Add</FileButton>
                )}
              </Row>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function Row({
  title,
  sub,
  entry,
  children,
}: {
  title: string;
  sub: string;
  entry: StoredBios | undefined;
  children: React.ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t py-3 first:border-t-0">
      <div className="min-w-0 flex-1 basis-52">
        <p className="font-semibold">{title}</p>
        <p className="break-all text-sm text-dim">{sub}</p>
      </div>
      {entry && (
        <span className={`flex items-center gap-2 ${entry.verified ? "font-semibold text-go" : "text-dim"}`}>
          {entry.verified && <Check />}
          {entry.verified ? "Good copy" : "Stored, but not a copy RK8 knows"}
        </span>
      )}
      {children}
    </li>
  );
}
