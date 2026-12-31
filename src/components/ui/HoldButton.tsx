"use client";

import { useEffect, useRef, useState } from "react";

const HOLD_MS = 900;
/** a second press sooner than this is a double click, not a decision */
const DOUBLE_MS = 500;
const HINT_MS = 3200;

type Mode = "idle" | "hold" | "again";

/**
 * For what can't be undone: held down until it has run full. Works with a
 * mouse, a finger, and Enter or Space. Whoever can't hold a key, or uses a
 * controller or a screen reader, presses twice instead.
 */
export function HoldButton({
  label, onHold, className = "rk8-btn-ghost rk8-btn-danger", disabled,
}: {
  label: string;
  onHold: () => void;
  className?: string;
  disabled?: boolean;
}) {
  const [holding, setHolding] = useState(false);
  const [mode, setMode] = useState<Mode>("idle");
  const key = useRef<HTMLButtonElement>(null);
  const timer = useRef(0);
  const hint = useRef(0);
  const armedAt = useRef(0);
  const byPointer = useRef(false);
  const finished = useRef(false);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      window.clearTimeout(hint.current);
    },
    [],
  );

  const show = (next: Mode) => {
    setMode(next);
    window.clearTimeout(hint.current);
    if (next === "idle") return;
    hint.current = window.setTimeout(() => {
      armedAt.current = 0;
      setMode("idle");
    }, HINT_MS);
  };
  const finish = () => {
    window.clearTimeout(timer.current);
    finished.current = true;
    armedAt.current = 0;
    setHolding(false);
    show("idle");
    onHold();
  };
  const start = () => {
    finished.current = false;
    setHolding(true);
    show("hold");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      // its menu or dialog may have closed under the finger: that is not a yes
      if (key.current?.getClientRects().length && document.hasFocus()) finish();
      else stop();
    }, HOLD_MS);
  };
  /** let go before it was full */
  const stop = () => {
    window.clearTimeout(timer.current);
    setHolding(false);
  };
  const press = () => {
    const now = performance.now();
    if (armedAt.current && now - armedAt.current > DOUBLE_MS) return finish();
    armedAt.current ||= now;
    show("again");
  };

  const words = (
    <span className="rk8-stack">
      <span data-off={mode === "idle" ? undefined : ""}>{label}</span>
      <span data-off={mode === "hold" ? undefined : ""}>Keep holding</span>
      <span data-off={mode === "again" ? undefined : ""}>Press again</span>
    </span>
  );
  return (
    <button
      ref={key} type="button" disabled={disabled} aria-label={label} data-holding={holding ? "" : undefined}
      className={`rk8-hold touch-manipulation ${className}`} style={{ "--hold": `${HOLD_MS}ms` } as React.CSSProperties}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        byPointer.current = true;
        start();
      }}
      onPointerUp={stop}
      onPointerLeave={(e) => {
        stop();
        // dragged off the key: no click will follow
        if (e.buttons) byPointer.current = false;
      }}
      onPointerCancel={stop}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        if (!e.repeat) start();
      }}
      onKeyUp={(e) => {
        if ((e.key !== "Enter" && e.key !== " ") || finished.current) return;
        e.preventDefault();
        stop();
        press();
      }}
      onBlur={stop}
      onClick={() => {
        // a press that didn't come from a finger or a mouse: controller, screen reader
        if (!byPointer.current) press();
        byPointer.current = false;
      }}
    >
      {words}
      <span aria-hidden className="rk8-run">
        {words}
      </span>
      <span role="status" className="sr-only">
        {mode === "again" ? `Press again to confirm: ${label}` : ""}
      </span>
    </button>
  );
}
