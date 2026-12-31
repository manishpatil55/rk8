"use client";

import { useEffect, useRef, useState } from "react";
import { liveryVars } from "@/config/liveries";
import { getSystem } from "@/config/systems.config";
import { Grab } from "@/components/ui/Grab";
import { GameMedia } from "./GameMedia";

/** One console for everything: the front of a machine that takes any game. */
export function Slot({
  systemId,
  title,
  children,
  on,
  onPress,
}: {
  systemId: string | null;
  title: string;
  children?: React.ReactNode;
  /** the power light */
  on?: boolean;
  /** pressing the cartridge; without it there is still something to pull at */
  onPress?: () => void;
}) {
  return (
    <div className="mx-auto w-full max-w-[21rem]" style={liveryVars(systemId)}>
      {/* cut off along the opening only, so it can be pulled up and out sideways */}
      <div className="mx-auto w-[62%] px-1 pt-3" style={{ clipPath: "inset(-100vh -100vw 0)" }}>
        {/* remounting on every game replays the way in */}
        <div key={title} className="rk8-insert -mb-[17%]">
          <Grab onPress={onPress}>
            <GameMedia systemId={systemId} title={title}>
              {children}
            </GameMedia>
          </Grab>
        </div>
      </div>
      <div className="relative rounded-[14px] bg-[#e8eafb] px-6 pb-5 pt-0 text-ink shadow-[0_8px_0_#8d97dd]">
        {/* the opening */}
        <div className="mx-auto h-4 w-[72%] rounded-b-lg bg-surface-2" />
        <div className="mt-6 flex items-center justify-between">
          <span className="flex items-center gap-2.5">
            <span className={`h-3 w-3 rounded-full ${on ? "bg-[#1fd06f]" : "bg-[#e0393e]"}`} />
            <span className="font-display text-xl leading-none">rk8</span>
          </span>
          <span className="flex gap-2.5" aria-hidden>
            {[0, 1].map((i) => (
              <span key={i} className="grid h-7 w-14 grid-cols-4 place-items-center rounded-md bg-surface-2 px-2">
                {[0, 1, 2, 3].map((p) => (
                  <span key={p} className="h-1.5 w-1.5 rounded-full bg-[#8d97dd]" />
                ))}
              </span>
            ))}
          </span>
        </div>
      </div>
    </div>
  );
}

const PARADE = ["gb", "psx", "arcade-fbneo", "snes", "amiga", "pce", "n64", "genesis", "nes"];

/** Different machines' games go into the same slot, once through, then it rests. */
export function SlotParade() {
  const [i, setI] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (i >= PARADE.length - 1 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let t = window.setTimeout(function next() {
      // somebody has hold of this one: it stays until they let go
      if (box.current?.querySelector("[data-held]")) t = window.setTimeout(next, 700);
      else setI(i + 1);
    }, 1500);
    return () => window.clearTimeout(t);
  }, [i]);
  const system = getSystem(PARADE[i]!)!;
  return (
    <div ref={box} aria-hidden>
      <Slot systemId={system.id} title={system.name} on />
    </div>
  );
}
