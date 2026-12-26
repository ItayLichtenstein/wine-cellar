"use client";

import { useLocale, useT } from "@/i18n/provider";
import { cellarTitle } from "@/lib/cellar-title";
import Link from "@/components/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ErrorNote } from "@/app/bottle/error-note";

const KEY = "invite-token";
const TOKEN = /^[0-9a-f]{64}$/;

type State = "loading" | "no-token" | "signed-out" | "ready" | "has-data" | "joining";

/**
 * The invite token arrives after "#" (/join#<token>): the part after "#" is
 * never sent to the server, so it stays out of server logs. It is kept in
 * sessionStorage (this tab only) so it survives the Google sign-in round
 * trip, and is removed from the address bar right away.
 */
export function JoinInvite() {
  const j = useT().join;
  const [state, setState] = useState<State>("loading");
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [names, setNames] = useState<string[]>([]);
  const locale = useLocale();

  useEffect(() => {
    const fromHash = window.location.hash.slice(1);
    try {
      if (TOKEN.test(fromHash)) sessionStorage.setItem(KEY, fromHash);
    } catch {
      // storage blocked – the token is still usable in this page view
    }
    if (fromHash) history.replaceState(null, "", "/join");
    const token = TOKEN.test(fromHash) ? fromHash : readStored();
    const supabase = createClient();
    supabase.auth.getClaims().then(async ({ data }) => {
      if (!token) return setState("no-token");
      if (!data?.claims?.sub) return setState("signed-out");
      // Names the cellar ("המרתף של X"); null for a used or expired link,
      // which joining then explains.
      const { data: found } = await supabase.rpc("cellar_invite_names", { p_token: token });
      setNames(found ?? []);
      setState("ready");
    });
  }, []);

  async function join(bringData = false) {
    const token = readStored();
    if (!token) return setState("no-token");
    setState("joining");
    setError(null);
    const { error: rpcError } = await createClient().rpc("accept_invite", { p_token: token, p_bring_data: bringData });
    if (!rpcError) {
      forget();
      window.location.assign("/"); // full reload: the whole app now shows the shared cellar
      return;
    }
    setState("ready");
    if (rpcError.code === "P0002") {
      forget();
      setOver(true);
      setError(j.usedUp);
    } else if (rpcError.code === "23505") {
      forget();
      setOver(true);
      setError(j.already);
    } else if (rpcError.hint === "has_data") {
      setState("has-data"); // ask first: the old cellar will be merged and deleted
    } else {
      setError(j.failed);
    }
  }

  const leave = (
    <Link href="/" className="text-sm text-muted underline underline-offset-2">
      {j.notNow}
    </Link>
  );
  const home = (
    <Link href="/" className="rounded-full border border-muted/40 px-5 py-3">
      {j.toMine}
    </Link>
  );

  if (state === "loading") return <p className="text-muted">{j.wait}</p>;
  if (state === "no-token") {
    return (
      <>
        <p className="text-muted">{j.noToken}</p>
        {home}
      </>
    );
  }
  // The link is used up, or they are in already: nothing left to join.
  if (over) {
    return (
      <>
        <ErrorNote message={error} />
        {home}
      </>
    );
  }
  if (state === "signed-out") {
    return (
      <>
        <p className="text-muted">{j.signInFirst}</p>
        <Link href="/login?next=/join" className="rounded-full bg-accent px-5 py-3 font-medium text-on-accent">
          {j.signIn}
        </Link>
      </>
    );
  }
  if (state === "has-data") {
    return (
      <>
        <div className="rounded-xl bg-amber-50 p-4 text-start text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <p className="mb-2 font-semibold">{j.haveBottles}</p>
          <ul className="list-disc space-y-1 ps-5">
            <li>{j.moveBottles}</li>
            <li>{j.moveOutside}</li>
            <li>{j.notMoved}</li>
          </ul>
        </div>
        <button type="button" onClick={() => join(true)} className="rounded-full bg-accent px-5 py-3 font-medium text-on-accent">
          {j.joinWithBottles}
        </button>
        {leave}
      </>
    );
  }

  return (
    <>
      {names.length > 0 && (
        <p>
          <span className="inline-block font-semibold" dir="auto">{cellarTitle(names, null, locale)}</span>{" "}
          <span className="inline-block">{j.invites}</span>
        </p>
      )}
      <p className="text-muted">
        <span className="inline-block">{j.shared[0]}</span>{" "}
        <span className="inline-block">{j.shared[1]}</span>
      </p>
      <button
        type="button"
        onClick={() => join()}
        disabled={state === "joining"}
        className="rounded-full bg-accent px-5 py-3 font-medium text-on-accent disabled:opacity-60"
      >
        {state === "joining" ? j.joining : j.join}
      </button>
      {leave}
      <ErrorNote message={error} />
    </>
  );
}

function readStored(): string | null {
  try {
    const t = sessionStorage.getItem(KEY);
    return t && TOKEN.test(t) ? t : null;
  } catch {
    return null;
  }
}

function forget() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // nothing to forget
  }
}
