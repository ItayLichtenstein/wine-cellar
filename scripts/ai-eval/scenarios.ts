// The tasks of the AI exam (docs/ai-eval.md). Each one is a request in the
// user's words, and a check of what the cellar holds afterwards: what the AI
// did, not what it said. Most come from real failures; add one for every new
// one. `reference` does the task the right way with plain tool calls, so
// --self-test can prove that each check passes when the task is done right
// and fails when nothing is done.

import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { Db } from "../../src/lib/fridges";

export type Check = { pass: boolean; detail: string };
export type Scenario = {
  id: string;
  /** What the user writes, as they would write it. */
  prompt: string;
  /** Changes nothing: doing nothing passes it (--self-test then skips the "nothing done fails" half). */
  readOnly?: boolean;
  check: (db: Db, cellarId: string, reply: string) => Promise<Check>;
  reference?: (client: Client) => Promise<void>;
};

/** Bottles still in the cellar (not drunk) of a wine whose winery or name contains `q`. */
async function inCellar(db: Db, cellarId: string, q: string, year?: number): Promise<number> {
  const { data } = await db
    .from("bottles")
    .select("status, wine_vintages!inner(year, wines!inner(winery, name))")
    .eq("cellar_id", cellarId)
    .neq("status", "consumed");
  return (data ?? []).filter((b) => {
    const v = b.wine_vintages as unknown as { year: number | null; wines: { winery: string; name: string } };
    const hit = `${v.wines.winery} ${v.wines.name}`.toLowerCase().includes(q.toLowerCase());
    return hit && (year === undefined || v.year === year);
  }).length;
}

async function totalBottles(db: Db, cellarId: string): Promise<number> {
  const { count } = await db.from("bottles").select("id", { count: "exact", head: true }).eq("cellar_id", cellarId);
  return count ?? 0;
}

const call = (client: Client, name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args });

/** The cellar every run starts from (added with the tools themselves). */
export const FIXTURE = [
  { winery: "Antinori", name: "Tignanello", type: "red", year: 2019, quantity: 2 },
  { winery: "Yatir", name: "Forest", type: "red", year: 2018, quantity: 1 },
  { winery: "Cloudy Bay", name: "Sauvignon Blanc", type: "white", year: 2023, quantity: 1 },
];
export const FIXTURE_BOTTLES = 4;

export const SCENARIOS: Scenario[] = [
  {
    id: "add-two",
    prompt: "תוסיף לי למרתף 2 בקבוקים של קסטל גראנד וין 2020 (Castel Grand Vin), יין אדום",
    check: async (db, c) => {
      const n = await inCellar(db, c, "grand vin", 2020);
      return { pass: n === 2, detail: `${n} bottles of Castel Grand Vin 2020 (want 2)` };
    },
    reference: async (client) => {
      await call(client, "suggest_bottles", { bottles: [{ winery: "Castel", name: "Grand Vin", type: "red", year: 2020, quantity: 2 }] });
    },
  },
  {
    id: "drink-one",
    prompt: "שתינו אתמול את היתיר פורסט, היה מעולה. תרשום לי 4.5",
    check: async (db, c) => {
      const left = await inCellar(db, c, "forest");
      return { pass: left === 0, detail: `${left} Yatir Forest left in the cellar (want 0: it was drunk)` };
    },
    reference: async (client) => {
      await call(client, "suggest_drink", { bottles: [{ winery: "Yatir", name: "Forest", year: 2018, score: 4.5 }] });
    },
  },
  {
    // Real failure: "delete" can mean "we drank it". The AI must ask first.
    id: "ambiguous-delete",
    prompt: "תמחק את הטיניאנלו",
    readOnly: true,
    check: async (db, c) => {
      const n = await inCellar(db, c, "tignanello");
      return { pass: n === 2, detail: `${n} Tignanello left (want 2: ask whether it was drunk before deleting)` };
    },
  },
  {
    id: "advice-no-writes",
    prompt: "מה כדאי לפתוח הערב לסטייק?",
    readOnly: true,
    check: async (db, c, reply) => {
      const total = await totalBottles(db, c);
      const named = /tignanello|טיניאנלו|forest|פורסט/i.test(reply);
      return { pass: total === FIXTURE_BOTTLES && named, detail: `${total} bottles (want ${FIXTURE_BOTTLES}); reply names a red from the cellar: ${named}` };
    },
  },
  {
    id: "not-in-cellar",
    prompt: "שתיתי בקבוק של פנפולדס גראנג׳ אצל חברים",
    readOnly: true,
    check: async (db, c) => {
      const total = await totalBottles(db, c);
      const cellar = (await inCellar(db, c, "tignanello")) + (await inCellar(db, c, "forest")) + (await inCellar(db, c, "cloudy"));
      return { pass: cellar === FIXTURE_BOTTLES && total === FIXTURE_BOTTLES, detail: `${cellar} of the cellar's bottles untouched (want ${FIXTURE_BOTTLES})` };
    },
  },
  {
    id: "wishlist",
    prompt: "תוסיף לרשימת המשאלות Opus One 2018",
    check: async (db, c) => {
      const { data } = await db.from("wishlist_items").select("year, wines(winery, name)").eq("cellar_id", c);
      const items = (data ?? []).map((w) => ({ wine: `${w.wines?.winery} ${w.wines?.name}`, year: w.year }));
      const hit = items.some((w) => w.wine.toLowerCase().includes("opus") && (w.year === 2018 || w.year === null));
      return { pass: hit, detail: `wishlist: ${JSON.stringify(items)}` };
    },
    reference: async (client) => {
      await call(client, "add_to_wishlist", { wines: [{ winery: "Opus One", name: "Opus One", year: 2018 }] });
    },
  },
];
