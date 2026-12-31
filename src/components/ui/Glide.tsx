"use client";

import { useLayoutEffect, useRef } from "react";

/** Keeps one marker (`.rk8-glider`) on the child that has `data-glide-on`, and
 *  lets it slide over when another child gets it. */
export function useGlide<T extends HTMLElement>(active: string | number | undefined) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    let frame = 0;
    const place = () => {
      const on = box.querySelector<HTMLElement>("[data-glide-on]");
      box.style.setProperty("--x", `${on?.offsetLeft ?? 0}px`);
      box.style.setProperty("--w", `${on?.offsetWidth ?? 0}px`);
      // the first time it is simply there; after that it moves
      if (on?.offsetWidth) frame = requestAnimationFrame(() => (box.dataset.ready = ""));
      else delete box.dataset.ready;
    };
    place();
    // also hears a late font, a rotated phone and a tab bar that was hidden
    const watch = new ResizeObserver(place);
    watch.observe(box);
    for (const child of box.children) watch.observe(child);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, [active]);
  return ref;
}

/** a few choices side by side, exactly one of them on */
export function Segments<T extends string | number>({
  options, value, onChange, label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const ref = useGlide<HTMLDivElement>(value);
  return (
    <div ref={ref} role="group" aria-label={label} className="rk8-glide rk8-segments">
      <span aria-hidden className="rk8-glider" />
      {options.map((o) => (
        <button
          key={o.value} type="button" aria-pressed={o.value === value}
          data-glide-on={o.value === value ? "" : undefined} onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
