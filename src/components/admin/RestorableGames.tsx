"use client";

import { useCallback, useState } from "react";
import { getSystem } from "@/config/systems.config";
import { useConfirm } from "./useConfirm";
import { useSay } from "./useSay";

export interface RestorableItem {
  id: string;
  title: string;
  systemId: string;
  takedownReason: string | null;
  takedownAt: number | null;
}

/**
 * Reversible auto-suspensions: games taken down (mostly by the 72h DMCA sweep)
 * whose bytes were retained. A moderator can restore one if the notice turns
 * out to be wrong — the counterweight to anonymous, automated takedowns.
 */
export function RestorableGames({ items }: { items: RestorableItem[] }) {
  const [queue, setQueue] = useState(items);
  const [busy, setBusy] = useState<string | null>(null);
  const { say, toast } = useSay();
  const { confirm, dialog } = useConfirm();


  const restore = useCallback(
    async (item: RestorableItem) => {
      if (
        (await confirm({
          title: "Put it back?",
          body: `Everybody can play ${item.title} again.`,
          confirmLabel: "Put back",
        })) === null
      )
        return;
      setBusy(item.id);
      try {
        const res = await fetch("/api/admin/moderate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ gameId: item.id, action: "restore" }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || data.error || "failed");
        setQueue((q) => q.filter((g) => g.id !== item.id));
        say(`${item.title} is back.`);
      } catch (e) {
        say(e instanceof Error ? e.message : "That didn't work. Try again.", "error");
      } finally {
        setBusy(null);
      }
    },
    [confirm, say],
  );

  return (
    <>
      {queue.length === 0 && <p className="text-lg">Nothing left to put back.</p>}
      <ul>
        {queue.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b py-4">
            <span className="min-w-0">
              <span className="block font-semibold">{item.title}</span>
              <span className="block text-sm text-dim">
                {getSystem(item.systemId)?.name ?? item.systemId}
                {item.takedownAt && `, taken down ${new Date(item.takedownAt).toISOString().slice(0, 10)}`}
                {item.takedownReason && `. ${item.takedownReason}`}
              </span>
            </span>
            <button type="button" className="rk8-btn-ghost" disabled={busy === item.id} onClick={() => restore(item)}>
              Put back
            </button>
          </li>
        ))}
      </ul>
      {toast}
      {dialog}
    </>
  );
}
