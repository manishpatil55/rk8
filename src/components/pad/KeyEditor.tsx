"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Segments } from "@/components/ui/Glide";
import { Toggle } from "@/components/ui/Toggle";
import { padFor, padInputs } from "@/config/pads";
import { MANUFACTURERS, SYSTEMS } from "@/config/systems.config";
import {
  bindKey, COMMAND_NAMES, commandKeys, keyName, onSettings, PLAYERS, readSettings, resetPad, resolve, serverSettings,
  shareKeyboard, toggleTurbo, writeSettings, type Command,
} from "@/lib/input/bindings";

const SEATS = Array.from({ length: PLAYERS }, (_, i) => ({ value: i, label: String(i + 1) }));

export function KeyEditor() {
  const settings = useSyncExternalStore(onSettings, readSettings, serverSettings);
  const [systemId, setSystemId] = useState("nes");
  const [player, setPlayer] = useState(0);
  const [waiting, setWaiting] = useState<number | null>(null);
  const pad = padFor(systemId)!;

  // a machine's page links here with its own pad already chosen
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("machine");
    if (asked && padFor(asked)) setSystemId(asked);
  }, []);

  useEffect(() => {
    if (waiting === null) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== "Escape")
        writeSettings(bindKey(readSettings(), pad, player, waiting, e.code === "Delete" ? null : e.code));
      setWaiting(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [waiting, pad, player]);

  const { keys } = resolve(pad, settings.pads[pad.id], player);
  const turbo = settings.pads[pad.id]?.turbo ?? [];
  const change = (fn: () => void) => () => {
    setWaiting(null);
    fn();
  };
  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <select value={systemId} onChange={(e) => change(() => setSystemId(e.target.value))()} aria-label="Machine" className="rk8-input max-md:w-full md:min-w-72">
          {MANUFACTURERS.map((m) => {
            const list = SYSTEMS.filter((s) => s.manufacturer === m.id && padFor(s.id));
            return list.length > 0 && (
              <optgroup key={m.id} label={m.label}>
                {list.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </optgroup>
            );
          })}
        </select>
        <div className="flex items-center gap-3">
          <span aria-hidden className="font-semibold">Player</span>
          <Segments options={SEATS} value={player} onChange={(p) => change(() => setPlayer(p))()} label="Player" />
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="rk8-btn-ghost" onClick={change(() => writeSettings(shareKeyboard(settings, pad)))}>
            Two players, one keyboard
          </button>
          <button type="button" className="rk8-btn-ghost" onClick={change(() => writeSettings(resetPad(settings, pad.id)))}>
            Reset
          </button>
        </div>
      </div>

      <ul className="mt-8 grid gap-x-12 md:grid-cols-2">
        {padInputs(pad).map((input) => (
          <li key={input.id} className="flex min-h-[4.25rem] items-center gap-4 border-b">
            <span className="min-w-0 flex-1 font-semibold">{input.name}</span>
            {input.canTurbo && (
              <Toggle
                on={turbo.includes(input.id)} label={`Autofire for ${input.name}`}
                onChange={change(() => writeSettings(toggleTurbo(settings, pad.id, input.id)))}
              >
                <span className={turbo.includes(input.id) ? "" : "text-dim"}>Autofire</span>
              </Toggle>
            )}
            <button
              type="button" aria-label={`Key for ${input.name}`} onClick={() => setWaiting(input.id)}
              className={`${waiting === input.id ? "rk8-btn-primary" : "rk8-btn-ghost"} w-28 shrink-0 px-2`}
            >
              {waiting === input.id ? "Press a key" : keyName(keys[input.id]) || "None"}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-dim">Esc cancels, Delete leaves the button without a key.</p>

      <h2 className="mt-14 text-3xl">While playing</h2>
      <dl className="mt-4 grid gap-x-12 md:grid-cols-2">
        {(Object.entries(commandKeys(settings)) as [Command, string | null][]).map(([name, code]) => (
          <div key={name} className="flex min-h-14 items-center justify-between gap-6 border-b">
            <dt>{COMMAND_NAMES[name]}</dt>
            <dd className="font-semibold">{keyName(code)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
