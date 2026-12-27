"use client";

import { useState } from "react";
import { toCsv } from "@/lib/csv";
import { useEnglishSite, useT } from "@/i18n/provider";
import { createClient } from "@/lib/supabase/client";
import { shownScore } from "@/lib/shown-score";

/** Saves the CSV as name-YYYY-MM-DD.csv, built in the browser; nothing is sent anywhere. */
function download(csv: string, name: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}-${new Date().toLocaleDateString("en-CA")}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Downloads the cellar as a CSV file, and on request the drinking history and
 * the Wishlist, each as its own file (built in the browser from the user's
 * own cellar; nothing is sent anywhere).
 */
export function ExportButton({ cellarId }: { cellarId: string }) {
  const t = useT();
  const englishSite = useEnglishSite();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function exportCsv() {
    setBusy(true);
    setFailed(false);
    const { data, error } = await createClient()
      .from("bottles")
      .select(
        "status, added_on, consumed_on, note, link_url, bottle_prices(paid, regular, is_gift), wine_vintages(year, drink_from, drink_to, peak_from, peak_to, alcohol, wines(winery, name, type, grape, country, region, kosher, body, shape))",
      )
      .eq("cellar_id", cellarId)
      .order("added_on");
    setBusy(false);
    if (error) {
      setFailed(true);
      return;
    }

    const rows = data.map((b) => {
      const v = b.wine_vintages;
      const w = v?.wines;
      const p = (Array.isArray(b.bottle_prices) ? b.bottle_prices[0] : b.bottle_prices) as
        | { paid: number | null; regular: number | null; is_gift: boolean }
        | null
        | undefined;
      return [
        w?.winery ?? "", w?.name ?? "", w?.type ?? "", v?.year ?? "NV", t.account.csvStatus[b.status] ?? b.status,
        w?.grape ?? "", w?.country ?? "", w?.region ?? "", v?.alcohol ?? null,
        v?.drink_from ?? null, v?.drink_to ?? null, v?.peak_from ?? null, v?.peak_to ?? null,
        p?.paid ?? null, p?.regular ?? null, p?.is_gift ? t.account.yes : "",
        w?.kosher === "yes" ? t.account.yes : w?.kosher === "no" ? t.account.no : "",
        w?.body ? t.body[w.body] : "",
        // Last, so the columns before it keep their places (older exports still import).
        b.added_on, b.consumed_on ?? "", b.note ?? "", b.link_url ?? "", w?.shape === "burgundy" ? t.account.shapeBurgundy : "",
      ];
    });
    // The English address has no kosher field, so its column comes only when a bottle has the data.
    const kosher = 16;
    const drop = englishSite && rows.every((r) => r[kosher] === "");
    const keep = <T,>(cells: readonly T[]) => (drop ? cells.filter((_, i) => i !== kosher) : [...cells]);
    const csv = toCsv(keep(t.account.csvHeaders), rows.map(keep));

    download(csv, "wine-cellar");
  }

  // The rest of the data, each in its own file: most people want only the
  // cellar, and a table per kind stays readable in Excel.
  async function exportHistory() {
    setBusy(true);
    setFailed(false);
    const supabase = createClient();
    const [tastings, ratings] = await Promise.all([
      supabase
        .from("tastings")
        .select("tasted_on, place, notes, wine_id, vintage_id, bottle_id, wine_vintages(year), wines(winery, name)")
        .eq("cellar_id", cellarId)
        .order("tasted_on"),
      supabase.from("ratings").select("wine_id, vintage_id, score").eq("cellar_id", cellarId),
    ]);
    setBusy(false);
    if (tastings.error || ratings.error) return setFailed(true);
    const scores = ratings.data.map((r) => ({ wineId: r.wine_id, vintageId: r.vintage_id, score: r.score }));
    const rows = tastings.data.map((x) => [
      x.tasted_on,
      x.wines?.winery ?? "",
      x.wines?.name ?? "",
      x.wine_vintages?.year ?? "NV",
      shownScore(scores, x.wine_id, x.vintage_id),
      x.place ?? "",
      x.notes ?? "",
      x.bottle_id ? t.account.yes : t.account.no,
    ]);
    download(toCsv(t.account.historyHeaders, rows), "wine-cellar-history");
  }

  async function exportWishlist() {
    setBusy(true);
    setFailed(false);
    const { data, error } = await createClient()
      .from("wishlist_items")
      .select("year, note, link_url, created_at, wines(winery, name)")
      .eq("cellar_id", cellarId)
      .order("created_at");
    setBusy(false);
    if (error) return setFailed(true);
    const rows = data.map((x) => [x.wines?.winery ?? "", x.wines?.name ?? "", x.year ?? t.account.anyVintage, x.note ?? "", x.link_url ?? "", x.created_at.slice(0, 10)]);
    download(toCsv(t.account.wishlistHeaders, rows), "wine-cellar-wishlist");
  }

  return (
    <div className="flex flex-col gap-1">
      <button type="button" onClick={exportCsv} disabled={busy} className="self-start rounded-full border border-muted/40 px-4 py-2 text-sm disabled:opacity-60">
        {busy ? t.account.preparing : t.account.exportCsv}
      </button>
      {/* One sentence with two links: "You can also export separate files of [history] and [the Wishlist]". */}
      <p className="text-sm text-muted">
        {t.account.exportMore}{" "}
        <button type="button" onClick={exportHistory} disabled={busy} className="text-foreground underline underline-offset-2 disabled:opacity-60">
          {t.account.exportHistory}
        </button>{" "}
        <span className="inline-block">
          {t.account.exportAnd}{" "}
          <button type="button" onClick={exportWishlist} disabled={busy} className="text-foreground underline underline-offset-2 disabled:opacity-60">
            {t.account.exportWishlist}
          </button>
        </span>
      </p>
      {failed && <p role="alert" className="text-sm text-danger">{t.account.exportFailed}</p>}
    </div>
  );
}
