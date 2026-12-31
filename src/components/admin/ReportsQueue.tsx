"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { getSystem } from "@/config/systems.config";
import { useConfirm } from "./useConfirm";
import { useSay } from "./useSay";

export interface ReportItem {
  id: string;
  type: "dmca" | "broken" | "wrong_info" | "other";
  body: string;
  reporterEmail: string | null;
  createdAt: number;
  dmcaDeadlineAt: number | null;
  game: {
    id: string;
    title: string;
    slug: string;
    systemId: string;
    status: string;
  } | null;
}


const TYPE_LABEL: Record<ReportItem["type"], string> = {
  dmca: "Copyright notice",
  broken: "It doesn't run",
  wrong_info: "Wrong details",
  other: "Something else",
};

/** how long until a copyright notice takes the game down by itself */
function deadlineLabel(deadline: number | null, nowMs: number): string | null {
  if (!deadline) return null;
  const ms = deadline - nowMs;
  if (ms <= 0) return "The time is up, it comes down by itself.";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `Comes down by itself in ${h} h ${m} min.`;
}

/**
 * Open report tickets. DMCA tickets carry a 72h countdown; `action` takes the
 * game down (and resolves sibling tickets), `dismiss` closes the ticket alone.
 * Resolved tickets leave the list optimistically.
 */
export function ReportsQueue({
  items,
  nowMs,
}: {
  items: ReportItem[];
  nowMs: number;
}) {
  const [queue, setQueue] = useState(items);
  const [busy, setBusy] = useState<string | null>(null);
  const { say, toast } = useSay();
  const { confirm, dialog } = useConfirm();


  const resolve = useCallback(
    async (item: ReportItem, action: "action" | "dismiss") => {
      if (
        action === "action" &&
        (await confirm({
          title: "Take it down?",
          body: `This deletes the file of ${item.game?.title ?? "this game"} for good.`,
          confirmLabel: "Take down",
          danger: true,
        })) === null
      )
        return;

      setBusy(item.id);
      try {
        const res = await fetch("/api/admin/reports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reportId: item.id, action }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || data.error || "failed");
        setQueue((q) => q.filter((r) => r.id !== item.id));
        say(action === "action" ? "The game is taken down." : "The report is closed.");
      } catch (e) {
        say(e instanceof Error ? e.message : "That didn't work. Try again.", "error");
      } finally {
        setBusy(null);
      }
    },
    [confirm, say],
  );

  if (queue.length === 0) return <p className="text-lg">No open reports.{toast}</p>;

  return (
    <div className="flex flex-col gap-5">
      {queue.map((item) => {
        const isBusy = busy === item.id;
        const system = item.game ? getSystem(item.game.systemId) : undefined;
        const dl = item.type === "dmca" ? deadlineLabel(item.dmcaDeadlineAt, nowMs) : null;
        return (
          <article key={item.id} className="rk8-panel p-5 md:p-6">
            <h3 className="text-xl font-bold">
              {TYPE_LABEL[item.type]}:{" "}
              {item.game ? (
                <Link href={`/play/${item.game.systemId}/${item.game.slug}`} className="cmd-link">{item.game.title}</Link>
              ) : (
                "a game that is gone"
              )}
            </h3>
            <p className="mt-1 text-dim">
              {system && `${system.name}, `}
              {new Date(item.createdAt).toISOString().slice(0, 10)}
              {item.game && item.game.status !== "approved" ? `, ${item.game.status}` : ""}
            </p>
            {dl && <p className="mt-2 font-semibold text-stop">{dl}</p>}
            <p className="mt-3 max-w-[68ch] whitespace-pre-wrap">{item.body}</p>
            {item.reporterEmail && <p className="mt-2 break-all text-dim">From {item.reporterEmail}</p>}
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" className="rk8-btn-ghost rk8-btn-danger" disabled={isBusy || !item.game} onClick={() => resolve(item, "action")}>
                Take the game down
              </button>
              <button type="button" className="rk8-btn-ghost" disabled={isBusy} onClick={() => resolve(item, "dismiss")}>
                Close the report
              </button>
            </div>
          </article>
        );
      })}
      {toast}
      {dialog}
    </div>
  );
}
