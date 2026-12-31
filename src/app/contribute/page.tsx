import type { Metadata } from "next";
import Link from "next/link";
import { ContributeForm } from "@/components/contribute/ContributeForm";
import { Page } from "@/components/ui/Page";
import { requireUser } from "@/lib/auth/guards";
import { countPending, PENDING_CAP } from "@/lib/contribute";

export const metadata: Metadata = { title: "Share a game" };
export const dynamic = "force-dynamic";

export default async function ContributePage() {
  const user = await requireUser("/contribute");
  const slotsLeft = Math.max(0, PENDING_CAP - (await countPending(user.id)));
  return (
    <Page
      title="Share a game"
      intro={
        <>
          For games you made, or that are free for everybody to pass on. A moderator looks at each one before anybody else
          sees it. Commercial games are removed, and whoever keeps sending them is banned. The{" "}
          <Link href="/legal" className="cmd-link text-coin">legal notice</Link> has the rules.
        </>
      }
    >
      <ContributeForm slotsLeft={slotsLeft} />
    </Page>
  );
}
