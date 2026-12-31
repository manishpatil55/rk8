import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportForm } from "@/components/reports/ReportForm";
import { Page } from "@/components/ui/Page";
import { getSystem } from "@/config/systems.config";
import { getGameById } from "@/lib/games";

export const metadata: Metadata = { title: "Report a problem" };
export const dynamic = "force-dynamic";

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const game = await getGameById(id);
  if (!game) notFound();

  // already gone, so there is nothing left to report
  if (game.status === "takedown")
    return (
      <Page
        title="This game is already gone"
        intro={
          <>
            It was taken down at the request of the rights holder.{" "}
            <Link href="/dmca" className="cmd-link text-coin">How that works</Link>
          </>
        }
      />
    );

  return (
    <Page
      title="Report a problem"
      intro={
        <>
          With <b className="text-white">{game.title}</b> for {getSystem(game.systemId)?.name ?? game.systemId}. If you hold
          the copyright, choose the copyright notice. You don&apos;t need an account for it, and the{" "}
          <Link href="/dmca" className="cmd-link text-coin">full policy</Link> says what happens next.
        </>
      }
    >
      <ReportForm gameId={game.id} gameTitle={game.title} />
    </Page>
  );
}
