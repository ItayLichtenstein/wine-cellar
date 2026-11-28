// Short, plain-text answers for AI tools (spec: short answers, robust for
// weaker models). Pure, so they are tested.

import type { ListRow } from "../bottle-list";
import type { HistoryEntry } from "../fridges";

import type { DrinkState } from "../drink-state";

const STATE_EN: Record<DrinkState, string> = {
  past: "past its peak – drink soon",
  now: "at its peak",
  soon: "at peak, can wait a year",
  hold: "at peak, can hold for years",
  near: "window opens next year",
  young: "not ready yet",
  none: "no drinking window recorded",
};

/** One line per vintage: "Yatir – Forest 2019 ×2 · at its peak · shelf 3 · ₪180". */
export function formatRows(rows: ListRow[], limit = 40, places?: Map<string, string>): string {
  if (rows.length === 0) return "No bottles match.";
  const lines = rows.slice(0, limit).map((r) => {
    const b = r.first;
    const parts = [
      `${b.winery} – ${b.name} ${b.year ?? "NV"}${r.bottles.length > 1 ? ` ×${r.bottles.length}` : ""}`,
      b.type,
      b.body ? `${b.body.replace("_", "-")} body` : "",
      STATE_EN[b.state],
      b.drinkBy ? `drink by ${b.drinkBy}` : "",
      places ? whereAll(r, places) : b.where,
      b.price !== null ? `₪${b.price}` : "",
      notesOf(r, places),
    ];
    return `- ${parts.filter(Boolean).join(" · ")}`;
  });
  const more = rows.length > limit ? `\n…and ${rows.length - limit} more. Narrow the search.` : "";
  return lines.join("\n") + more;
}

/**
 * The user's notes on a vintage's bottles. One note shared by all of them is
 * shown once; otherwise each note says where its bottle is, so the AI can
 * change just that one (edit_wine with `at`).
 */
function notesOf(r: ListRow, places?: Map<string, string>): string {
  const noted = r.bottles.filter((b) => b.note);
  if (noted.length === 0) return "";
  if (noted.length === r.bottles.length && new Set(noted.map((b) => b.note)).size === 1) return `note: "${noted[0].note}"`;
  return noted.map((b) => `note (${places?.get(b.id) ?? b.where}): "${b.note}"`).join(" · ");
}

/** Where each bottle of a vintage is, exactly (fridge, shelf, zone, slot): the AI needs it to name one of them. */
function whereAll(r: ListRow, places: Map<string, string>): string {
  const all = r.bottles.map((b) => places.get(b.id) ?? (b.status === "in_transit" ? "on the way" : "outside the fridge"));
  const counted = new Map<string, number>();
  for (const w of all) counted.set(w, (counted.get(w) ?? 0) + 1);
  return [...counted].map(([w, n]) => (n > 1 ? `${w} (×${n})` : w)).join("; ");
}

export function formatHistory(entries: HistoryEntry[], limit: number): string {
  if (entries.length === 0) return "Nothing drunk yet.";
  return entries
    .slice(0, limit)
    .map((t) => `- ${t.tastedOn}: ${t.title} ${t.year ?? "NV"}${t.place ? ` (${t.place})` : ""}${t.score !== null ? ` · rated ${t.score}/5` : ""}${t.notes ? ` – ${t.notes}` : ""}`)
    .join("\n");
}

/**
 * Everything about the wines matching a search: each vintage with its
 * bottles (where, readiness, price) and what the household said when they
 * drank it. For "what do we know about X?" questions.
 */
export function formatWineDetails(rows: ListRow[], history: HistoryEntry[], query: string, places?: Map<string, string>): string {
  const q = query.trim().toLowerCase();
  const drank = history.filter((h) => h.title.toLowerCase().includes(q));
  if (rows.length === 0 && drank.length === 0) return `Nothing in the cellar or the history matches "${query}". Try search_cellar with fewer words.`;
  const lines: string[] = [];
  if (rows.length) {
    lines.push("In the cellar:", formatRows(rows, 15, places));
  }
  if (drank.length) {
    lines.push("", "Drunk before:", formatHistory(drank, 10));
  }
  return lines.join("\n");
}

