"use client";

import Link from "@/components/link";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { useT } from "@/i18n/provider";
import { DragHandle } from "./drag-handle";
import { PageDim } from "./page-dim";
import { syncThemeColor } from "@/lib/theme-color";
import { useDragToClose } from "@/lib/use-drag-to-close";
import { LineIcon } from "./line-icon";

type Theme = "system" | "light" | "dark";

// What "More" holds, grouped. Each row opens its own page (spec: "More" and its pages).
// Texts come from the dictionary: [label, hint] under more.links.
export const MORE_GROUPS = [
  {
    title: "cellar",
    links: [
      { href: "/history", text: "history", icon: "glass" },
      { href: "/fridges", text: "fridges", icon: "fridge" },
      { href: "/ai", text: "ai", icon: "sparkle" },
    ],
  },
  { title: "people", links: [{ href: "/sharing", text: "sharing", icon: "people" }] },
  {
    title: "help",
    links: [
      { href: "/settings", text: "settings", icon: "sliders" },
      { href: "/guide", text: "guide", icon: "book" },
      { href: "/install", text: "install", icon: "phone" },
    ],
  },
] as const;

/**
 * "More" as a sheet that slides up from the bottom, instead of a page:
 * one tap shows every less-used place, grouped, plus the look of the app.
 * A native <dialog> gives focus handling, Esc and the backdrop for free.
 */
export function MoreSheet({ open, onClose, onReport }: { open: boolean; onClose: () => void; onReport: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useT();
  const { ref: panel, dismiss } = useDragToClose<HTMLDivElement>(onClose, open);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const sheet = dialog.firstElementChild as HTMLElement | null;
      // Safari focuses an element of its own choosing when a dialog opens and
      // scrolls to it while the sheet is still sliding up from below the
      // screen: the sheet showed up high, scrolled to its bottom, then jumped.
      // Marking the sheet itself as the element to focus keeps it at the top.
      sheet?.setAttribute("autofocus", "");
      dialog.showModal();
      if (sheet) {
        sheet.scrollTop = 0;
        sheet.focus({ preventScroll: true });
      }
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // Escape: slides away like every other way to close.
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      // A tap on the backdrop (the dialog element itself, outside the panel) closes it, sliding down.
      onClick={(e) => e.target === e.currentTarget && dismiss()}
      aria-label={t.more.title}
      // overflow-clip: while the sheet slides up from below, it sticks out of
      // the dialog, and Safari scrolled the dialog to show it: the sheet was
      // drawn above its place for a moment and then jumped down. Clipped, the
      // dialog cannot scroll at all (overflow-hidden still can, by script).
      className="sheet-gentle-dialog m-0 mt-auto w-full max-w-none overflow-clip bg-transparent p-0 open:flex sm:mx-auto sm:max-w-xl md:my-auto md:max-w-lg md:p-6"
    >
      {open && <PageDim />}
      <div ref={panel} tabIndex={-1} className="sheet-up sheet-gentle outline-none flex max-h-[85dvh] w-full flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-2xl bg-background p-4 pb-[calc(1rem+var(--nav-safe))] md:rounded-2xl md:pb-4 text-foreground shadow-xl">
        <DragHandle />
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t.more.title}</h2>
          <button type="button" onClick={dismiss} aria-label={t.common.close} className="size-9 rounded-full text-xl text-muted hover:bg-surface">
            ×
          </button>
        </div>
        {MORE_GROUPS.map((group) => (
          <section key={group.title} className="flex flex-col gap-1.5">
            <h3 className="text-xs font-medium text-muted">{t.more.groups[group.title]}</h3>
            <ul className="flex flex-col divide-y divide-muted/15 rounded-xl bg-surface shadow-sm">
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} onClick={onClose} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="text-accent">
                      <LineIcon name={link.icon} />
                    </span>
                    <span className="flex flex-1 flex-col">
                      <span className="font-medium">{t.more.links[link.text][0]}</span>
                      <span className="text-xs text-muted">{t.more.links[link.text][1]}</span>
                    </span>
                    <span className="text-muted" aria-hidden="true">
                      {t.common.forward}
                    </span>
                  </Link>
                </li>
              ))}
              {/* Not a page: it closes this sheet and opens the report sheet. */}
              {group.title === "help" && (
                <li>
                  <button type="button" onClick={onReport} className="flex w-full items-center gap-3 px-3 py-2.5 text-start">
                    <span className="text-accent">
                      <LineIcon name="chat" />
                    </span>
                    <span className="flex flex-1 flex-col">
                      <span className="font-medium">{t.feedback.row[0]}</span>
                      <span className="text-xs text-muted">{t.feedback.row[1]}</span>
                    </span>
                  </button>
                </li>
              )}
            </ul>
          </section>
        ))}
        <ThemePicker />
      </div>
    </dialog>
  );
}

// The chosen look lives in localStorage (this device only) and in
// data-theme on <html>, which the CSS reads. Automatic is the default
// (decision 4ב), so it is the absence of a saved choice; dark is the absence
// of data-theme. A tiny store lets React read it without a hydration
// mismatch: the server always renders "system".
const THEME_EVENT = "theme-change";

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem("theme");
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

function subscribeTheme(onChange: () => void) {
  window.addEventListener(THEME_EVENT, onChange);
  return () => window.removeEventListener(THEME_EVENT, onChange);
}

function applyTheme(next: Theme) {
  const root = document.documentElement;
  if (next === "dark") delete root.dataset.theme;
  else root.dataset.theme = next;
  try {
    if (next === "system") localStorage.removeItem("theme");
    else localStorage.setItem("theme", next);
  } catch {
    // Private mode: the choice still applies until the page is closed.
  }
  syncThemeColor();
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** Automatic (follows the phone, the default), dark (burgundy) or light. In the sheet and in settings. */
export function ThemePicker({ heading = true }: { heading?: boolean }) {
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "system" as Theme);
  const choose = applyTheme;

  const t = useT();
  const options: { value: Theme; label: string }[] = [
    { value: "system", label: t.theme.system },
    { value: "light", label: t.theme.light },
    { value: "dark", label: t.theme.dark },
  ];
  return (
    <section className="flex flex-col gap-1.5">
      {heading && <h3 className="text-xs font-medium text-muted">{t.settings.look}</h3>}
      <div role="radiogroup" aria-label={t.settings.look} className="grid grid-cols-3 gap-1 rounded-xl bg-surface p-1 shadow-sm">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={theme === o.value}
            onClick={() => choose(o.value)}
            className={`rounded-lg py-2 text-sm ${theme === o.value ? "bg-accent font-medium text-on-accent" : "text-muted"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </section>
  );
}
