"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check } from "@/components/ui/Check";

type Tone = "info" | "error";

/** one line at the bottom of the screen about what just happened */
export function useSay() {
  const [said, setSaid] = useState<{ text: string; tone: Tone } | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const say = useCallback((text: string, tone: Tone = "info") => {
    setSaid({ text, tone });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSaid(null), 4000);
  }, []);
  const toast = said && (
    <p
      key={said.text} role={said.tone === "error" ? "alert" : "status"}
      className={`rk8-arrive fixed bottom-24 left-4 right-4 z-[70] flex items-center gap-2.5 rounded-xl px-5 py-3.5 font-semibold text-ink md:bottom-6 md:left-8 md:right-auto ${
        said.tone === "error" ? "bg-stop" : "bg-white"
      }`}
    >
      {said.tone === "info" && <Check />}
      {said.text}
    </p>
  );
  return { say, toast };
}