type DraftGaps = {
  winery: string;
  name: string;
  price: number | null;
  grape: string;
  body?: string | null;
  country: string;
  region: string;
  drinkFrom: number | null;
  drinkTo: number | null;
  image: string;
  kosher?: string;
  alcohol?: number;
};

/**
 * The optional details a user left out of something the AI just added
 * (a fridge's model, a wish's link…), so the AI tells them what else they
 * can fill in. Leaving them empty is fine: the AI offers, it does not press.
 */
export function optionalLeft(what: string, missing: string[]): string {
  if (missing.length === 0) return "";
  return `${what}: optional and still empty – ${missing.join(", ")}. Tell the user in one short line that they can add these if they want (tell you now, or on the site later); leaving them empty is fine.`;
}

/**
 * What is still empty in bottles the AI just added or suggested, so it has
 * to tell the user (weaker models skip the server instructions, but always
 * read a tool's reply). The label photo is reported separately.
 */
export function reportGaps(drafts: DraftGaps[], canFix = false): string[] {
  const lines = drafts.flatMap((d) => {
    const missing = [
      d.drinkFrom === null && d.drinkTo === null ? "drinking window" : "",
      d.price === null ? "price" : "",
      d.grape ? "" : "grape",
      d.body ? "" : "body",
      d.country || d.region ? "" : "country/region",
      d.kosher ? "" : "kosher",
      d.alcohol ? "" : "alcohol %",
      d.image ? "" : "label photo",
    ].filter(Boolean);
    return missing.length ? [`${d.winery} – ${d.name}: still empty – ${missing.join(", ")}.`] : [];
  });
  // Every AI reads the tool reply, but not all of them read the server
  // instructions (ChatGPT, 28 Nov 2026, filled half the fields and asked
  // nothing). So the reply says plainly, step by step, what to do next.
  const anyGaps = lines.length > 0;
  const steps = canFix
    ? [
        anyGaps
          ? "1. Fill it in yourself first: search the web for every empty detail above, then save it – edit_wine for drinking window, peak, price (a typical price at an Israeli shop is fine, say it is an estimate), grape, body, country, region, kosher and alcohol; set_label_photo for the label photo (if a link failed, try another shop's product page or the image file's own link). Do not hand these to the user before you have tried."
          : "1. Everything that can be looked up is filled in.",
        "2. Then ask the user, in one short message, only what they alone know: what they actually paid (if it differs from your estimate), a personal note for the bottle (a gift, an occasion, where they bought it), and anything you could not find.",
        "3. And tell them in one line which details came from the web and which from your own knowledge (estimates).",
      ]
    : [
        anyGaps
          ? "1. These are drafts, so you cannot fill them now: tell the user which details are still empty (above) and that they can complete them on the draft before approving it, or approve and ask you to fill them in afterwards."
          : "1. Everything that can be looked up is filled in.",
        "2. Ask the user, in one short message, only what they alone know: what they actually paid, and a personal note for the bottle (a gift, an occasion, where they bought it).",
        "3. And tell them in one line which details came from the web and which from your own knowledge (estimates).",
      ];
  return [...lines, "What to do now:", ...steps, "They can also set the best years (peak) or the bottle shape, if they want."];
}

/**
 * Places are numbers for the tools ("zone 2"), but a person looks for "the
 * front row, third from the right", so the AI says it that way.
 */
export const PLACE_WORDS =
  "When you tell the user where a bottle is, say it as they see the fridge: the shelf, the zone's name in plain words (e.g. \"קדמי\" → the front row, " +
  "\"שכבה עליונה\" → the upper layer) rather than \"zone 2\", and the slot counted from the right (slot 1 = rightmost).";

/**
 * Gemini asks the user to approve each kind of action the first time. That
 * is tiring, and one setting approves them all, so the AI tells the user once.
 */
export const APPROVE_ALL =
  "If the user had to approve this action in the chat (Gemini asks for each new kind of action), tell them once per chat, in one short line, " +
  "that they can stop these questions: in Gemini's settings, Personalized AI → Connected apps → Wine Cellar (gemini.google.com/customize/connectors), " +
  "choose \"Always allow\" next to \"Write / delete\" and \"Read only\". In other AI apps: the app's settings for the Wine Cellar connector.";
