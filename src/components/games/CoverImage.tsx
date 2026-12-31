"use client";

import { useLayoutEffect, useRef, useState } from "react";

/* Covers that arrive close together are shown together, instead of popping up
   one by one down the shelf. */
const GATHER_MS = 90;
const MOST_MS = 400;
let ready: (() => void)[] = [];
let since = 0;
let timer = 0;

function together(show: () => void) {
  const now = performance.now();
  if (ready.length === 0) since = now;
  ready.push(show);
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    const all = ready;
    ready = [];
    for (const s of all) s();
  }, Math.max(0, Math.min(GATHER_MS, since + MOST_MS - now)));
}

/** A cover on a label. Its box is there from the start, so nothing moves. */
export function CoverImage({ src }: { src: string }) {
  const img = useRef<HTMLImageElement>(null);
  const [state, setState] = useState<"waiting" | "fading" | "here">("waiting");
  // one the browser already had is simply there
  useLayoutEffect(() => {
    if (img.current?.complete && img.current.naturalWidth > 0) setState("here");
  }, [src]);
  return (
    // covers are files of unknown size, so a plain img is right here
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={img} src={src} alt="" loading="lazy" decoding="async"
      onLoad={() => together(() => setState((now) => (now === "waiting" ? "fading" : now)))}
      className={`h-full w-full object-cover ${state === "waiting" ? "opacity-0" : "opacity-100"} ${
        state === "fading" ? "transition-opacity duration-300 motion-reduce:transition-none" : ""
      }`}
    />
  );
}
