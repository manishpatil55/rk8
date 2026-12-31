"use client";

import { useEffect } from "react";
import { asset } from "@/lib/site";
import "./globals.css";

/** The last resort: the layout itself broke, so this brings its own page. It
 *  leans on nothing that could have been the cause, not even the fonts. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <html lang="en">
      <body className="grid min-h-dvh place-items-center px-4">
        <title>RK8 stopped</title>
        <main className="w-full max-w-xl">
          <h1 className="text-5xl">RK8 stopped</h1>
          <p className="mt-4 text-lg text-dim">Your games and saves are fine. Start it again to get back to them.</p>
          <div className="mt-8 flex flex-wrap gap-4">
            <button type="button" onClick={reset} className="rk8-btn-primary">Start again</button>
            {/* a real page load, not a client route: everything is set up afresh */}
            <a href={asset("/")} className="rk8-btn-ghost">My games</a>
          </div>
          {error.digest && <p className="mt-6 text-sm text-dim">Error number {error.digest}</p>}
        </main>
      </body>
    </html>
  );
}
