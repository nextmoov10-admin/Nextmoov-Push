"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Tells the site one page was seen, and where the visitor came from. No cookie and nothing
 * kept in the browser; a visitor who asked not to be tracked is not counted at all.
 */
export function TrafficBeacon() {
  const path = usePathname();
  useEffect(() => {
    if (!path || path.startsWith("/admin")) return;
    if (navigator.doNotTrack === "1" || (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
    const body = JSON.stringify({ p: path, q: window.location.search.slice(0, 400), r: document.referrer.slice(0, 400) });
    try {
      if (!navigator.sendBeacon?.("/api/t/", body)) void fetch("/api/t/", { method: "POST", body, keepalive: true }).catch(() => {});
    } catch {}
  }, [path]);
  return null;
}
