"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { reportGate, toReport, type ErrorKind } from "@/lib/client-errors";

// Vercel fills this in on every deployment; locally it is "dev".
const VERSION = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "dev";
const pass = reportGate();

/**
 * Sends an error on this device to the owner (ADR 0019). Never throws: a
 * report that fails is dropped. A signed-out visitor's report is refused by
 * the database, so it is not even sent.
 */
export function reportError(kind: ErrorKind, error: unknown) {
  try {
    const r = toReport(kind, error, location.href, navigator.userAgent);
    if (!r || !pass(r)) return;
    const db = createClient();
    void db.auth.getSession().then(({ data }) => {
      if (!data.session) return;
      return db.rpc("report_client_error", {
        p_kind: r.kind, p_message: r.message, p_detail: r.detail ?? "",
        p_page: r.page, p_device: r.device, p_version: VERSION,
      });
    }).catch(() => {});
  } catch {}
}

/** Listens for crashes and failed promises anywhere in the app. Renders nothing. */
export function ErrorReporter() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => reportError("error", e.error ?? e.message);
    const onRejection = (e: PromiseRejectionEvent) => reportError("rejection", e.reason);
    addEventListener("error", onError);
    addEventListener("unhandledrejection", onRejection);
    return () => {
      removeEventListener("error", onError);
      removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
