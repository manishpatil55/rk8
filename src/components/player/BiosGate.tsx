"use client";

import { useState } from "react";
import { FileButton } from "@/components/ui/FileButton";
import { useIntake } from "@/components/shelf/IntakeProvider";
import type { SystemDef } from "@/config/systems.config";
import { filesFromInput } from "@/lib/client/picked";

/** This machine can't start without its own start-up file. Take it right here:
 *  once it is stored the game starts by itself, and it is never asked for again. */
export function BiosGate({ system, missing }: { system: SystemDef; missing: string[] }) {
  const { add, folder } = useIntake();
  const [wrong, setWrong] = useState(false);
  const anyOne = system.bios?.need === "any" && missing.length > 1;
  const labels = (system.bios?.files ?? []).filter((f) => missing.includes(f.fileName));

  const onPick = async (list: File[]) => {
    setWrong(false);
    const report = await add(filesFromInput(list), { stay: true });
    setWrong(!!report && report.bios.length === 0);
  };

  return (
    <div className="absolute inset-0 grid place-items-center overflow-y-auto bg-bg p-6">
      <div className="w-full max-w-xl">
        <h2 className="text-3xl leading-tight">One file first</h2>
        <p className="mt-4 text-lg">
          The {system.name} only starts with its BIOS, a small file from the real machine. Add{" "}
          {anyOne ? "any one of these" : missing.length > 1 ? "these" : "it"} once and the game starts.
        </p>
        <ul className="mt-5 flex flex-col gap-2">
          {labels.map((f) => (
            <li key={f.fileName} className="flex flex-wrap items-baseline justify-between gap-x-4 rounded-md bg-surface-2 px-4 py-2.5">
              <span>{f.label}</span>
              <span className="break-all font-semibold">{f.fileName}</span>
            </li>
          ))}
        </ul>
        <FileButton multiple className="rk8-btn-primary mt-6" onPick={(files) => void onPick(files)}>
          Choose the file
        </FileButton>
        <p role="status" className={`mt-4 ${wrong ? "text-stop" : "text-dim"}`}>
          {wrong
            ? "That isn't the file this machine needs. Rename it to the name above if you are sure it is."
            : folder
              ? "Any file name works. You can also leave it in your games folder."
              : "Any file name works. It stays on this device."}
        </p>
      </div>
    </div>
  );
}
