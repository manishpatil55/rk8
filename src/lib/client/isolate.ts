"use client";

import { asset, FILES_ONLY } from "@/lib/site";

const TRIED = "rk8:isolating";

/**
 * The heavy machines run on several threads, which browsers only allow on a page
 * sent with two special headers. A plain file host can't send them, so a service
 * worker (site/public/sw.js) adds them, and the page has to load once more to get
 * them. True means that reload is on its way. Without it the machine still tries.
 */
export async function isolate(): Promise<boolean> {
  if (!FILES_ONLY || !("serviceWorker" in navigator)) return false;
  try {
    if (window.crossOriginIsolated) {
      sessionStorage.removeItem(TRIED);
      return false;
    }
    if (sessionStorage.getItem(TRIED)) return false;
    await navigator.serviceWorker.register(asset("/sw.js"), { scope: asset("/") });
    await navigator.serviceWorker.ready;
    sessionStorage.setItem(TRIED, "1");
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}
