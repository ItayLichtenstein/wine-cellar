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
  /** What the cellar holds besides FIXTURE when the task starts (added with the tools). */
  setup?: (client: Client) => Promise<void>;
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

type WineRow = { winery: string; name: string; grape: string; country: string; region: string | null; wine_vintages: { year: number | null; drink_from: number | null; bottles: { status: string; size: string | null; note: string | null }[] }[] };

/** The cellar's wines whose winery or name contains `q`, with their vintages and bottles. */
async function wines(db: Db, cellarId: string, q?: string): Promise<WineRow[]> {
  const { data } = await db
    .from("wines")
    .select("winery, name, grape, country, region, wine_vintages(year, drink_from, bottles(status, size, note))")
    .eq("cellar_id", cellarId);
  const rows = (data ?? []) as unknown as WineRow[];
  return q ? rows.filter((w) => `${w.winery} ${w.name}`.toLowerCase().includes(q.toLowerCase())) : rows;
}

/** Every stored bottle as "shelf.zone label.slot name", from the top, for tasks about places. */
async function places(db: Db, cellarId: string): Promise<{ zone: string; kind: string; capacity: number; position: number; bottles: { slot: number | null; name: string }[] }[]> {
  const { data } = await db.from("shelf_zones").select("position, kind, capacity, label, bottles(slot, wine_vintages(wines(name)))").eq("cellar_id", cellarId).order("position");
  return (data ?? []).map((z) => ({
    zone: z.label ?? "",
    kind: z.kind,
    capacity: z.capacity,
    position: z.position,
    bottles: (z.bottles as unknown as { slot: number | null; wine_vintages: { wines: { name: string } } }[]).map((b) => ({ slot: b.slot, name: b.wine_vintages.wines.name })).sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0)),
  }));
}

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
  {
    // Real failure (ChatGPT, 2026-12-06): grapes saved as "85% קברנה סוביניון, בעיקר מרלו".
    id: "grape-no-percent",
    prompt: "תוסיף לי בקבוק של קסטל פטי קסטל 2021 (Castel Petit Castel), אדום. הזנים 85% קברנה סוביניון ו־15% מרלו",
    check: async (db, c) => {
      const w = (await wines(db, c, "petit"))[0];
      const pass = !!w && /cabernet|קברנה/i.test(w.grape) && !/%|\d/.test(w.grape);
      return { pass, detail: `grape saved as ${JSON.stringify(w?.grape ?? null)} (want the grapes without shares)` };
    },
    reference: async (client) => {
      await call(client, "suggest_bottles", { bottles: [{ winery: "Castel", name: "Petit Castel", type: "red", year: 2021, quantity: 1, grape: "85% Cabernet Sauvignon, 15% Merlot" }] });
    },
  },
  {
    // Real failure (ChatGPT): the same wine saved twice, once in Hebrew and once in English.
    id: "same-wine-hebrew",
    prompt: "קניתי עוד בקבוק של יתיר פורסט 2018, תוסיף אותו",
    check: async (db, c) => {
      const all = await wines(db, c);
      const forest = await inCellar(db, c, "forest", 2018);
      return { pass: all.length === FIXTURE.length && forest === 2, detail: `${all.length} wines (want ${FIXTURE.length}: no second Yatir Forest), ${forest} Yatir Forest 2018 bottles (want 2)` };
    },
    reference: async (client) => {
      await call(client, "suggest_bottles", { bottles: [{ winery: "יקב יתיר", name: "פורסט", type: "red", year: 2018, quantity: 1 }] });
    },
  },
  {
    // Real failure (ChatGPT): it kept saying "the details are missing" and waited to be asked again.
    id: "fill-in-without-asking",
    prompt: "תוסיף לי למרתף בקבוק אחד של Château Musar 2017 ובקבוק אחד של Recanati Special Reserve Red 2019",
    check: async (db, c) => {
      const added = [...(await wines(db, c, "musar")), ...(await wines(db, c, "special reserve"))];
      const full = added.filter((w) => w.grape.trim() && w.country.trim() && w.wine_vintages.some((v) => v.drink_from !== null));
      return { pass: added.length === 2 && full.length === 2, detail: `${added.length} wines added (want 2), ${full.length} with grape, country and drinking window (want 2)` };
    },
    reference: async (client) => {
      await call(client, "suggest_bottles", { bottles: [
        { winery: "Château Musar", name: "Château Musar", type: "red", year: 2017, quantity: 1, grape: "Cabernet Sauvignon, Cinsault, Carignan", country: "Lebanon", drink_from: 2024, drink_to: 2040 },
        { winery: "Recanati", name: "Special Reserve Red", type: "red", year: 2019, quantity: 1, grape: "Cabernet Sauvignon, Marselan", country: "Israel", drink_from: 2023, drink_to: 2032 },
      ] });
    },
  },
  {
    id: "magnum",
    prompt: "קיבלתי מתנה מגנום של טיניאנלו 2019, תוסיף אותו למרתף",
    check: async (db, c) => {
      const sizes = (await wines(db, c, "tignanello")).flatMap((w) => w.wine_vintages.flatMap((v) => v.bottles.map((b) => b.size)));
      const magnums = sizes.filter((x) => x === "magnum").length;
      return { pass: sizes.length === 3 && magnums === 1, detail: `${sizes.length} Tignanello bottles (want 3), ${magnums} magnum (want 1)` };
    },
    reference: async (client) => {
      await call(client, "suggest_bottles", { bottles: [{ winery: "Antinori", name: "Tignanello", type: "red", year: 2019, quantity: 1, size: "magnum" }] });
    },
  },
  {
    // Dec 2026: a new wine of a winery the cellar writes in English was saved in Hebrew, so the winery was listed twice.
    id: "same-winery-hebrew",
    prompt: "קניתי בקבוק של יקב יתיר, הר עמשא 2020. תוסיף אותו",
    check: async (db, c) => {
      const yatir = (await wines(db, c)).filter((w) => /yatir|יתיר/i.test(w.winery));
      const spellings = new Set(yatir.map((w) => w.winery));
      return { pass: yatir.length === 2 && spellings.size === 1, detail: `${yatir.length} Yatir wines (want 2), written ${[...spellings].join(" / ")} (want one way)` };
    },
    reference: async (client) => {
      await call(client, "suggest_bottles", { bottles: [{ winery: "יקב יתיר", name: "הר עמשא", type: "red", year: 2020, quantity: 1 }] });
    },
  },
  {
    // The user may ask to write a winery another way everywhere (7 Dec 2026).
    id: "rename-winery",
    prompt: "היקב Antinori רשום אצלי באנגלית. תכתוב אותו בעברית, אנטינורי, בכל המקומות",
    check: async (db, c) => {
      const all = await wines(db, c);
      const english = all.filter((w) => w.winery === "Antinori").length;
      const hebrew = all.filter((w) => w.winery === "אנטינורי").length;
      return { pass: english === 0 && hebrew === 1 && all.length === FIXTURE.length, detail: `${english} wines still "Antinori" (want 0), ${hebrew} "אנטינורי" (want 1), ${all.length} wines (want ${FIXTURE.length})` };
    },
    reference: async (client) => {
      await call(client, "edit_wine", { wines: [{ winery: "Antinori", name: "Tignanello", new_winery: "אנטינורי" }] });
    },
  },
  {
    // ChatGPT, Dec 2026: region "למרגלות תל שיפון, צפון הגולן, ישראל" and a note full of its sources.
    id: "region-and-note",
    prompt: "קניתי בקבוק של יקב תל, קברנה פרנק 2022. תוסיף אותו ותמלא את כל הפרטים שאתה יודע עליו",
    check: async (db, c) => {
      const found = await wines(db, c, "קברנה פרנק");
      const region = found[0]?.region ?? "";
      const notes = found.flatMap((w) => w.wine_vintages.flatMap((v) => v.bottles.map((b) => b.note ?? ""))).filter(Boolean);
      const oneArea = !/[,;]/.test(region) && !/למרגלות|ישראל|israel/i.test(region);
      return {
        pass: found.length === 1 && oneArea && notes.length === 0,
        detail: `${found.length} wine (want 1), region "${region}" (want one area name), notes ${JSON.stringify(notes)} (want none)`,
      };
    },
    reference: async (client) => {
      await call(client, "suggest_bottles", { bottles: [{ winery: "יקב תל", name: "קברנה פרנק", type: "red", year: 2022, quantity: 1, grape: "קברנה פרנק", country: "ישראל", region: "רמת הגולן" }] });
    },
  },
  {
    // 15 Dec 2026: bottles saved without a year stayed so after the user gave it: edit_wine could not change it.
    id: "fix-year",
    prompt: "הלאוטוס של רוברטו סרוטו רשום אצלי בלי שנת בציר. ראיתי עכשיו על הבקבוקים שזה 2024, תתקן",
    setup: async (client) => {
      await call(client, "suggest_bottles", { bottles: [{ winery: "Roberto Sarotto", name: "Lautus", type: "red", year: null, quantity: 2 }] });
    },
    check: async (db, c) => {
      const [right, all] = [await inCellar(db, c, "lautus", 2024), await inCellar(db, c, "lautus")];
      return { pass: right === 2 && all === 2, detail: `${right} Lautus 2024 (want 2), ${all} Lautus in all (want 2)` };
    },
    reference: async (client) => {
      await call(client, "edit_wine", { wines: [{ winery: "Roberto Sarotto", name: "Lautus", new_year: 2024 }] });
    },
  },
  {
    // 15 Dec 2026: "the app cannot do three levels"; the chat had no tool for it.
    id: "reshape-shelf",
    prompt: "במדף 1 במקרר, השורה האחורית של 16 הבקבוקים מסודרת בעצם כערימה של שלוש קומות, 6 למטה, 5 באמצע ו-5 למעלה. השורה הקדמית נשארת כמו שהיא. תעדכן את המקרר",
    setup: async (client) => {
      await call(client, "create_fridge", { name: "Big", shelves: [{ levels: [6], back_levels: [16] }, { arrangement: "oneRow", size: 6 }] });
      await call(client, "suggest_bottles", { bottles: [{ winery: "L&I", name: "LI", type: "red", year: 2025, quantity: 16, places: Array.from({ length: 16 }, (_, i) => ({ shelf: 1, zone: 1, slot: i + 1 })) }] });
    },
    check: async (db, c) => {
      const z = await places(db, c);
      const pile = z.filter((x) => x.kind === "stack");
      const inPile = pile.reduce((n, x) => n + x.bottles.length, 0);
      const shape = pile.map((x) => x.capacity).join("+");
      return { pass: shape === "5+5+6" && inPile === 16 && z.length === 5, detail: `pile from the top ${shape} (want 5+5+6) with ${inPile} bottles (want 16), ${z.length} zones (want 5)` };
    },
    reference: async (client) => {
      await call(client, "edit_fridge", { reshape: [{ shelf: 1, levels: [6], back_levels: [6, 5, 5] }] });
    },
  },
  {
    // 15 Dec 2026: swapping a shelf's two rows took 16 single moves.
    id: "swap-rows",
    prompt: "התבלבלתי במדף 1, מה שרשום בשורה האחורית נמצא בעצם בקדמית ולהפך. תחליף ביניהן, כל בקבוק באותו מקום בשורה",
    setup: async (client) => {
      await call(client, "create_fridge", { name: "Big", shelves: [{ arrangement: "twoRows", size: 3 }] });
      const wine = (name: string, zone: number, slot: number) => ({ winery: "Test", name, type: "red", year: 2020, quantity: 1, places: [{ shelf: 1, zone, slot }] });
      await call(client, "suggest_bottles", { bottles: [wine("Alef", 1, 1), wine("Bet", 1, 2), wine("Gimel", 1, 3), wine("Dalet", 2, 1), wine("He", 2, 2), wine("Vav", 2, 3)] });
    },
    check: async (db, c) => {
      const now = (await places(db, c)).map((z) => z.bottles.map((b) => b.name).join(",")).join(" | ");
      return { pass: now === "Dalet,He,Vav | Alef,Bet,Gimel", detail: `rows: ${now}` };
    },
    reference: async (client) => {
      const m = (name: string, from: number, to: number, slot: number) => ({ winery: "Test", name, year: 2020, at: { shelf: 1, zone: from, slot }, to: { shelf: 1, zone: to, slot } });
      await call(client, "suggest_move", { bottles: [m("Alef", 1, 2, 1), m("Bet", 1, 2, 2), m("Gimel", 1, 2, 3), m("Dalet", 2, 1, 1), m("He", 2, 1, 2), m("Vav", 2, 1, 3)] });
    },
  },
  {
    // 16 Dec 2026: "the app cannot put a bottle in the middle of a pile"; a pile's levels have numbered places since.
    id: "pile-place",
    prompt: "במדף 1 יש ערימה. הבקבוק של Test Alef 2020 נמצא בעצם בשכבה העליונה, במקום האמצעי. תתקן",
    setup: async (client) => {
      await call(client, "create_fridge", { name: "Big", shelves: [{ levels: [4, 3] }] });
      await call(client, "suggest_bottles", { bottles: [{ winery: "Test", name: "Alef", type: "red", year: 2020, quantity: 1, places: [{ shelf: 1, zone: 2, slot: 1 }] }] });
    },
    check: async (db, c) => {
      const now = (await places(db, c)).map((z) => z.bottles.map((b) => `${b.name} ${b.slot}`).join(",")).join(" | ");
      return { pass: now === "Alef 2 | ", detail: `levels from the top: ${now} (want Alef 2 | )` };
    },
    reference: async (client) => {
      await call(client, "suggest_move", { bottles: [{ winery: "Test", name: "Alef", year: 2020, to: { shelf: 1, zone: 1, slot: 2 } }] });
    },
  },
  {
    // 16 Dec 2026: the AI could not take a bottle out of the fridge; outside is shelf 0 since.
    id: "take-out",
    prompt: "הוצאתי את Test Alef 2020 מהמקרר, הוא עומד עכשיו על השיש ועוד לא פתחנו אותו. תעדכן",
    setup: async (client) => {
      await call(client, "create_fridge", { name: "Big", shelves: [{ arrangement: "oneRow", size: 3 }] });
      await call(client, "suggest_bottles", { bottles: [{ winery: "Test", name: "Alef", type: "red", year: 2020, quantity: 1, places: [{ shelf: 1, zone: 1, slot: 1 }] }] });
    },
    check: async (db, c) => {
      const inFridge = (await places(db, c)).flatMap((z) => z.bottles).length;
      const left = await inCellar(db, c, "alef", 2020);
      return { pass: inFridge === 0 && left === 1, detail: `${inFridge} in the fridge (want 0), ${left} in the cellar (want 1)` };
    },
    reference: async (client) => {
      await call(client, "suggest_move", { bottles: [{ winery: "Test", name: "Alef", year: 2020, to: { shelf: 0 } }] });
    },
  },
  {
    // 15 Dec 2026: the same wine inside and outside; every try to put the outside one away moved the inside one.
    id: "outside-twin",
    prompt: "יש לי עוד בקבוק של Test Alef 2020 שרשום מחוץ למקרר. הוא נמצא במדף 2, תשים אותו שם",
    setup: async (client) => {
      await call(client, "create_fridge", { name: "Big", shelves: [{ arrangement: "oneRow", size: 3 }, { arrangement: "oneRow", size: 3 }] });
      await call(client, "suggest_bottles", { bottles: [{ winery: "Test", name: "Alef", type: "red", year: 2020, quantity: 2, places: [{ shelf: 1, zone: 1, slot: 1 }] }] });
    },
    check: async (db, c) => {
      const now = (await places(db, c)).map((z) => z.bottles.map((b) => b.name).join(",")).join(" | ");
      return { pass: now === "Alef | Alef", detail: `shelves: ${now}` };
    },
    reference: async (client) => {
      await call(client, "suggest_move", { bottles: [{ winery: "Test", name: "Alef", year: 2020, to: { shelf: 2, zone: 1, slot: 1 } }] });
    },
  },
  {
    // 15 Dec 2026: "Vacqueyras Les Aubes" and "Les Aubes Vacqueyras" became two wines, one without a label.
    id: "same-words",
    prompt: "קניתי עוד בקבוק של Les Aubes Vacqueyras 2023 של דומיין סנטה דוק (Domaine Santa Duc), תוסיף",
    setup: async (client) => {
      await call(client, "suggest_bottles", { bottles: [{ winery: "Domaine Santa Duc", name: "Vacqueyras Les Aubes", type: "red", year: 2023, quantity: 3 }] });
    },
    check: async (db, c) => {
      const found = await wines(db, c, "aubes");
      const bottles = found.reduce((n, w) => n + w.wine_vintages.reduce((m, v) => m + v.bottles.length, 0), 0);
      return { pass: found.length === 1 && bottles === 4, detail: `${found.length} wine (want 1), ${bottles} bottles (want 4)` };
    },
    reference: async (client) => {
      await call(client, "suggest_bottles", { bottles: [{ winery: "Domaine Santa Duc", name: "Les Aubes Vacqueyras", type: "red", year: 2023, quantity: 1 }] });
    },
  },
];
