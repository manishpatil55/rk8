"use client";

import { useId, useState } from "react";

const HEART = "M12 20.500S3 15.200 3 9.200C3 6.300 5.200 4.200 7.700 4.200c1.800 0 3.400 1 4.300 2.600.9-1.600 2.500-2.600 4.300-2.600 2.500 0 4.700 2.100 4.700 5 0 6-9 11.300-9 11.300z";
/** two waves wider than the heart, so it can slide along while it rises */
const LIQUID = "M0 27q3-3.500 6 0t6 0 6 0 6 0 6 0 6 0 6 0 6 0V60H0z";

/** favourite: the heart fills up, or runs empty */
export function Heart({
  on, onChange, label, className = "",
}: {
  on: boolean; onChange: (on: boolean) => void; label: string; className?: string;
}) {
  const clip = useId();
  const [moving, setMoving] = useState(false);
  return (
    <button
      type="button" aria-pressed={on} aria-label={label}
      className={`${on ? "text-heart" : "text-dim hover:text-white"} ${className}`}
      onClick={() => {
        setMoving(true);
        onChange(!on);
      }}
    >
      <svg
        viewBox="0 0 24 24" width={22} height={22} aria-hidden className="rk8-heart"
        data-full={on ? "" : undefined} data-moving={moving ? "" : undefined}
        onAnimationEnd={() => setMoving(false)}
      >
        <clipPath id={clip}>
          <path d={HEART} />
        </clipPath>
        <g clipPath={`url(#${clip})`}>
          <g className="rk8-level">
            <path className="rk8-wave" d={LIQUID} fill="var(--color-heart)" />
          </g>
        </g>
        <path d={HEART} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinejoin="round" />
      </svg>
    </button>
  );
}
