"use client";

import { useRef } from "react";

/** the further it is pulled, the harder it gets */
export const elastic = (pull: number, limit: number): number =>
  (Math.sign(pull) * limit * Math.abs(pull)) / (Math.abs(pull) + limit * 1.4);

const CLICK = 6;

/** A thing you can take hold of: it tilts the way it is dragged, stretches
 *  against the pull, and slides back in when let go. A plain press still counts
 *  as a press. Purely for the fun of it, so it is hidden from the keyboard. */
export function Grab({ children, onPress }: { children: React.ReactNode; onPress?: () => void }) {
  const from = useRef<{ x: number; y: number; far: boolean } | null>(null);
  const move = (el: HTMLElement, x: number, y: number) => {
    // down it stands on something already, so there it barely gives
    const dy = y < 0 ? elastic(y, 90) : elastic(y, 10);
    el.style.transform = `translate(${elastic(x, 46)}px, ${dy}px) rotate(${elastic(x, 15)}deg)`;
  };
  const drop = (e: React.PointerEvent<HTMLDivElement>) => {
    const was = from.current;
    from.current = null;
    delete e.currentTarget.dataset.held;
    e.currentTarget.style.transform = "";
    if (was && !was.far && e.type === "pointerup") onPress?.();
  };
  return (
    <div
      aria-hidden className="rk8-grab select-none"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.dataset.held = "";
        from.current = { x: e.clientX, y: e.clientY, far: false };
      }}
      onPointerMove={(e) => {
        const f = from.current;
        if (!f) return;
        const [x, y] = [e.clientX - f.x, e.clientY - f.y];
        f.far ||= Math.hypot(x, y) > CLICK;
        if (f.far) move(e.currentTarget, x, y);
      }}
      onPointerUp={drop}
      onPointerCancel={drop}
      onDragStart={(e) => e.preventDefault()}
    >
      {children}
    </div>
  );
}
