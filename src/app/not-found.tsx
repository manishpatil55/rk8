import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/ui/Page";

export const metadata: Metadata = { title: "Nothing here" };

export default function NotFound() {
  return (
    <Page title="No game in this slot" intro="There is nothing at this address. It may have moved, or it was never here.">
      <div className="mt-8 flex flex-wrap gap-4">
        <Link href="/" className="rk8-btn-primary">My games</Link>
        <Link href="/library" className="rk8-btn-ghost">Free games</Link>
      </div>
    </Page>
  );
}
