// More MCP tools (ADR 0013): edit a wine's details, the wishlist, a drink
// outside the cellar or a past one, and the fridges (new or changed; never deleted). They change data only for an
// AI the user lets make changes; a label photo too; one that only suggests is told so, and the
// user makes the change on the site. Every change can be undone on /ai.

import { DRINK_WINDOW_SOURCES, IMAGE_LINKS } from "../drink-window-sources";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { BODIES } from "../wine-extra";
import { DRAFT_TYPES } from "../drafts";
import { findBottle, guessYear, pickFridge } from "../draft-places";
import { applyFridgeEdit, buildNewFridge, fridgeJson, placesBefore } from "../fridge-edit";
import { CATALOG } from "../fridge-catalog";
import { CHOOSABLE_PRESETS } from "../fridge-layout";
import {
  getCellarBottles,
  getFridges,
  getHistory,
  getLooseBottles,
  type Db,
} from "../fridges";
import {
  CHECK_SAVED,
  findSmallLabels,
  formatOptions,
  labelOptions,
  PICK_OPTION,
  imageMatchSchema,
  boxFrom,
  matchFrom,
  refusedAsSmall,
  SEARCH_RULES,
  notSavedLine,
  linksToTry,
  whyNone,
  keepGoing,
  MAX_LINKS,
  labelsPage,
  savedNote,
  cropWebLabel,
  loadSuggestions,
  wasRejected,
  stillSmallNote,
  tellUser,
  storedLabelWidth,
  storeLabel,
  bestLink,
  checkedMatch,
  labelYearSchema,
  notFoundNote,
  savedLabels,
  withLabels,
  type ShownLabel,
} from "./label-photos";
import { LABEL_BUCKET } from "../label-image";
import { fetchLabelImage } from "../web-image";
import { wineWords } from "../page-image";
import { APPROVE_ALL, NOTE, NOTE_REMINDER, REGION, optionalLeft, sameWineNote, savedDifferently, sizeInNote } from "./format";
import { cleanGrape } from "@/lib/grape-text";
import { findSameWine } from "@/lib/same-wine";
import { BOTTLE_SIZES } from "@/lib/bottle-size";
import { cellarTodo } from "./cellar-todo";
import { israelToday } from "../ai-apply";

export type ChangeKind =
  | "add_bottles"
  | "drink"
  | "move"
  | "delete"
  | "edit"
  | "wishlist"
  | "taste"
  | "fridge"
  | "label";

type Ctx = {
  db: Db;
  cellarId: string;
  siteUrl: string;
  canEdit: boolean;
  logChange: (
    kind: ChangeKind,
    payload: object,
    undo: Record<string, unknown>,
  ) => Promise<void>;
};

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const write = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
} as const;
const ONE_CALL = "Takes a list: several wines go in one call.";
/** A call stops starting new wines after this long, well before the server's own time limit. */
const TIME_BUDGET_MS = 200_000;
const label = (o: { winery: string; name: string; year?: number | null }) =>
  `${o.winery} – ${o.name}${o.year === undefined ? "" : ` ${o.year ?? "NV"}`}`;

