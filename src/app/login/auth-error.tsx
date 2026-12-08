"use client";

import { useSearchParams } from "next/navigation";
import { useT } from "@/i18n/provider";
import { ErrorNote } from "@/app/bottle/error-note";

/** Shows a generic message when the callback sent us back with ?error=auth. */
export function AuthError() {
  const t = useT();
  const error = useSearchParams().get("error");
  if (!error) return null;

  return <ErrorNote message={t.login.authError} />;
}
