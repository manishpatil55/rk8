"use client";

import { useCallback, useState } from "react";
import { PlayerFrame } from "@/components/player/PlayerFrame";
import { getSystem } from "@/config/systems.config";
import { bytes } from "@/lib/client/words";
import { useConfirm } from "./useConfirm";
import { useSay } from "./useSay";

export interface QueueItem {
  id: string;
  slug: string;
  title: string;
  systemId: string;
  romSha256: string;
  romFileName: string;
  coverPath: string | null;
  sizeBytes: number;
  licenseClass: string;
  licenseNote: string | null;
  description: string;
  year: number | null;
  createdAt: number;
  submitter: { id: string; label: string } | null;
}

type GameAction = "approve" | "reject" | "takedown";
const DID: Record<GameAction, string> = { approve: "approved", reject: "not accepted", takedown: "taken down" };

/**
 * The moderation queue — one card per pending submission with in-browser
 * preview-play (authed /api/admin/rom) and one-click approve / reject /
 * takedown. Reject and takedown require a reason; the row leaves the list
 * optimistically on success. Ban (admin-only) acts on the uploader.
 */
export function ModerationQueue({
  items,
  canBan,
}: {
  items: QueueItem[];
  canBan: boolean;
}) {
  const [queue, setQueue] = useState(items);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const { say, toast } = useSay();
  const { confirm, dialog } = useConfirm();


  const moderate = useCallback(
    async (item: QueueItem, action: GameAction) => {
      const reason = (reasons[item.id] ?? "").trim();
      if ((action === "reject" || action === "takedown") && !reason) {
        say("Write a reason first.", "error");
        return;
      }
      if (
        action === "takedown" &&
        (await confirm({
          title: "Take it down?",
          body: `This deletes the file of ${item.title} for good.`,
          confirmLabel: "Take down",
          danger: true,
        })) === null
      )
        return;

      setBusy(item.id);
      try {
        const res = await fetch("/api/admin/moderate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ gameId: item.id, action, reason: reason || undefined }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || data.error || "failed");
        setQueue((q) => q.filter((g) => g.id !== item.id));
        if (preview === item.id) setPreview(null);
        say(`${item.title}: ${DID[action]}.`);
      } catch (e) {
        say(e instanceof Error ? e.message : "That didn't work. Try again.", "error");
      } finally {
        setBusy(null);
      }
    },
    [confirm, preview, reasons, say],
  );

  const ban = useCallback(
    async (item: QueueItem) => {
      if (!item.submitter) return;
      const reason = await confirm({
        title: "Ban this account?",
        body: `${item.submitter.label} is signed out everywhere at once and can't share games any more.`,
        input: { placeholder: "Reason", required: true },
        confirmLabel: "Ban",
        danger: true,
      });
      if (reason === null) return; // cancelled; the modal enforces a non-empty reason

      setBusy(item.id);
      try {
        const res = await fetch(`/api/admin/users/${item.submitter.id}/ban`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "ban", reason: reason.trim() }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || data.error || "failed");
        say(`${item.submitter.label} is banned.`);
      } catch (e) {
        say(e instanceof Error ? e.message : "The ban didn't work. Try again.", "error");
      } finally {
        setBusy(null);
      }
    },
    [confirm, say],
  );

  if (queue.length === 0) return <p className="text-lg">Nothing is waiting for review.{toast}</p>;

  return (
    <div className="flex flex-col gap-5">
      {queue.map((item) => {
        const system = getSystem(item.systemId);
        const isBusy = busy === item.id;
        const reason = reasons[item.id] ?? "";
        return (
          <article key={item.id} className="rk8-panel p-5 md:p-6">
            <h3 className="text-xl font-bold">{item.title}</h3>
            <p className="mt-1 text-dim">
              {system?.name ?? item.systemId}
              {item.year ? `, ${item.year}` : ""}, {item.licenseClass.replace("_", " ")}, {bytes(item.sizeBytes)}, from{" "}
              {item.submitter ? item.submitter.label : "the starter games"}
            </p>
            <p className="mt-1 break-all text-sm text-dim">
              {item.romFileName}, SHA-256 {item.romSha256.slice(0, 16)}
            </p>
            {item.description && <p className="mt-3 max-w-[68ch]">{item.description}</p>}
            {item.licenseNote && <p className="mt-2 max-w-[68ch] break-words text-dim">{item.licenseNote}</p>}

            {/* in-browser preview-play (authed rom route) */}
            {preview === item.id && system && (
              <div className="mt-4">
                <PlayerFrame
                  inline
                  systemId={item.systemId}
                  title={item.title}
                  slug={item.slug}
                  gameKey={item.romSha256}
                  rom={{
                    kind: "url",
                    url: `/api/admin/rom/${item.id}`,
                    fileName: item.romFileName,
                  }}
                />
              </div>
            )}

            {/* reason field — required for reject / takedown */}
            <input
              type="text"
              value={reason}
              onChange={(e) =>
                setReasons((r) => ({ ...r, [item.id]: e.target.value }))
              }
              placeholder="Reason, needed to turn it down"
              aria-label={`Reason for ${item.title}`}
              maxLength={500}
              className="rk8-input mt-4 w-full"
            />

            {/* actions */}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="rk8-btn-ghost"
                disabled={isBusy}
                onClick={() => setPreview((p) => (p === item.id ? null : item.id))}
              >
                {preview === item.id ? "Close the game" : "Try it"}
              </button>
              <button
                type="button"
                className="rk8-btn-primary"
                disabled={isBusy}
                onClick={() => moderate(item, "approve")}
              >
                Approve
              </button>
              <button
                type="button"
                className="rk8-btn-ghost"
                disabled={isBusy}
                onClick={() => moderate(item, "reject")}
              >
                Turn down
              </button>
              <button
                type="button"
                className="rk8-btn-ghost rk8-btn-danger"
                disabled={isBusy}
                onClick={() => moderate(item, "takedown")}
              >
                Take down
              </button>
              {canBan && item.submitter && (
                <button
                  type="button"
                  className="rk8-btn-ghost rk8-btn-danger ml-auto"
                  disabled={isBusy}
                  onClick={() => ban(item)}
                >
                  Ban the sender
                </button>
              )}
            </div>
          </article>
        );
      })}

      {toast}
      {dialog}
    </div>
  );
}
