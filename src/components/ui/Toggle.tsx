"use client";

import { useState } from "react";

/** An on-off switch. The knob squashes as it goes across, but not when the page
 *  opens: only a push sets it moving. */
export function Toggle({
  on, onChange, label, children, className = "", disabled,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  /** needed when the words next to it don't say enough on their own */
  label?: string;
  children?: React.ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const [pushed, setPushed] = useState<boolean | null>(null);
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled}
      data-pushed={pushed === null ? undefined : String(pushed)}
      className={`inline-flex min-h-11 items-center gap-3 whitespace-nowrap font-semibold ${className}`}
      onClick={() => {
        setPushed(!on);
        onChange(!on);
      }}
    >
      {children}
      <span className="rk8-toggle" aria-hidden>
        <span>
          <span />
        </span>
      </span>
    </button>
  );
}
