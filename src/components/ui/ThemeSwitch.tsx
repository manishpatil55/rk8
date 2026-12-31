"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "@/components/Icon";
import { isNight, onTheme, setNight } from "@/lib/client/theme";

export function ThemeSwitch({ className = "" }: { className?: string }) {
  const night = useSyncExternalStore(onTheme, isNight, () => false);
  return (
    <button
      type="button" role="switch" aria-checked={night} aria-label="Night colours" title={night ? "Lights on" : "Lights off"}
      className={className}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        void setNight(!night, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      }}
    >
      <span className="rk8-stack">
        <span data-off={night ? "" : undefined}><Icon name="moon" /></span>
        <span data-off={night ? undefined : ""}><Icon name="sun" /></span>
      </span>
    </button>
  );
}
