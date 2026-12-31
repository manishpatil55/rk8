"use client";

import { useEffect, useState } from "react";
import { listGames, onShelfChange, type ShelfGame } from "@/lib/client/shelf";

/** the player's own games, kept up to date. null = still reading storage */
export function useShelf(): ShelfGame[] | null {
  const [games, setGames] = useState<ShelfGame[] | null>(null);
  useEffect(() => {
    let gone = false;
    const refresh = () => void listGames().then((list) => !gone && setGames(list));
    refresh();
    const stop = onShelfChange(refresh);
    return () => {
      gone = true;
      stop();
    };
  }, []);
  return games;
}
