"use client";

import { machineChoices } from "./IntakeProvider";

/** likely machines first; the rest stay reachable, because files get misnamed */
export function MachineSelect({
  value, candidates, onChange, label,
}: {
  value: string | null; candidates: string[]; onChange: (systemId: string) => void; label: string;
}) {
  const { likely, rest } = machineChoices(candidates);
  const list = (systems: typeof likely) =>
    systems.map((s) => (
      <option key={s.id} value={s.id}>
        {s.name}
      </option>
    ));
  return (
    <select
      value={value ?? ""} onChange={(e) => e.target.value && onChange(e.target.value)} aria-label={label}
      className={`rk8-input w-full ${value ? "" : "border-coin"}`}
    >
      {!value && <option value="">Choose a machine</option>}
      {likely.length > 0 && <optgroup label="Fits this file">{list(likely)}</optgroup>}
      <optgroup label={likely.length > 0 ? "Everything else" : "Machines"}>{list(rest)}</optgroup>
    </select>
  );
}
