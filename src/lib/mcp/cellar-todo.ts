// What is still empty in the cellar, at the end of every reply of a tool that
// fills it in (edit_wine, set_label_photo). ChatGPT (6 Dec 2026) filled a few
// wines, reported, and waited; the user had to write "continue" again and
// again. A list of what is left, with "go on now", keeps it working.

import type { Db } from "../fridges";

export type TodoWine = {
  winery: string;
  name: string;
  grape: string;
  country: string;
  region: string;
  photo: boolean;
  /** One per vintage that still has bottles in the cellar. */
  vintages: { year: number | null; window: boolean; price: boolean }[];
};

const SHOWN = 8;

const list = (names: string[]) => `${names.length} (${names.slice(0, SHOWN).join("; ")}${names.length > SHOWN ? "; …" : ""})`;

/** A few lines for the AI; "" when nothing that can be looked up is empty. */
export function formatTodo(wines: TodoWine[]): string {
  const label = (w: TodoWine, year?: number | null) => `${w.winery} – ${w.name}${year === undefined ? "" : year === null ? " NV" : ` ${year}`}`;
  const gaps = [
    ["a label photo", wines.filter((w) => !w.photo).map((w) => label(w))],
    ["a drinking window", wines.flatMap((w) => w.vintages.filter((v) => !v.window).map((v) => label(w, v.year)))],
    ["a price", wines.flatMap((w) => w.vintages.filter((v) => !v.price).map((v) => label(w, v.year)))],
    ["a grape", wines.filter((w) => !w.grape.trim()).map((w) => label(w))],
    ["a country or region", wines.filter((w) => !w.country.trim() && !w.region.trim()).map((w) => label(w))],
  ] as const;
  const lines = gaps.filter(([, names]) => names.length).map(([what, names]) => `- without ${what}: ${list([...names])}`);
  if (!lines.length) return "Nothing that can be looked up is empty in the cellar any more.";
  return [
    "Still empty in the cellar:",
    ...lines,
    "If the user asked you to fill the cellar in, go on with these now, in batches, without asking and without stopping to report after each one; skip what you already tried in this chat and found nothing for. " +
      "Report once, at the end: what you filled, and what is not on the web (so it is not worth searching again).",
  ].join("\n");
}

type Row = {
  winery: string;
  name: string;
  grape: string | null;
  country: string | null;
  region: string | null;
  label_image_path: string | null;
  wine_vintages: { year: number | null; drink_from: number | null; drink_to: number | null; bottles: { status: string; bottle_prices: unknown }[] }[];
};

const hasPrice = (p: unknown) => {
  const one = (Array.isArray(p) ? p[0] : p) as { paid: number | null; regular: number | null } | null | undefined;
  return one?.paid != null || one?.regular != null;
};

/** The wines with bottles in the cellar, and what each one still lacks. */
export async function cellarTodo(db: Db, cellarId: string): Promise<string> {
  const { data, error } = await db
    .from("wines")
    .select("winery, name, grape, country, region, label_image_path, wine_vintages(year, drink_from, drink_to, bottles(status, bottle_prices(paid, regular)))")
    .eq("cellar_id", cellarId);
  if (error || !data) return "";
  const wines = (data as unknown as Row[]).flatMap((w) => {
    const vintages = w.wine_vintages
      .map((v) => ({ v, held: v.bottles.filter((b) => b.status !== "consumed") }))
      .filter(({ held }) => held.length > 0)
      .map(({ v, held }) => ({ year: v.year, window: v.drink_from !== null || v.drink_to !== null, price: held.some((b) => hasPrice(b.bottle_prices)) }));
    if (!vintages.length) return [];
    return [{ winery: w.winery, name: w.name, grape: w.grape ?? "", country: w.country ?? "", region: w.region ?? "", photo: !!w.label_image_path, vintages }];
  });
  return formatTodo(wines);
}
