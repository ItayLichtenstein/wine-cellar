"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { useLocale, useT } from "@/i18n/provider";
import { safeNextPath } from "@/lib/safe-redirect";
import { NEXT_COOKIE, NONCE_COOKIE, sha256Hex } from "@/lib/google-login";

/** The few parts of Google's script (accounts.google.com/gsi/client) that we use. */
type Gsi = {
  accounts: {
    id: {
      initialize(options: Record<string, unknown>): void;
      renderButton(parent: HTMLElement, options: Record<string, unknown>): void;
    };
  };
};

/**
 * Google's own sign-in button, so Google's screen names our site (see
 * src/lib/google-login.ts). Redirect mode, not a popup: it works the same in
 * an installed home-screen app, where popups do not.
 */
export function GoogleIdentityButton({ clientId }: { clientId: string }) {
  const t = useT();
  const locale = useLocale();
  const box = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const gsi = (window as unknown as { google?: Gsi }).google;
    const parent = box.current;
    if (!loaded || !gsi || !parent) return;
    let cancelled = false;
    (async () => {
      const nonce = crypto.randomUUID();
      const next = safeNextPath(new URLSearchParams(window.location.search).get("next"));
      // SameSite=None: Google posts back from its own site, and Lax cookies would not come along.
      const attrs = `; path=/auth/google; max-age=600; SameSite=None; Secure`;
      document.cookie = `${NONCE_COOKIE}=${nonce}${attrs}`;
      document.cookie = `${NEXT_COOKIE}=${encodeURIComponent(next)}${attrs}`;
      const hashed = await sha256Hex(nonce);
      if (cancelled) return;
      gsi.accounts.id.initialize({
        client_id: clientId,
        ux_mode: "redirect",
        login_uri: `${window.location.origin}/auth/google`,
        nonce: hashed,
      });
      parent.replaceChildren();
      gsi.accounts.id.renderButton(parent, {
        type: "standard",
        theme: "outline",
        size: "large",
        shape: "pill",
        text: "continue_with",
        locale,
        width: Math.min(parent.clientWidth || 320, 400),
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [loaded, clientId, locale]);

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onReady={() => setLoaded(true)} onError={() => setFailed(true)} />
      {/* Google draws its button here; the height is kept so the page does not jump. */}
      <div ref={box} className="flex min-h-11 w-full justify-center" />
      {failed && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {t.login.startFailed}
        </p>
      )}
    </div>
  );
}
