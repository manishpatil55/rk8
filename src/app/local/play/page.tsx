import type { Metadata } from "next";
import { Suspense } from "react";
import { Screen, ShelfPlayer } from "@/components/shelf/ShelfPlayer";

export const metadata: Metadata = { title: "Playing" };

export default function LocalPlayPage() {
  return (
    <Suspense fallback={<Screen />}>
      <ShelfPlayer />
    </Suspense>
  );
}
