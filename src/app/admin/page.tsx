import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/guards";
import {
  listPendingGames,
  listRestorableGames,
  moderationStats,
  recentAuditLog,
} from "@/lib/moderation";
import { listOpenReports, sweepExpiredDmca } from "@/lib/reports";
import { Page } from "@/components/ui/Page";
import { ModerationQueue, type QueueItem } from "@/components/admin/ModerationQueue";
import { ReportsQueue, type ReportItem } from "@/components/admin/ReportsQueue";
import {
  RestorableGames,
  type RestorableItem,
} from "@/components/admin/RestorableGames";

export const metadata: Metadata = { title: "Moderation" };
// always live — never cache the queue or audit tail
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await requireRole(["mod", "admin"], "/admin");
  // honor the 72h DMCA clock on every admin view (the byte path does too)
  await sweepExpiredDmca();
  const [pending, reports, restorable, audit, stats] = await Promise.all([
    listPendingGames(),
    listOpenReports(),
    listRestorableGames(),
    recentAuditLog(),
    moderationStats(),
  ]);
  const nowMs = Date.now();

  const restorableItems: RestorableItem[] = restorable.map((g) => ({
    id: g.id,
    title: g.title,
    systemId: g.systemId,
    takedownReason: g.takedownReason,
    takedownAt: g.takedownAt?.getTime() ?? null,
  }));

  const reportItems: ReportItem[] = reports.map((r) => ({
    id: r.report.id,
    type: r.report.type,
    body: r.report.body,
    reporterEmail: r.report.reporterEmail,
    createdAt: r.report.createdAt.getTime(),
    dmcaDeadlineAt: r.report.dmcaDeadlineAt?.getTime() ?? null,
    game:
      r.gameSlug && r.gameTitle && r.gameSystemId && r.gameStatus
        ? {
            id: r.report.gameId,
            title: r.gameTitle,
            slug: r.gameSlug,
            systemId: r.gameSystemId,
            status: r.gameStatus,
          }
        : null,
  }));

  const items: QueueItem[] = pending.map((r) => ({
    id: r.game.id,
    slug: r.game.slug,
    title: r.game.title,
    systemId: r.game.systemId,
    romSha256: r.game.romSha256,
    romFileName: r.game.romPath.slice(r.game.romPath.lastIndexOf("/") + 1),
    coverPath: r.game.coverPath,
    sizeBytes: r.game.sizeBytes,
    licenseClass: r.game.licenseClass,
    licenseNote: r.game.licenseNote,
    description: r.game.description,
    year: r.game.year,
    createdAt: r.game.createdAt.getTime(),
    submitter: r.submitterId
      ? { id: r.submitterId, label: r.submitterName || r.submitterEmail || r.submitterId }
      : null,
  }));

  const waiting = stats.pending === 1 ? "1 game is waiting" : `${stats.pending} games are waiting`;
  const open = stats.openReports === 1 ? "1 report is open" : `${stats.openReports} reports are open`;
  return (
    <Page title="Moderation" intro={`${waiting}, ${open}.`}>
      <section aria-labelledby="queue" className="pt-10">
        <h2 id="queue" className="mb-5 text-3xl">Waiting for review</h2>
        <ModerationQueue items={items} canBan={user.role === "admin"} />
      </section>
      <section aria-labelledby="reports" className="pt-14">
        <h2 id="reports" className="mb-5 text-3xl">Reports</h2>
        <ReportsQueue items={reportItems} nowMs={nowMs} />
      </section>
      {restorableItems.length > 0 && (
        <section aria-labelledby="restore" className="pt-14">
          <h2 id="restore" className="mb-3 text-3xl">Taken down, can come back</h2>
          <RestorableGames items={restorableItems} />
        </section>
      )}
      <section aria-labelledby="log" className="pt-14">
        <h2 id="log" className="mb-3 text-3xl">What was done</h2>
        {audit.length === 0 ? (
          <p className="text-lg">Nothing yet.</p>
        ) : (
          <ul>
            {audit.map((a) => {
              const meta = safeMeta(a.log.metaJson);
              return (
                <li key={a.log.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b py-3">
                  <span className="tabular-nums text-dim">{new Date(a.log.createdAt).toISOString().replace("T", " ").slice(0, 16)}</span>
                  <span className={`font-semibold ${actionColor(a.log.action)}`}>{a.log.action}</span>
                  <span className="min-w-0 break-all">{a.log.target}</span>
                  <span className="text-dim">
                    by {a.actorName || a.actorEmail || a.log.actorId || "RK8 itself"}
                    {meta.reason && `: ${meta.reason}`}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Page>
  );
}

function actionColor(action: string): string {
  if (action === "approve" || action === "restore") return "text-go";
  if (action === "reject" || action === "takedown" || action === "ban")
    return "text-stop";
  return "";
}

function safeMeta(json: string): { reason?: string } {
  try {
    const o = JSON.parse(json);
    return typeof o === "object" && o ? o : {};
  } catch {
    return {};
  }
}
