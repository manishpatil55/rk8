"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Check } from "@/components/ui/Check";
import { useIntake } from "./IntakeProvider";

const DONE_MS = 1700;

/** true for a moment after files have been put away */
function useJustAdded(): boolean {
  const { report } = useIntake();
  const seen = useRef(report);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (report === seen.current) return;
    seen.current = report;
    if (!report || report.results.length + report.bios.length === 0) return;
    setDone(true);
    const t = window.setTimeout(() => setDone(false), DONE_MS);
    return () => window.clearTimeout(t);
  }, [report]);
  return done;
}

/** "Add games", which turns into its own progress bar while the files are read
 *  and ends with a tick. Its size never changes. */
export function AddButton({
  label = "Add games", iconOnly, className = "", ...rest
}: {
  label?: string;
  iconOnly?: boolean;
  className?: string;
  "data-nav-first"?: boolean;
}) {
  const { busy, pickFiles } = useIntake();
  const done = useJustAdded() && !busy;
  const at = busy ? (busy.done + 0.5) / busy.total : done ? 1 : 0;
  const faces = (
    <span className="rk8-stack">
      <span data-off={busy || done ? "" : undefined}>
        <Icon name="plus" size={iconOnly ? 24 : 18} /> {!iconOnly && label}
      </span>
      <span data-off={busy ? undefined : ""} className="tabular-nums">
        {busy && busy.total > 1 ? `${Math.min(busy.done + 1, busy.total)}${iconOnly ? "" : ` of ${busy.total}`}` : iconOnly ? "" : "Reading"}
      </span>
      <span data-off={done ? undefined : ""}>
        {done && <Check />} {!iconOnly && "Added"}
      </span>
    </span>
  );
  return (
    <button
      type="button" onClick={pickFiles} disabled={!!busy} data-busy={busy ? "" : undefined}
      aria-label={iconOnly ? label : undefined} className={`rk8-btn-primary ${className}`} {...rest}
    >
      {faces}
      {(busy || done) && (
        <span aria-hidden className="rk8-run bg-go text-ink" style={{ clipPath: `inset(0 ${100 - at * 100}% 0 0)` }}>
          {faces}
        </span>
      )}
    </button>
  );
}
