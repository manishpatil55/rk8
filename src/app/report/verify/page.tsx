import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/ui/Page";
import { verifyReport } from "@/lib/reports";

export const metadata: Metadata = { title: "Confirm a notice" };
export const dynamic = "force-dynamic";

/**
 * DMCA email-verification landing. The reporter clicks the link from their
 * inbox; only here is the 72h auto-takedown clock armed. This round-trip is the
 * gate that stops an anonymous, unverified notice from arming the clock.
 */
export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; token?: string }>;
}) {
  const { id, token } = await searchParams;

  let state: "ok" | "already" | "error" = "error";
  if (id && token) {
    try {
      const res = await verifyReport(id, token);
      state = res.alreadyVerified ? "already" : "ok";
    } catch {
      state = "error";
    }
  }

  const policy = <Link href="/dmca" className="cmd-link text-coin">copyright page</Link>;
  if (state === "error")
    return (
      <Page
        title="This link doesn't work any more"
        intro={
          <>
            It may have been mistyped or already used. If you still wish to file a takedown notice, please submit it again
            from the game page, or contact our designated agent on the {policy}.
          </>
        }
      />
    );
  return (
    <Page
      title={state === "already" ? "This notice was already confirmed" : "Your notice is confirmed"}
      intro={
        <>
          Thank you. A moderator has been alerted and will review the notice. If it is not actioned sooner, the listing is
          removed automatically within 72 hours of confirmation. The full policy is on the {policy}.
        </>
      }
    />
  );
}
