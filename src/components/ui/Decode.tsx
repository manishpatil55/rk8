"use client";

import { useEffect, useRef } from "react";

const NOISE = "#%&*+=/<>?0123456789";
/** "reading 3 of 9" and "reading 4 of 9" are the same message */
const shape = (s: string) => s.replace(/\d+/g, "0");

/** Lettering on a television finding its signal: noise first, then the words,
 *  left to right. The words are in the page from the start, for screen readers
 *  and so that nothing around them moves. */
export function Decode({ text, className = "" }: { text: string; className?: string }) {
  const show = useRef<HTMLSpanElement>(null);
  const last = useRef<string | null>(null);
  useEffect(() => {
    const el = show.current!;
    const same = last.current !== null && shape(last.current) === shape(text);
    last.current = text;
    if (same || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = text;
      return;
    }
    const took = Math.min(620, 180 + text.length * 16);
    const from = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const sure = Math.floor(((now - from) / took) * text.length);
      el.textContent =
        sure >= text.length
          ? text
          : text.slice(0, Math.max(0, sure)) +
            [...text.slice(Math.max(0, sure))]
              .map((c, i) => (c === " " || i > 9 ? " " : NOISE[Math.floor(Math.random() * NOISE.length)]))
              .join("");
      if (sure < text.length) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [text]);
  return (
    <span className={`relative inline-block max-w-full ${className}`}>
      <span className="opacity-0">{text}</span>
      <span ref={show} aria-hidden className="absolute inset-0 whitespace-pre-wrap" />
    </span>
  );
}
