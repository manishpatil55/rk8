"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { MANUFACTURERS, SYSTEM_COUNT, SYSTEMS, type SystemDef } from "@/config/systems.config";
import type { ShelfGame } from "@/lib/client/shelf";
import { GameMedia } from "./GameMedia";
import { FilterRow, FilterSelect, type FilterOption } from "./Filter";

/** free games per machine */
export type FreeCounts = Record<string, number>;

type Order = "maker" | "title" | "year";
const ORDERS: Record<Order, (a: SystemDef, b: SystemDef) => number> = {
  maker: (a, b) => SYSTEMS.indexOf(a) - SYSTEMS.indexOf(b),
  title: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
  year: (a, b) => a.yearIntro - b.yearIntro,
};

const MAKERS: FilterOption[] = [
  { value: "", label: "All" },
  ...MANUFACTURERS.map((m) => ({ value: m.id, label: m.label })),
];

/** Start from the machine: every one as an object, and what there is to play on it. */
export function MachineWall({ games, free }: { games: ShelfGame[]; free: FreeCounts }) {
  const [maker, setMaker] = useState("");
  const [order, setOrder] = useState<Order>("maker");
  const mine = useMemo(() => {
    const by: Record<string, number> = {};
    for (const g of games) if (g.systemId) by[g.systemId] = (by[g.systemId] ?? 0) + 1;
    return by;
  }, [games]);
  const shown = SYSTEMS.filter((s) => !maker || s.manufacturer === maker).sort(ORDERS[order]);

  return (
    <section aria-labelledby="machines" className="pt-16">
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <h2 id="machines" className="mr-auto text-3xl max-md:w-full">
          {SYSTEM_COUNT} machines
        </h2>
        <div className="grid grid-cols-2 gap-3 max-md:w-full">
        <FilterSelect options={MAKERS} value={maker} onChange={setMaker} label="Maker" />
        <select value={order} onChange={(e) => setOrder(e.target.value as Order)} aria-label="Order machines by" className="rk8-input min-w-0 md:col-span-2">
          <option value="maker">By maker</option>
          <option value="title">A to Z</option>
          <option value="year">Oldest first</option>
        </select>
        </div>
      </div>
      <FilterRow options={MAKERS} value={maker} onChange={setMaker} label="Maker" className="mb-7" />
      <div className="rk8-shelf rk8-shelf-small">
        {shown.map((s) => {
          const counts = [
            mine[s.id] && `${mine[s.id]} yours`,
            free[s.id] && `${free[s.id]} free`,
          ].filter(Boolean);
          return (
            <div key={s.id}>
              <div className="rk8-stand">
                <Link href={`/machine/${s.id}`} className="block" aria-label={s.name}>
                  <GameMedia systemId={s.id} title={s.shortName} />
                </Link>
              </div>
              <div className="pr-3 pt-4">
                <p className="text-balance font-semibold leading-snug">{s.name}</p>
                <p className={`mt-0.5 text-sm ${counts.length ? "text-coin" : "text-dim"}`}>
                  {counts.length ? counts.join(", ") : `From ${s.yearIntro}`}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
