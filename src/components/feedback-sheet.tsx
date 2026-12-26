"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/provider";
import { createClient } from "@/lib/supabase/client";
import { FEEDBACK_MAX, toFeedback } from "@/lib/feedback";
import { DragHandle } from "./drag-handle";
import { PageDim } from "./page-dim";
import { useDragToClose } from "@/lib/use-drag-to-close";

// Vercel fills this in on every deployment; locally it is "dev" (as in error-reporter.tsx).
const VERSION = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "dev";

type Status = "idle" | "sending" | "sent" | "failed" | "tooMany";

/**
 * "Report a problem": a sheet with one free-text box (ADR 0019, update 1).
 * The page, the device and the version are attached for the user. The owner
 * gets it by email within 10 minutes (alerts.yml).
 */
export function FeedbackSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useT();
  const { ref: panel, dismiss } = useDragToClose<HTMLDivElement>(onClose, open);
  const [text, setText] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setStatus("idle");
      dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // After a report goes out: a clear "sent" for a moment, then the sheet slides away by itself.
  useEffect(() => {
    if (status !== "sent") return;
    const timer = setTimeout(dismiss, 1800);
    return () => clearTimeout(timer);
  }, [status, dismiss]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const r = toFeedback(text, location.href, navigator.userAgent);
    if (!r) return;
    (document.activeElement as HTMLElement | null)?.blur(); // closes the phone keyboard
    setStatus("sending");
    const { data, error } = await createClient().rpc("report_feedback", {
      p_message: r.message, p_page: r.page, p_device: r.device, p_version: VERSION,
    });
    if (error) return setStatus("failed");
    if (!data) return setStatus("tooMany");
    setText("");
    setStatus("sent");
  }

  const note = { idle: null, sending: null, sent: null, failed: t.feedback.failed, tooMany: t.feedback.tooMany }[status];

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // Escape: slides away like every other way to close.
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => e.target === e.currentTarget && dismiss()}
      aria-label={t.feedback.title}
      className="sheet-gentle-dialog m-0 mt-auto w-full max-w-none overflow-clip md:overflow-visible bg-transparent p-0 open:flex sm:mx-auto sm:max-w-xl md:my-auto md:max-w-lg md:p-6"
    >
      {open && <PageDim />}
      <div ref={panel} tabIndex={-1} className="sheet-up sheet-gentle outline-none flex max-h-[85dvh] w-full flex-col gap-3 overflow-y-auto overscroll-contain rounded-t-2xl bg-background p-4 pb-[calc(1rem+var(--nav-safe))] md:rounded-2xl md:pb-4 text-foreground shadow-xl">
        <DragHandle />
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t.feedback.title}</h2>
          <button type="button" onClick={dismiss} aria-label={t.common.close} className="size-9 rounded-full text-xl text-muted hover:bg-surface">
            ×
          </button>
        </div>
        {status === "sent" ? (
          <div role="status" className="flex flex-col items-center gap-2 py-8 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-accent text-2xl text-on-accent" aria-hidden="true">
              ✓
            </span>
            <p className="font-medium">{t.feedback.sent}</p>
          </div>
        ) : (
          <form onSubmit={send} className="flex flex-col gap-3">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              dir="auto"
              rows={5}
              maxLength={FEEDBACK_MAX}
              placeholder={t.feedback.placeholder}
              aria-label={t.feedback.title}
              className="rounded-lg border border-muted/80 bg-surface px-3 py-2 text-base"
            />
            <p className="text-xs text-muted">{t.feedback.attached}</p>
            {note && (
              <p role="status" className="text-sm text-danger">
                {note}
              </p>
            )}
            <button
              type="submit"
              disabled={!text.trim() || status === "sending"}
              className="rounded-full bg-accent px-4 py-2.5 font-medium text-on-accent disabled:opacity-50"
            >
              {status === "sending" ? t.feedback.sending : t.feedback.send}
            </button>
          </form>
        )}
      </div>
    </dialog>
  );
}

/** A pill button that opens the sheet: for the help section in settings. */
export function FeedbackButton() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded-full border border-muted/40 px-4 py-2 text-sm">
        {t.feedback.row[0]}
      </button>
      <FeedbackSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
