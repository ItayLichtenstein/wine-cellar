"use client";

import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useT } from "@/i18n/provider";
import { LineIcon } from "./line-icon";
import { MORE_GROUPS, MoreSheet } from "./more-sheet";
import { FeedbackSheet } from "./feedback-sheet";
import { RealtimeRefresh } from "./realtime-refresh";

// Line icons (shared with "More"). Emoji were used before, but every emoji
// has a different height, so the labels did not line up.

// Sections of the app (spec: fridge · list · wishlist · stats · more).
// "More" is not a page link: it opens a sheet with everything else.
const ITEMS = [
  { href: "/", label: "fridge", icon: "fridge" },
  { href: "/bottles", label: "list", icon: "list" },
  { href: "/wishlist", label: "wishlist", icon: "wish" },
  { href: "/stats", label: "stats", icon: "stats" },
] as const;

/** Pages reached through "More": while on one, "More" is the active tab. */
const UNDER_MORE = ["/more", "/history", "/ai", "/sharing", "/settings", "/install"];

/**
 * Setting up a fridge, adding bottles and the guide belong to the fridge tab, wherever
 * they were opened from; a wine's page belongs to the list. Same as where
 * each page's back link leads.
 */
const isFridgePage = (pathname: string) => pathname === "/" || pathname.startsWith("/fridges") || pathname.startsWith("/bottles/new") || pathname.startsWith("/bottles/first") || pathname.startsWith("/guide");
const isListPage = (pathname: string) => (pathname.startsWith("/bottles") && !isFridgePage(pathname)) || pathname.startsWith("/wines");

// Pages for signed-out visitors have no navigation.
// A row of the menu: a tab in the bottom bar on a phone, a line in the side menu on a computer.
// The phone's label stops growing at 15px: five of them share one row, also with very large text.
const LINK = "flex flex-col items-center gap-1 py-2 text-[min(0.75rem,15px)] leading-none md:flex-row md:gap-3 md:rounded-xl md:px-3 md:py-2.5 md:text-base";
const ON = "font-semibold text-foreground md:bg-background [&_svg]:text-gold";
const OFF = "text-muted md:hover:bg-background/60 md:hover:text-foreground";
const ON_PHONE_ONLY = "font-semibold text-foreground [&_svg]:text-gold md:font-normal md:text-muted md:[&_svg]:text-current md:hover:bg-background/60";

// Used once and then hardly ever: on a computer they live in Settings, not in
// the side menu (user, 8 Dec). The phone keeps them in "More".
const ONCE_ONLY: string[] = ["/guide", "/install"];

const HIDDEN_ON = ["/login", "/privacy", "/terms", "/auth", "/dev-login", "/join", "/friend-invite", "/shared", "/demo", "/oauth"];

/** Bottom tab bar: within thumb reach on a phone, the usual place in mobile apps. */
export function BottomNav() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const t = useT();
  if (HIDDEN_ON.some((p) => pathname.startsWith(p))) return null;

  const isActive = (href: string) => (href === "/" ? isFridgePage(pathname) : href === "/bottles" ? isListPage(pathname) : pathname.startsWith(href));

  return (
    <>
      {/* Signed-in pages only (same rule as the navigation itself). */}
      <RealtimeRefresh />
      <nav
        aria-label={t.nav.main}
        // From 768px (a computer or a tablet) it is a side menu at the start of
        // the page, right in Hebrew (decision 5ב); body makes room for it (globals.css).
        className="app-nav fixed inset-x-0 bottom-0 z-40 border-t border-muted/20 bg-background pb-[var(--nav-safe)] ps-[env(safe-area-inset-left)] pe-[env(safe-area-inset-right)] md:backdrop-blur md:inset-x-auto md:inset-y-0 md:start-0 md:flex md:w-56 md:flex-col md:gap-6 md:overflow-y-auto md:border-t-0 md:border-e md:bg-surface/60 md:px-3 md:py-8"
      >
        <p className="hidden px-3 text-xl font-bold md:block">{t.titles.app}</p>
        <ul className="mx-auto flex max-w-xl md:mx-0 md:max-w-none md:flex-col md:gap-1">
          {ITEMS.map((item) => {
            const active = isActive(item.href);
            // On a computer "Fridges" has its own row, so the fridge row steps back there.
            const ownRowOnComputer = item.href === "/" && pathname.startsWith("/fridges");
            return (
              <li key={item.href} className="min-w-0 flex-1">
                <Link
                  href={item.href}
                  aria-current={active && !ownRowOnComputer ? "page" : undefined}
                  className={`${LINK} ${active ? (ownRowOnComputer ? `${ON_PHONE_ONLY}` : ON) : OFF}`}
                >
                  {/* Same-size box for every icon, so all labels sit on one line. */}
                  <LineIcon name={item.icon} strokeWidth={active ? 2.2 : 1.7} />
                  {t.nav[item.label]}
                </Link>
              </li>
            );
          })}
          {/* On a phone "More" opens a sheet; on a computer there is room for
              everything, so its rows are in the side menu itself (user, 8 Dec). */}
          <li className="min-w-0 flex-1 md:hidden">
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              className={`${LINK} w-full ${UNDER_MORE.some((p) => pathname.startsWith(p)) ? ON : OFF}`}
            >
              <LineIcon name="more" />
              {t.nav.more}
            </button>
          </li>
        </ul>
        <div className="hidden md:flex md:flex-col md:gap-5">
          {MORE_GROUPS.map((group) => (
            <section key={group.title} className="flex flex-col gap-1">
              <h2 className="px-3 pb-1 text-xs font-medium text-muted/80">{t.more.groups[group.title]}</h2>
              <ul className="flex flex-col gap-1">
                {group.links.filter((link) => !ONCE_ONLY.includes(link.href)).map((link) => {
                  const active = pathname.startsWith(link.href);
                  return (
                    <li key={link.href}>
                      <Link href={link.href} aria-current={active ? "page" : undefined} className={`${LINK} ${active ? ON : OFF}`}>
                        <LineIcon name={link.icon} strokeWidth={active ? 2.2 : 1.7} />
                        {t.more.links[link.text][0]}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </nav>
      <MoreSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        onReport={() => {
          setMoreOpen(false);
          setReportOpen(true);
        }}
      />
      <FeedbackSheet open={reportOpen} onClose={() => setReportOpen(false)} />
    </>
  );
}