export function registerMoreTools(
  server: McpServer,
  { db, cellarId, siteUrl, canEdit, logChange }: Ctx,
) {
  const suggestOnly = (what: string) =>
    text(
      `Not done: the user set you to suggest only, so you cannot ${what}. Tell them they can do it on the site, or turn on "helps manage the cellar" (in Hebrew: עוזר בניהול המרתף) for you on ${siteUrl}/ai (it applies at once, no need to reconnect) and ask again.`,
    );
  // When every line failed, say so first: "Done at once" above a list of
  // "NOT …" lines made weaker models report a success (local tool test, 30.11).
  // It is also an explicit tool error (isError), which models report
  // honestly far more often than a failure inside a normal reply.
  const done = (lines: string[]) => {
    const failed = lines.length > 0 && lines.every((l) => l.includes("NOT"));
    return { ...doneText(lines), ...(failed ? { isError: true } : {}) };
  };
  const doneText = (lines: string[]) =>
    text(
      [
        lines.length > 0 && lines.every((l) => l.includes("NOT"))
          ? "Nothing was done or saved."
          : `Done at once (the user lets you make changes yourself). They can undo any of these on ${siteUrl}/ai.`,
        ...lines,
        lines.some((l) => l.includes("NOT"))
          ? "Tell the user which ones did not work and why."
          : "",
        APPROVE_ALL,
      ]
        .filter(Boolean)
        .join("\n"),
    );
  // A tool that fills the cellar in ends with what is still empty, so the AI goes on by itself.
  const withTodo = async <R extends { content: { type: "text"; text: string }[] }>(result: R): Promise<R> => {
    const todo = await cellarTodo(db, cellarId);
    return todo ? { ...result, content: [...result.content, { type: "text" as const, text: todo }] } : result;
  };

  const placeSchema = z.object({
    fridge: z
      .string()
      .optional()
      .describe("Fridge name or number from fridge_layout"),
    shelf: z.number().int().min(1),
    zone: z.number().int().min(1).optional(),
    slot: z.number().int().min(1).optional(),
  });

  server.registerTool(
    "edit_wine",
    {
      title: "Fix a wine's details",
      description:
        "Changes details of wines already in the cellar: its winery or name (new_winery, new_name, only when the user asks), its vintage (new_year), drinking window, peak, grape, country, region, type, body, kosher, bottle shape, alcohol, the price paid, the bottle size, the user's note on the bottles, or a link for them (a shop or the winery page, only when the user asks). Window, alcohol and wine details apply to every bottle of that wine and vintage; the price, the size, the note and the link to every bottle of that vintage, or only the one at `at`. Only the fields passed change. Available when the user lets the AI make changes; otherwise the reply says so. " +
        ONE_CALL,
      inputSchema: {
        wines: z
          .array(
            z.object({
              winery: z.string().describe("Exactly as in search_cellar"),
              name: z.string().describe("Exactly as in search_cellar"),
              year: z
                .number()
                .int()
                .nullable()
                .optional()
                .describe(
                  "Vintage; null for NV. Omit it when unsure: if the cellar has this wine in one vintage only, that one is used",
                ),
              at: placeSchema
                .optional()
                .describe(
                  "Only for the price, note or link of one bottle: where it is",
                ),
              outside: z.boolean().optional().describe("The same for the one bottle outside the fridge: true instead of at"),
              new_winery: z
                .string()
                .min(1)
                .max(100)
                .optional()
                .describe(
                  "Only when the user asks: the winery written another way (e.g. וורטמן for Vortman). Changes this wine in every vintage; to change a winery everywhere, send each of its wines (search_cellar lists them)",
                ),
              new_name: z.string().min(1).max(100).optional().describe("Only when the user asks: the wine's name written another way, in every vintage"),
              new_year: z
                .number()
                .int()
                .min(1900)
                .max(2100)
                .nullable()
                .optional()
                .describe(
                  "Corrects the vintage, e.g. a bottle saved without a year whose year the user now gives or shows: `year` is the one saved now, new_year the right one (null = no vintage). Every bottle of that vintage, or only the one at `at`. Save it at once when you learn the year; never only say it in the chat",
                ),
              drink_from: z
                .number()
                .int()
                .nullable()
                .optional()
                .describe(DRINK_WINDOW_SOURCES),
              drink_to: z.number().int().nullable().optional(),
              peak_from: z.number().int().nullable().optional(),
              peak_to: z.number().int().nullable().optional(),
              price: z
                .number()
                .min(0)
                .nullable()
                .optional()
                .describe("Per bottle, in ₪: what the user paid, else the winery's or a shop's price (no need to say which, or to add a note about it)"),
              type: z.enum(DRAFT_TYPES).optional(),
              grape: z.string().max(200).optional(),
              country: z.string().max(100).optional(),
              region: z.string().max(100).optional().describe(REGION),
              body: z
                .enum(BODIES)
                .nullable()
                .optional()
                .describe(
                  "light, medium, medium_full or full; null if not known",
                ),
              kosher: z.enum(["yes", "no", "unknown"]).optional(),
              size: z
                .enum(["", ...BOTTLE_SIZES])
                .optional()
                .describe("A bottle's size, e.g. one magnum among regular bottles: give `at` for that one bottle. Only when the label or the user says so (e.g. a magnum, 1.5 l): half = 375 ml, standard = 750 ml, magnum = 1.5 l, double_magnum = 3 l. Leave out for an ordinary bottle: the app shows a size only once it is set; empty clears it"),
              shape: z
                .enum(["standard", "burgundy"])
                .optional()
                .describe(
                  "burgundy = the wide, sloping bottle (Pinot Noir, Chardonnay); it takes more room",
                ),
              alcohol: z
                .number()
                .min(0)
                .max(25)
                .nullable()
                .optional()
                .describe("% ABV, as on the label"),
              note: z
                .string()
                .max(1000)
                .optional()
                .describe(`${NOTE}. Replaces the note there; empty to clear`),
              link_url: z
                .string()
                .max(2048)
                .regex(/^(https?:\/\/\S+)?$/, "an http(s) address")
                .optional()
                .describe(
                  "Only when the user asks for it: a page for these bottles (a shop or the winery), the one they gave or asked you to find; never add one on your own. Replaces the link there; empty to clear",
                ),
            }),
          )
          .min(1)
          .max(30),
      },
      annotations: write,
    },
    async ({ wines }) => {
      if (!canEdit) return suggestOnly("change wine details");
      const lines: string[] = [];
      for (const sent of wines) {
        const cellar = await getCellarBottles(cellarId, db);
        // The wine as it is written in the cellar, also when the AI wrote it in another language.
        const same = findSameWine(cellar, sent.winery, sent.name);
        const w = same ? { ...sent, winery: same.winery, name: same.name } : sent;
        if (same) lines.push(sameWineNote(sent, same));
        const year = guessYear(cellar, w);
        const name = label({ ...w, year });
        const all = cellar.filter(
          (b) =>
            b.winery.toLowerCase() === w.winery.toLowerCase() &&
            b.name.toLowerCase() === w.name.toLowerCase() &&
            (b.year ?? null) === year,
        );
        // A rename is of the wine, so any of its vintages will do.
        const renameOnly = (w.new_winery || w.new_name) && Object.keys(w).every((k) => ["winery", "name", "year", "new_winery", "new_name"].includes(k));
        if (all.length === 0 && renameOnly) {
          all.push(...cellar.filter((b) => b.winery.toLowerCase() === w.winery.toLowerCase() && b.name.toLowerCase() === w.name.toLowerCase()).slice(0, 1));
        }
        if (all.length === 0) {
          lines.push(
            `${name}: NOT changed – not in the cellar (check the exact winery, name and vintage with search_cellar).`,
          );
          continue;
        }
        let bottleIds = all.map((b) => b.id);
        if (w.at || w.outside) {
          const [fridges, loose] = await Promise.all([
            getFridges(cellarId, db, { thumbs: false }),
            getLooseBottles(cellarId, db),
          ]);
          const one = findBottle(fridges, loose, {
            winery: w.winery,
            name: w.name,
            year,
            at: w.at
              ? { fridge: w.at.fridge ?? "", shelf: w.at.shelf, zone: w.at.zone ?? 1, slot: w.at.slot ?? null }
              : null,
            outside: w.outside,
          });
          if (!one) {
            lines.push(`${name}: NOT changed – no bottle of it at that place.`);
            continue;
          }
          bottleIds = [one.id];
        }
        const changes = Object.fromEntries(
          (
            [
              "drink_from",
              "drink_to",
              "peak_from",
              "peak_to",
              "price",
              "type",
              "grape",
              "country",
              "region",
              "body",
              "kosher",
              "shape",
              "size",
              "alcohol",
              "note",
              "link_url",
            ] as const
          )
            .filter((k) => w[k] !== undefined)
            .map((k) => [k, k === "grape" && w.grape !== undefined ? cleanGrape(w.grape) : w[k]]),
        );
        if (w.new_winery?.trim()) changes.winery = w.new_winery.trim();
        if (w.new_name?.trim()) changes.name = w.new_name.trim();
        if (w.new_year !== undefined && w.new_year !== year) changes.year = w.new_year;
        if (Object.keys(changes).length === 0) {
          lines.push(w.new_year !== undefined ? `${name}: already saved with this vintage; nothing to change.` : `${name}: NOT changed – nothing to change was given.`);
          continue;
        }
        const { data: undo, error } = await db.rpc("ai_edit_wine", {
          p_vintage_id: all[0].vintageId,
          p_bottle_ids: bottleIds,
          p_changes: changes,
        });
        if (error || !undo) {
          lines.push(
            error?.code === "23505"
              ? `${name}: NOT changed – the cellar already has a wine called "${changes.winery ?? w.winery} – ${changes.name ?? w.name}"; two wines cannot be joined into one.`
              : `${name}: NOT changed – the database refused it (check the values).`,
          );
          continue;
        }
        // A database without migration 72 ignores the year: never report it as saved.
        if ("year" in changes && !(undo as Record<string, unknown>).year) {
          delete changes.year;
          lines.push(`${name}: the vintage was NOT changed – the app cannot do it yet; the user can change it on the bottle's card on the site.`);
          if (Object.keys(changes).length === 0) continue;
        }
        await logChange(
          "edit",
          { winery: w.winery, name: w.name, year },
          undo as Record<string, unknown>,
        );
        lines.push(
          `${name}: updated ${Object.keys(changes).map((k) => (k === "year" ? `the vintage to ${changes.year ?? "NV"}` : k)).join(", ")}${"price" in changes || "size" in changes || "note" in changes || "link_url" in changes ? ` (${bottleIds.length} bottle(s))` : ""}.`,
          typeof changes.grape === "string" ? savedDifferently(name, "grape", w.grape, changes.grape) : "",
          sizeInNote(name, w.note, w.size),
        );
      }
      // Said once, after the wines, when any note was sent.
      if (wines.some((w) => w.note?.trim())) lines.push(NOTE_REMINDER);
      return withTodo(done(lines.filter(Boolean)));
    },
  );

  server.registerTool(
    "wishlist",
    {
      title: "The wishlist",
      description:
        "The wines the household wants to buy, with notes and where they saw them.",
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      const { data } = await db
        .from("wishlist_items")
        .select("year, note, source_note, link_url, wines(winery, name, type)")
        .eq("cellar_id", cellarId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (!data?.length) return text("The wishlist is empty.");
      return text(
        data
          .map((i) => {
            const w = i.wines as {
              winery: string;
              name: string;
              type: string;
            } | null;
            return `- ${w ? `${w.winery} – ${w.name}` : "?"} ${i.year ?? "(any vintage)"}${i.note ? ` · ${i.note}` : ""}${i.source_note ? ` · ${i.source_note}` : ""}${i.link_url ? ` · ${i.link_url}` : ""}`;
          })
          .join("\n"),
      );
    },
  );

  server.registerTool(
    "add_to_wishlist",
    {
      title: "Add to the wishlist",
      description: `Adds wines the user wants to buy (bottles they already have go through suggest_bottles). Available when the user lets the AI make changes; otherwise the reply says so. ${ONE_CALL}`,
      inputSchema: {
        wines: z
          .array(
            z.object({
              winery: z.string().min(1).max(100),
              name: z.string().min(1).max(100),
              type: z.enum(DRAFT_TYPES).optional(),
              year: z
                .number()
                .int()
                .nullable()
                .optional()
                .describe("A specific vintage; omit for any vintage"),
              note: z.string().max(500).optional(),
              link: z
                .string()
                .url()
                .regex(/^https?:\/\//, "an http(s) address")
                .max(500)
                .optional()
                .describe("A shop or winery page"),
            }),
          )
          .min(1)
          .max(30),
      },
      annotations: write,
    },
    async ({ wines }) => {
      if (!canEdit) return suggestOnly("add to the wishlist");
      const lines: string[] = [];
      for (const w of wines) {
        const { data: item, error } = await db.rpc("add_to_wishlist", {
          p_winery: w.winery,
          p_name: w.name,
          p_type: w.type ?? "red",
          p_year: w.year ?? undefined,
          p_note: w.note,
          p_link: w.link,
        });
        if (error || !item) {
          lines.push(
            `${label(w)}: NOT added – ${error?.hint === "cellar_full" ? "the wishlist is full" : "the database refused it"}.`,
          );
          continue;
        }
        await logChange(
          "wishlist",
          { winery: w.winery, name: w.name, year: w.year ?? null },
          { item },
        );
        lines.push(`${label(w)}: added to the wishlist.`);
        lines.push(
          optionalLeft(
            label(w),
            [
              w.year == null ? "a specific vintage" : "",
              w.link ? "" : "a link to a shop or the winery",
              w.note ? "" : "a note (e.g. who recommended it)",
            ].filter(Boolean),
          ),
        );
      }
      return done(lines);
    },
  );

  server.registerTool(
    "remove_from_wishlist",
    {
      title: "Remove from the wishlist",
      description:
        "Takes wines off the wishlist, when the user bought them or no longer wants them. Bought ones can then be added as bottles with suggest_bottles. " +
        `Available when the user lets the AI make changes; otherwise the reply says so. ${ONE_CALL}`,
      inputSchema: {
        wines: z
          .array(
            z.object({
              winery: z.string().describe("Exactly as in wishlist"),
              name: z.string().describe("Exactly as in wishlist"),
              year: z
                .number()
                .int()
                .nullable()
                .optional()
                .describe(
                  "The vintage as in wishlist; omit if it says any vintage",
                ),
            }),
          )
          .min(1)
          .max(30),
      },
      annotations: write,
    },
    async ({ wines }) => {
      if (!canEdit) return suggestOnly("change the wishlist");
      const { data: items } = await db
        .from("wishlist_items")
        .select("id, year, wines(winery, name)")
        .eq("cellar_id", cellarId);
      const lines: string[] = [];
      for (const w of wines) {
        const year = w.year ?? null;
        const same = (items ?? []).filter((i) => {
          const x = i.wines as { winery: string; name: string } | null;
          return (
            x &&
            x.winery.toLowerCase() === w.winery.toLowerCase() &&
            x.name.toLowerCase() === w.name.toLowerCase()
          );
        });
        const item =
          same.find((i) => i.year === year) ??
          (w.year === undefined && same.length === 1 ? same[0] : undefined);
        if (!item) {
          lines.push(
            `${label({ ...w, year })}: NOT removed – not on the wishlist (check the exact names and vintage with wishlist).`,
          );
          continue;
        }
        const { data: removed, error } = await db.rpc(
          "ai_remove_wishlist_item",
          { p_item: item.id },
        );
        if (error || !removed) {
          lines.push(
            `${label({ ...w, year })}: NOT removed – the database refused it.`,
          );
          continue;
        }
        await logChange(
          "wishlist",
          { winery: w.winery, name: w.name, year: item.year, removed: true },
          { removed },
        );
        lines.push(
          `${label({ ...w, year: item.year })}: removed from the wishlist.`,
        );
      }
      return done(lines);
    },
  );

  server.registerTool(
    "log_tasting",
    {
      title: "A wine drunk outside the cellar",
      description: `Records a wine the user drank that was not from their cellar (a restaurant, at friends), with date, place, notes and score. Bottles from the cellar go through suggest_drink. Available when the user lets the AI make changes; otherwise the reply says so. ${ONE_CALL}`,
      inputSchema: {
        wines: z
          .array(
            z.object({
              winery: z.string().min(1).max(100),
              name: z.string().min(1).max(100),
              type: z.enum(DRAFT_TYPES).optional(),
              year: z.number().int().nullable().optional(),
              date: z
                .string()
                .regex(/^\d{4}-\d{2}-\d{2}$/)
                .optional()
                .describe("YYYY-MM-DD, default today"),
              place: z
                .string()
                .max(200)
                .optional()
                .describe("e.g. the restaurant"),
              notes: z
                .string()
                .max(1000)
                .optional()
                .describe("Tasting notes in the user's words"),
              score: z
                .number()
                .min(1)
                .max(5)
                .optional()
                .describe("The user's score, 1.0-5.0"),
            }),
          )
          .min(1)
          .max(30),
      },
      annotations: write,
    },
    async ({ wines }) => {
      if (!canEdit) return suggestOnly("record tastings");
      const lines: string[] = [];
      for (const w of wines) {
        const { data: tasting, error } = await db.rpc("log_tasting", {
          p_winery: w.winery,
          p_name: w.name,
          p_type: w.type ?? "red",
          p_year: w.year ?? undefined,
          p_tasted_on: w.date ?? israelToday(),
          p_place: w.place,
          p_notes: w.notes,
          p_score:
            w.score === undefined ? undefined : Math.round(w.score * 10) / 10,
        });
        if (error || !tasting) {
          lines.push(`${label(w)}: NOT recorded – the database refused it${w.date ? " (a date cannot be in the future)" : ""}.`);
          continue;
        }
        await logChange(
          "taste",
          { winery: w.winery, name: w.name, year: w.year ?? null },
          { tasting },
        );
        lines.push(
          `${label(w)}: recorded in the history${w.place ? ` (${w.place})` : ""}.`,
        );
        lines.push(
          optionalLeft(
            label(w),
            [
              w.score === undefined ? "a score (1-5)" : "",
              w.place ? "" : "where they drank it",
              w.notes ? "" : "tasting notes",
            ].filter(Boolean),
          ),
        );
      }
      return done(lines);
    },
  );

  server.registerTool(
    "edit_tasting",
    {
      title: "Correct a past tasting",
      description:
        "Changes a wine the household already drank, as history lists it: its score (1.0-5.0, the household's score for that wine and vintage), tasting notes, place or date. " +
        "Only the fields passed change; notes replace the old ones (to add to them, pass the old notes with the addition). " +
        `Available when the user lets the AI make changes; otherwise the reply says so. ${ONE_CALL}`,
      inputSchema: {
        tastings: z
          .array(
            z.object({
              winery: z.string().describe("Exactly as in history"),
              name: z.string().describe("Exactly as in history"),
              year: z
                .number()
                .int()
                .nullable()
                .optional()
                .describe("Vintage as in history; null for NV"),
              date: z
                .string()
                .optional()
                .describe(
                  "YYYY-MM-DD as in history; needed when it was drunk more than once",
                ),
              score: z.number().min(1).max(5).optional(),
              notes: z.string().max(1000).optional(),
              place: z.string().max(120).optional(),
              new_date: z
                .string()
                .optional()
                .describe("YYYY-MM-DD, only to correct the date"),
            }),
          )
          .min(1)
          .max(30),
      },
      annotations: write,
    },
    async ({ tastings }) => {
      if (!canEdit) return suggestOnly("change the history");
      const history = await getHistory(cellarId, db);
      const lines: string[] = [];
      for (const t of tastings) {
        const name = label(t);
        const title = `${t.winery} – ${t.name}`.toLowerCase();
        const same = history.filter(
          (h) =>
            h.title.toLowerCase() === title &&
            (t.year === undefined || h.year === (t.year ?? null)) &&
            (!t.date || h.tastedOn === t.date),
        );
        if (same.length !== 1) {
          lines.push(
            `${name}: NOT changed – ${same.length ? `drunk ${same.length} times: pass the date (${same.map((h) => h.tastedOn).join(", ")})` : "not in the history (check with history)"}.`,
          );
          continue;
        }
        const changes = Object.fromEntries(
          (
            [
              ["score", t.score],
              ["notes", t.notes],
              ["place", t.place],
              ["tasted_on", t.new_date],
            ] as const
          ).filter(([, v]) => v !== undefined),
        );
        if (Object.keys(changes).length === 0) {
          lines.push(`${name}: NOT changed – nothing to change was given.`);
          continue;
        }
        const { data: edited, error } = await db.rpc("ai_edit_tasting", {
          p_tasting: same[0].id,
          p_changes: changes,
        });
        if (error || !edited) {
          lines.push(
            `${name}: NOT changed – the database refused it (a date cannot be in the future).`,
          );
          continue;
        }
        await logChange(
          "taste",
          { winery: t.winery, name: t.name, year: same[0].year, edited: true },
          { edited },
        );
        lines.push(
          `${name} (${same[0].tastedOn}): updated ${Object.keys(changes).join(", ")}.`,
        );
      }
      return done(lines);
    },
  );

  const levelsSchema = z.array(z.number().int().min(1).max(50)).min(1).max(3);
  const LEVELS =
    "How many bottles lie on each level, the bottom level first: [6] is a plain row of 6, [6,5] a pile of two levels, [6,6,5] a pile of three. Any numbers, an upper level may even hold more";
  const BACK_LEVELS = "The same for the bottles behind them, when the shelf is two rows deep; leave out when it is one row deep";
  const shelfSchema = z.object({
    levels: levelsSchema.optional().describe(`${LEVELS}. On a shelf two rows deep: the front ones. Instead of arrangement and size`),
    back_levels: levelsSchema.optional().describe(BACK_LEVELS),
    arrangement: z
      .enum(CHOOSABLE_PRESETS as [string, ...string[]])
      .optional()
      .describe(
        "twoRows (back and front row), oneRow, doubleStack (a pile, two layers) or twoStacks (two piles, back and front)",
      ),
    size: z
      .number()
      .int()
      .min(1)
      .max(50)
      .optional()
      .describe("Bottles in the back row / the bottom layer"),
    front: z
      .number()
      .int()
      .min(0)
      .max(50)
      .optional()
      .describe(
        "Bottles lying across the front of the shelf, in front of the rows or pile (e.g. 2 in front of a pile); leave out if none",
      ),
  });
  server.registerTool(
    "edit_fridge",
    {
      title: "Change the fridge's layout",
      description:
        "Changes a fridge's shelves as the site's fridge settings do: the number of bottles a zone holds (e.g. one more slot on shelf 5), bottles lying across the front of a shelf, another arrangement for a shelf (reshape: one or two rows deep, piles of up to three levels, how many bottles on each; its bottles stay on it), new shelves at the bottom, removing an empty shelf, its name, brand or model. The numbers are the ones fridge_layout shows. A change that would take bottles out of the fridge is refused. Available when the user lets the AI make changes; otherwise the reply says so.",
      inputSchema: {
        fridge: z
          .string()
          .optional()
          .describe(
            "Fridge name or number from fridge_layout; needed when there are several",
          ),
        reshape: z
          .array(
            z.object({
              shelf: z.number().int().min(1).describe("Shelf number from the top"),
              levels: levelsSchema.describe(`${LEVELS}. On a shelf two rows deep: the front ones`),
              back_levels: levelsSchema.optional().describe(BACK_LEVELS),
            }),
          )
          .min(1)
          .max(30)
          .optional()
          .describe(
            "Arranges shelves another way: give the whole shelf as it should be (bottles lying across the very front are kept, see front). The bottles on it stay on it, in the closest free place; afterwards fix single ones with suggest_move",
          ),
        resize: z
          .array(
            z.object({
              shelf: z.number().int().min(1),
              zone: z.number().int().min(1).optional().describe("Default 1"),
              capacity: z
                .number()
                .int()
                .min(1)
                .max(50)
                .describe("The new number of bottles"),
            }),
          )
          .max(60)
          .optional(),
        add_shelves: z.array(shelfSchema).max(10).optional(),
        front: z
          .array(
            z.object({
              shelf: z.number().int().min(1),
              bottles: z
                .number()
                .int()
                .min(0)
                .max(50)
                .describe(
                  "How many lie across the front; 0 removes the front row",
                ),
            }),
          )
          .max(30)
          .optional()
          .describe(
            "Bottles lying across the front of a shelf, in front of its rows or pile (adds, resizes or removes that row)",
          ),
        remove_shelves: z
          .array(z.number().int().min(1))
          .max(10)
          .optional()
          .describe("Empty shelves to remove, by number"),
        name: z
          .string()
          .min(1)
          .max(60)
          .optional()
          .describe("A new name for the fridge"),
        brand: z
          .string()
          .max(60)
          .optional()
          .describe('Fill in or correct the brand ("" clears it)'),
        model: z
          .string()
          .max(60)
          .optional()
          .describe(
            'Fill in or correct the model, as on its label ("" clears it)',
          ),
      },
      annotations: write,
    },
    async ({
      fridge,
      reshape,
      resize,
      add_shelves,
      front,
      remove_shelves,
      name,
      brand,
      model,
    }) => {
      if (!canEdit) return suggestOnly("change the fridge");
      const fridges = await getFridges(cellarId, db, { thumbs: false });
      const f = pickFridge(fridges, fridge);
      if (!f)
        return text(
          fridges.length
            ? `NOT changed – there is no fridge "${fridge}" (see fridge_layout).`
            : "NOT changed – there is no fridge yet: set one up with create_fridge.",
        );
      const r = applyFridgeEdit(f, {
        reshape,
        resize,
        add_shelves: add_shelves as never,
        front,
        remove_shelves,
        name,
        brand,
        model,
      });
      if (!r.ok) return text(`NOT changed – ${r.error}.`);
      const { error } = await db.rpc("update_fridge", {
        p_fridge_id: f.id,
        p_name: r.name,
        p_shelves: r.shelves,
        p_brand: r.brand ?? undefined,
        p_model: r.model ?? undefined,
        ...(r.places.length && { p_places: r.places }),
      });
      if (error)
        return text(
          "NOT changed – the database refused it (check the numbers with fridge_layout).",
        );
      // The shelves as they are after it: an undo is refused once they were changed again.
      const { data: after } = await db.rpc("fridge_shape", { p_fridge_id: f.id });
      await logChange(
        "fridge",
        { fridge: r.name },
        {
          fridge: f.id,
          name: f.name,
          brand: f.brand,
          model: f.model,
          shelves: fridgeJson(f),
          // Bottles that changed place: an undo puts their whole shelves back as they were.
          ...(r.places.length && { places: placesBefore(f, r.places) }),
          ...(after && { after }),
        },
      );
      return done([
        `"${f.name}": ${r.summary.join("; ")}.${reshape?.length ? " Every bottle stayed on its shelf." : ""}`,
        reshape?.length ? "Call fridge_layout for the new zone numbers before you place or move bottles there." : "",
      ].filter(Boolean));
    },
  );
  server.registerTool(
    "create_fridge",
    {
      title: "Set up a new fridge or cabinet",
      description:
        "Adds a new wine fridge, or a cabinet / rack (kind), as the site's \"new fridge\" page does, e.g. from a photo of it or the user's words. " +
        "Shelves are passed from the top (in a photo: every shelf, how the bottles lie, how many in the back row, and bottles lying across the front). " +
        "Brand and model are optional (on a sticker inside, often on the side wall); a model in the app's list gets its usual layout when no shelves are passed. " +
        "The shelves can be changed later with edit_fridge, and the new fridge filled shelf by shelf (the fill_fridge prompt). " +
        "Available when the user lets the AI make changes; otherwise the reply says so.",
      inputSchema: {
        name: z
          .string()
          .min(1)
          .max(60)
          .describe('What the user calls it, e.g. "Kitchen" or "מקרר סלון"'),
        kind: z
          .enum(["fridge", "cabinet"])
          .optional()
          .describe(
            "fridge (default), or cabinet for a cupboard, rack or shelf unit",
          ),
        brand: z
          .string()
          .max(60)
          .optional()
          .describe("Fridges only, e.g. Landers, Vinopo"),
        model: z
          .string()
          .max(60)
          .optional()
          .describe("Fridges only, as on its label or the maker's site"),
        shelves: z
          .array(shelfSchema)
          .min(1)
          .max(30)
          .optional()
          .describe("From the top shelf down"),
      },
      annotations: write,
    },
    async ({ name, kind, brand, model, shelves }) => {
      if (!canEdit) return suggestOnly("set up a fridge");
      const fridges = await getFridges(cellarId, db, { thumbs: false });
      const r = buildNewFridge(
        { name, kind, brand, model, shelves: shelves as never },
        CATALOG,
        fridges.map((f) => f.name),
      );
      if (!r.ok) return text(`NOT created – ${r.error}.`);
      const { data: id, error } = await db.rpc("ai_create_fridge", {
        p_name: r.name,
        p_shelves: r.shelves,
        p_kind: r.kind,
        p_brand: r.brand ?? undefined,
        p_model: r.model ?? undefined,
      });
      if (error || !id)
        return text(
          "NOT created – the database refused it (at most 20 fridges, 30 shelves and 6 zones a shelf).",
        );
      await logChange(
        "fridge",
        { fridge: r.name, created: true },
        { created: id },
      );
      const what = r.kind === "cabinet" ? "Cabinet" : "Fridge";
      return done([
        `${what} "${r.name}" set up: ${r.summary}.${r.fromCatalog ? " This is the app's estimate for the model: ask the user whether the shelves match." : ""}`,
        optionalLeft(
          `"${r.name}"`,
          r.kind === "fridge"
            ? [
                r.brand ? "" : "brand",
                r.model
                  ? ""
                  : "model (on a sticker inside the fridge; add it with edit_fridge)",
              ].filter(Boolean)
            : [],
        ),
        "Show the user what you set up, then offer to fill it shelf by shelf (fridge_layout shows it).",
      ]);
    },
  );
  server.registerTool(
    "small_label_photos",
    {
      title: "Find blurry label photos",
      description:
        "Lists the wines whose label photo is too small to look sharp on the bottle card (photos imported from the user's old app are tiny). Use it when the user asks which photos are blurry or low quality, or wants better ones.",
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      const { data } = await db
        .from("wines")
        .select("winery, name, label_image_path")
        .eq("cellar_id", cellarId)
        .not("label_image_path", "is", null)
        .order("winery");
      const small = await findSmallLabels(db, data ?? []);
      if (!small.length) return text("Every label photo in the cellar is sharp enough. Nothing to replace.");
      return text(
        [
          `${small.length} label photos are too small to look sharp (width in pixels):`,
          ...small.map((w) => `- ${w.winery} – ${w.name} (${w.width}px)`),
          `Offer the user two ways, and let them choose: you find a larger photo of each on the web (compare_label_photos with a few links per wine, then set_label_photo with the one you picked) (only a photo of this very wine; leave a wine as it is if you are not sure), or they take a new photo of the bottle at ${labelsPage(siteUrl)}.`,
          "If they want the web photos: a photo only has to be clearly sharper than the current one (about 25% wider), not perfect, so a shop's normal product photo is usually enough. " +
            "Shop thumbnails are fine to send: the server tries the full-size version of the same photo first. " +
            "If the user allowed another vintage, use it (image_match: other_vintage) rather than skipping the wine. " +
            SEARCH_RULES + " " +
            "Work through the whole list in batches of about 6 wines (one compare_label_photos call, then one set_label_photo call), and keep going batch after batch without asking, until every wine is done or you truly found nothing for it. " +
            "If you must stop (a limit on your side), say how many are left and that the user can just write \"continue\"; this tool lists only the ones still small.",
        ].join("\n"),
      );
    },
  );
  server.registerTool(
    "compare_label_photos",
    {
      title: "Compare label photo options",
      description:
        "Always look before you save a label photo: give up to 8 links per wine (the photo's own link, or its page at a shop or the winery). " + IMAGE_LINKS + " The server prepares each one exactly as set_label_photo would save it (a bottle lying on its side is stood up, the label is cut out of a whole-bottle photo) and shows you every one that works, beside how it looks in the fridge, and why the others do not. " +
        "Then really look at every image in the reply, one by one: read the winery and the wine's name on each label, and save with set_label_photo only an option where you read both and they are this wine's. Nothing is saved here, so it works in every mode. Several wines in ONE call. " + SEARCH_RULES,
      inputSchema: {
        wines: z
          .array(
            z.object({
              winery: z.string().describe("Exactly as in search_cellar"),
              name: z.string().describe("Exactly as in search_cellar"),
              links: z.array(z.string()).describe(`Up to ${MAX_LINKS} links to photos of this wine (image files) or its pages, each from a different site: many sites block downloads, so send many and one will work`),
            }),
          )
          .min(1)
          .describe("Up to 8 wines"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ wines }) => {
      const { data: all } = await db.from("wines").select("winery, name, label_image_path, wine_vintages(year)").eq("cellar_id", cellarId);
      // One wine at a time (its links together): at most 4 downloads at once, so a call stays within the function's memory.
      const compared = [];
      const later: string[] = [];
      const started = Date.now();
      // A long list or a wine without links never fails the whole call: the rest are told apart.
      for (const [i, w] of wines.entries()) {
        if (i >= 8 || Date.now() - started > TIME_BUDGET_MS) {
          later.push(label(w));
          continue;
        }
        w.links = linksToTry(undefined, w.links);
        if (!w.links.length) {
          later.push(label(w));
          continue;
        }
        const wine = (all ?? []).find((x) => x.winery.toLowerCase() === w.winery.toLowerCase() && x.name.toLowerCase() === w.name.toLowerCase());
        // A replacement must be sharper than the photo the wine has now, as set_label_photo checks.
        const current = await storedLabelWidth(db, wine?.label_image_path ?? null);
        const options = await labelOptions(w, w.links, current, wine?.wine_vintages.map((v) => v.year) ?? []);
        compared.push({ who: label(w), options });
      }
      const { lines, shown } = formatOptions(compared);
      if (later.length) lines.push(`Not looked at in this call (send them in the next one, with up to ${MAX_LINKS} links each): ${later.join("; ")}.`);
      return withLabels(text([...lines, tellUser(siteUrl)].join("\n")), shown, PICK_OPTION);
    },
  );
  server.registerTool(
    "set_label_photo",
    {
      title: "Add or replace label photos",
      description:
        "Gives wines already in the cellar a label photo, or replaces the one they have. It shows at once, and the user can undo it on the site. " +
        "Send up to 8 links per wine (image_url and more_links), each from a different site: the server tries them in order and saves the first where it finds the label on the bottle, so put the link you trust most first (after compare_label_photos, send only the link you picked). " +
        "Look at the photos before you save: compare_label_photos first is the best way, and there read the winery and the wine's name on the label. After you save, look at every image in the reply (the photo and the fridge view) before you say anything to the user, and fix a wrong one at once. " +
        SEARCH_RULES + " " +
        "Good links: the image file itself (sites rarely block their photos), else the wine's page at the winery's own site first, then Israeli shops and foreign shops. " +
        "Not Vivino (refused), and never a home page, an article or a social post (their image is a logo or a marketing photo). A shop's normal product photo is big enough, a thumbnail link too. " +
        "When the user asks to replace a photo, they found it bad even if it is sharp (a home snapshot, an angle, a busy background): look for a clean shop or winery photo, do not argue. " +
        `Photos sent in the chat cannot be passed on: the user takes those at ${labelsPage(siteUrl)}. Needs the user's OK for changes; otherwise the reply says so. ` +
        ONE_CALL,
      inputSchema: {
        wines: z
          .array(
            z.object({
              winery: z.string().describe("Exactly as in search_cellar"),
              name: z.string().describe("Exactly as in search_cellar"),
              image_url: z
                .string()
                .describe(
                  "The photo's own link (the image file: JPEG, PNG or WebP), or the wine's page at a shop or the winery (the server takes its main photo). Not a search results page.",
                ),
              more_links: z
                .array(z.string())
                .optional()
                .describe(
                  `More links to the same wine's photo, each from a different site (up to ${MAX_LINKS} in all with image_url). Always send several.`,
                ),
              image_match: imageMatchSchema,
              label_year: labelYearSchema,
              current_is_wrong: z
                .boolean()
                .optional()
                .describe("true when the wine's current photo is not its front label (another wine, a logo, a back label, a bare bottle): then the new photo need not be sharper than it"),
              label_box: z
                .object({ left: z.number(), top: z.number(), right: z.number(), bottom: z.number() })
                .partial()
                .optional()
                .describe(
                  "To crop the photo you just saved for this wine to its front label: a box around the label on that photo (the \"photo (bottle card)\" image in the last reply), in thousandths of its width and height (0–1000, top-left is 0,0). Send the same image_url; nothing is downloaded again.",
                ),
            }),
          )
          .min(1)
          .describe("Up to 30 wines"),
      },
      annotations: { ...write, openWorldHint: true },
    },
    async ({ wines }) => {
      if (!canEdit)
        return suggestOnly(
          `add label photos (they can take them themselves at ${labelsPage(siteUrl)})`,
        );
      const { data: all } = await db
        .from("wines")
        // No label_thumb here: ~10KB a wine, for the whole cellar on every
        // call, was most of a fill-in day's traffic. Only the changed wine's
        // thumbnail is read, for its undo (put, below).
        .select("id, winery, name, label_image_path, wine_vintages(year)")
        .eq("cellar_id", cellarId);
      const lines: string[] = [];
      const shown: ShownLabel[] = [];
      const suggestions = await loadSuggestions(db, (all ?? []).map((x) => x.id));
      const started = Date.now();
      let unsaved = 0;
      for (const [i, w] of wines.entries()) {
        const name = label(w);
        // One wine with a bad value never fails the others: it is told apart here.
        if (i >= 30) {
          lines.push(`${name}: NOT saved – at most 30 wines in one call; send it in the next one.`);
          continue;
        }
        if (!w.image_url.trim() && !w.more_links?.some((l) => l.trim())) {
          lines.push(`${name}: NOT saved – no link was given.`);
          continue;
        }
        // The wine as it is written in the cellar, also when the AI wrote it in another language.
        const wine = findSameWine(all ?? [], w.winery, w.name);
        if (wine) lines.push(sameWineNote(w, wine));
        if (!wine) {
          lines.push(
            `${name}: NOT saved – not in the cellar (check the exact winery and name with search_cellar).`,
          );
          continue;
        }
        const match = matchFrom(w.image_match);
        // The new photo goes on the label at once; the old one stays in
        // storage, so the undo can bring it back. The thumbnail goes in with
        // it, so the fridge never loses the label.
        const put = async (saved: { path: string; thumb: string | null }) => {
          const { data: before } = await db.from("wines").select("label_thumb").eq("id", wine.id).maybeSingle();
          const { error } = await db.from("wines").update({ label_image_path: saved.path, label_thumb: saved.thumb }).eq("id", wine.id);
          if (error) {
            await db.storage.from(LABEL_BUCKET).remove([saved.path]);
            return false;
          }
          await logChange("label", { winery: wine.winery, name: wine.name }, { wine: wine.id, path: wine.label_image_path, thumb: before?.label_thumb ?? null });
          return true;
        };
        if (w.label_box) {
          const box = boxFrom(w.label_box);
          if (!box) {
            lines.push(`${name}: NOT cropped – label_box needs left < right and top < bottom, each 0–1000.`);
            continue;
          }
          const cut = await cropWebLabel(db, cellarId, wine, wine.label_image_path, w.image_url.trim(), match, box);
          if (!cut.ok) {
            lines.push(`${name}: NOT cropped – ${cut.reason}.`);
            continue;
          }
          if (!(await put(cut))) {
            lines.push(`${name}: NOT cropped – the database refused it.`);
            continue;
          }
          lines.push(`${name}: cropped; the cut photo is now the label.`);
          shown.push(...savedLabels(name, cut));
          continue;
        }
        const links = linksToTry(w.image_url, w.more_links).filter((l) => !wasRejected(suggestions.get(wine.id), l));
        if (!links.length) {
          lines.push(`${name}: NOT saved – the user already rejected the photo from these links. Look for others.`);
          continue;
        }
        if (Date.now() - started > TIME_BUDGET_MS) {
          lines.push(`${name}: not tried yet (this call ran out of time) – send it again in the next call.`);
          continue;
        }
        // A wrong photo (a logo, a back label) never blocks its own replacement
        // for being sharp: the AI looked at it and says so.
        const before = w.current_is_wrong ? null : await storedLabelWidth(db, wine.label_image_path);
        // Each link in turn until one works: one blocked site never leaves the wine without a photo.
        const { best, failed } = await bestLink(
          links,
          (link) => fetchLabelImage(link, before, wineWords(wine.winery, wine.name)),
          () => Date.now() - started > TIME_BUDGET_MS,
        );
        const real = best ? checkedMatch(match, best.link, best.link === links[0] ? w.label_year : null, wine.wine_vintages.map((v) => v.year)) : { match, year: null };
        const saved = best ? await storeLabel(db, cellarId, best.img, best.link, real.match) : null;
        if (saved && !saved.ok) failed.push({ link: best!.link, reason: saved.reason });
        console.log(`label photo: ${saved?.ok ? "saved" : "none"} after ${failed.length + (saved?.ok ? 1 : 0)} of ${links.length} link(s)${failed.length ? ` – ${whyNone(failed).slice(0, 400)}` : ""}`);
        if (!saved || !saved.ok) {
          unsaved++;
          lines.push(notSavedLine(name, failed));
          // ChatGPT sent one or two links a wine (6 Dec 2026), so most wines came back empty.
          if (before !== null && failed.some((f) => refusedAsSmall(f.reason)))
            lines.push(`${name}: a photo was refused for not being sharper than the current one. If the current photo is wrong (not this wine's front label), send it again with current_is_wrong: true.`);
          if (links.length < 4) lines.push(`${name}: you sent only ${links.length} link(s). Send 4–8 links from different sites in ONE call for it, so one blocked or small photo does not leave it without a photo.`);
          continue;
        }
        if (!(await put(saved))) {
          lines.push(`${name}: label image NOT saved – the database refused it.`);
          continue;
        }
        lines.push(`${wine.label_image_path ? "Replaced. " : ""}${savedNote(name, real.match, siteUrl, real.year)}${stillSmallNote(saved.width, before)}`);
        if (!best!.img.found) lines.push(notFoundNote(name));
        shown.push(...savedLabels(name, saved));
      }
      return withLabels(await withTodo(done([keepGoing(unsaved), ...lines, tellUser(siteUrl)].filter(Boolean))), shown, CHECK_SAVED);
    },
  );
}
