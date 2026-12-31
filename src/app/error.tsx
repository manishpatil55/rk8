"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Page } from "@/components/ui/Page";

/** Something in a page broke. The header stays, and `reset` draws the page again. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Page title="This page broke" intro="Your games and saves are fine. Try the page again, or go back to your shelf.">
      <div className="mt-8 flex flex-wrap gap-4">
        <button type="button" onClick={reset} className="rk8-btn-primary">Try again</button>
        <Link href="/" className="rk8-btn-ghost">My games</Link>
      </div>
      {error.digest && <p className="mt-6 text-sm text-dim">Error number {error.digest}</p>}
    </Page>
  );
}
