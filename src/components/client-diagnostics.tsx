"use client";

import { useEffect } from "react";

// TEMPORARY: reports whether the page's JavaScript started, which buttons
// taps land on, and any errors, to /api/client-log. Only button labels and
// error messages are sent. Remove once the iPhone bug is fixed.
export function reportClient(event: string, detail?: string) {
  try {
    const payload = JSON.stringify({
      event,
      detail: detail ?? "",
      path: location.pathname,
      ua: navigator.userAgent,
      w: `${innerWidth}x${innerHeight}`,
    });
    if (!navigator.sendBeacon?.("/api/client-log", new Blob([payload], { type: "application/json" }))) {
      fetch("/api/client-log", { method: "POST", body: payload, keepalive: true }).catch(() => {});
    }
  } catch {
    // never let diagnostics break the page
  }
}

export function ClientDiagnostics() {
  useEffect(() => {
    reportClient("scripts-started");
    const onError = (e: ErrorEvent) => reportClient("error", `${e.message} @ ${e.filename}:${e.lineno}`);
    const onRejection = (e: PromiseRejectionEvent) => reportClient("unhandled-rejection", String(e.reason));
    // Capture phase, so we see the tap even if something stops it later.
    const onPointer = (e: Event) => {
      const el = e.target as Element | null;
      const btn = el?.closest?.("button, a, label");
      const what = btn ? `${btn.tagName.toLowerCase()}:"${(btn.textContent ?? "").trim().slice(0, 30)}"` : `${el?.tagName?.toLowerCase()}`;
      reportClient(e.type, what);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    document.addEventListener("click", onPointer, true);
    document.addEventListener("touchend", onPointer, true);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      document.removeEventListener("click", onPointer, true);
      document.removeEventListener("touchend", onPointer, true);
    };
  }, []);
  return null;
}
