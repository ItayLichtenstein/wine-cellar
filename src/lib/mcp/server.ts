import { SHEKEL, type CurrencySymbol } from "../currency";
import { DRINK_WINDOW_SOURCES, IMAGE_LINKS, LABEL_SOURCES } from "../drink-window-sources";
import { CHECK_DRAFT, CHECK_EXISTING, CHECK_SAVED, checkedMatch, countMissing, formatLabelPhotos, imageMatchSchema, labelYearSchema, loadLabels, loadSuggestions, matchFrom, matchingWines, missingNote, notFoundNote, savedNote, saveWebLabel, savedLabels, withLabels, type ShownLabel } from "./label-photos";
import { LABEL_BUCKET } from "../label-image";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { BODIES } from "../wine-extra";
import { buildRows, drinkNow, EMPTY_FILTERS } from "../bottle-list";
import { DRAFT_FORMAT, DRAFT_TYPES, isOutside, OUTSIDE, parseActionDraft, parseBottleDraft } from "../drafts";
import { bottlePlaces, describeFridges, findBottle, guessYear, pickFridge, resolvePlaces, resolveTarget } from "../draft-places";
import { applyAdd, applyDrink, applyMove } from "../ai-apply";
import { getCellarBottles, getFridges, getHistory, getLooseBottles, type Db } from "../fridges";
import { tasteProfile } from "../stats";
import { getStatsData } from "../stats-data";
import { APPROVE_ALL, MORE_DETAILS, NOTE, NOTE_REMINDER, PLACE_WORDS, REGION, formatHistory, formatRows, formatWineDetails, formatWineFacts, reportGaps, sameWineNote, sameWineryNote, savedDifferently, sizeInNote, toWineFacts } from "./format";
import { planTogether } from "../row-moves";
import { findSameWine, findSameWinery, writtenTwice } from "../same-wine";
import { BOTTLE_SIZES, type BottleSize } from "../bottle-size";
import { registerMoreTools, type ChangeKind } from "./more-tools";
import { registerUndoTool } from "./undo-tool";

/**
 * The MCP server (stage 7, ADR 0001). A thin client of the same service
 * layer the site uses: every tool calls the site's own loaders with the
 * AI's token, so RLS applies, and the database lets that token only read
 * and add drafts (ADR 0009). Few, task-shaped tools, flat schemas, short
 * answers, errors that say how to fix (spec: robust for weaker models).
 */
export function buildMcpServer({ db, cellarId, siteUrl, canEdit = false, symbol = SHEKEL }: { db: Db; cellarId: string; siteUrl: string; canEdit?: boolean; symbol?: CurrencySymbol }): McpServer {
  const server = new McpServer(
    { name: "wine-cellar", title: "Wine Cellar (מרתף יין)", version: "1.0.0" },
    {
      instructions: [
        "This is the user's home wine cellar (Hebrew-first app; wine names are usually in their original language). Answer in the user's language.",
        "Be an active, helpful cellar assistant: after each action, offer the natural next step.",
        // Optional details: the user does not know what else can be filled in unless told.
        "Whenever you add or set up something (bottles, a fridge, a wish, a tasting), first ask the user for what you can neither see nor look up (e.g. a fridge's model),",
        "and afterwards tell them in one short line which optional details are still empty (the tool reply lists them) and that they can add them; if they prefer to leave them empty, that is fine.",
        // What to offer: the user does not know what is possible until told.
        "The first time the user mentions the cellar in a chat, answer and then offer, in one short list, what you can do:",
        "(1) add bottles from a photo of a whole shelf, a label, a receipt or just their words, each straight into its place in the fridge;",
        "(2) recommend what to open tonight and what should be drunk soon; (3) mark bottles as drunk, move or rearrange them;",
        "(4) fix a wine's details (drinking window, price, grape, kosher) and give wines a label photo from the web; (5) the wishlist, wines drunk outside the cellar (a restaurant) and scores or notes of past bottles;",
        "(6) set up a new fridge or cabinet (e.g. from a photo of it) or change one (e.g. one more slot on shelf 5).",
        // Photos of shelves.
        "Shelf photos: the user can send a photo of a whole shelf (or several, one per shelf). Call fridge_layout first, identify every bottle and where it sits",
        "(zone and slot, slot 1 = rightmost as the user looks at it), and add them in ONE suggest_bottles call with `places`, so the shelf goes in exactly as it is.",
        "If a label or a position is unclear, ask the user rather than guess. A whole fridge: shelf by shelf (the fill_fridge prompt).",
        "After placing bottles from a photo, list where you put each one and ask the user whether it is right; if not, fix it with suggest_move.",
        "Not only wine: whisky, arak, liqueurs or any other bottle can be kept too. Use type 'other', the maker as winery, no drinking window,",
        "and year only if the label has one (otherwise null). Do not refuse or warn that the app is for wine.",
        // Details from the web.
        "Adding bottles: fill in what the user did not say. Use web search to look up the drinking window, grape, body, country, region and a typical price",
        "for that exact wine and vintage before calling suggest_bottles, without waiting to be asked. Looking a detail up is not making it up:",
        // A real user said "don't invent, ask me", and Claude asked her for every drinking window instead of searching (8 Dec 2026).
        "search even when the user asks you not to guess, and ask them only for what you could not find and what only they know (what they paid, where a bottle sits).",
        "When the web has it only for another vintage of the same wine, use that and say so; when there is no published drinking window, suggest your own estimate from the wine and vintage in the same reply.",
        "If you have no web search, do not guess: ask the user to turn on web search in this chat",
        "(the tools menu of the message box), or to say they prefer to skip it. Afterwards tell the user, in one line, which details you found and which you could not.",
        "Prices: if the user did not say what they paid, do not just report the price as missing. Ask them which they prefer: they tell you the prices,",
        `you look up a typical price on the web (${symbol === SHEKEL ? "Israeli shops first, " : ""}in ${symbol}), or they tell you the shop they bought from and you look for the price there. Then save it with edit_wine.`,
        DRINK_WINDOW_SOURCES,
        // Label photos: what is possible and what to tell the user.
        // The user should not have to ask, or ask again (a real user's chat, 8 Dec 2026).
        "When you add bottles, also give them label photos from the web yourself, without asking first (unless the user said they will take the photos), and keep looking on other sites when the first ones fail.",
        "Label photos: photos the user sends you in the chat cannot be saved to the app (the chat does not pass files to tools), so never promise that.",
        `Wines get a photo from the web with set_label_photo (its description says how to search); the user can also take photos at ${siteUrl}/labels.`,
        "When a photo is not this exact wine and vintage, say so plainly (e.g. \"I only found the 2022 label\").",
        // Honesty about what the tools did (Gemini said "both photos updated" when one was, and "I searched again" without a call, 4 Dec 2026).
        "Report only what the tool replies show: something was saved, added or changed only if the reply says so, and you tried again only if you called again.",
        "If the user asks you to try again, call the tool again; never answer from memory instead.",
        // ChatGPT said it would go on "in the background", and stopped in the middle of a list of labels (15 Dec 2026).
        "You work only while you answer: finish the whole request now, in the order the user gave it, and if something is left, say exactly what, so they can tell you to go on.",
        // It also sent the user to sign in to the site while its tools worked, and lacked a field added that day.
        "If your tools answer, the user is signed in. If the user asks for something the cellar should do and you have no tool or field for it, say that refreshing the Wine Cellar connection in this AI app's settings may bring newer abilities.",
        // Reading.
        "Bottles vs wines: a wine (winery + name) can have several vintages and several bottles of each. \"How many bottles\" means bottles (count the ×N), not wines or lines; when it helps, say both (e.g. 13 bottles of 9 wines).",
        "Use search_cellar to see what they have, wine_details for everything about one wine (including its label photo), what_to_drink for a recommendation, history for what they drank.",
        // Changes and modes.
        "Changes: the user decides on the site, per AI and at any time, whether your changes take effect at once or wait for their approval as drafts.",
        APPROVE_ALL,
        "Every tool reply says which happened: repeat that to the user and never assume (a setting may have changed since your last call).",
        "Mark as drunk / move: suggest_drink / suggest_move. Details: edit_wine. Wishlist: wishlist / add_to_wishlist / remove_from_wishlist. Outside the cellar: log_tasting. A past tasting (score, notes): edit_tasting.",
        "A new fridge or cabinet: create_fridge; its shelves and zones: edit_fridge. Label photos: set_label_photo. All of these, from edit_wine on, work only when the user lets you make changes;",
        "otherwise the reply says so: tell the user they can do it on the site, or let you make changes on its AI page.",
        "delete_bottle removes a bottle entered by mistake. A deleted bottle is not a drunk one: before deleting, always ask the user",
        "whether they want to delete it or mark it as drunk, and delete only after they say delete.",
        "Bottles ordered that have not arrived: suggest_bottles with on_the_way. Fridges are never deleted from the chat (you have no tool for it, even when there is a fridge): if the user asks, say so and send them to the fridge's settings on the site.",
        "Undo: to take back a change of yours (\"undo that\", \"I didn't drink it after all\"), use undo_changes. Never re-add or re-create something instead of undoing it.",
        "Hebrew: address the user in the gender they use for themselves; if you cannot tell, use the plural.",
        "Every tool takes a list: several bottles go in ONE call, never in parallel calls.",
      ].join(" "),
    },
  );

  // destructiveHint must be explicit: the MCP default is true, and Gemini
  // then marks every read as "Destructive" and asks before each one.
  const read = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
  const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });

  // Edit mode: a change is logged as a draft that is already approved, with
  // what is needed to undo it (shown on the site's AI page).
  const logChange = async (kind: ChangeKind, payload: object, undo: Record<string, unknown>) => {
    const id = crypto.randomUUID();
    const { error } = await db.from("drafts").insert({ id, cellar_id: cellarId, kind, payload: payload as never, source: "mcp" as const });
    if (error) return;
    await db
      .from("drafts")
      .update({ status: "approved", decided_at: new Date().toISOString(), applied_by_ai: true, undo: undo as never })
      .eq("id", id)
      .eq("cellar_id", cellarId);
  };

  server.registerTool(
    "search_cellar",
    {
      title: "Search the cellar",
      description:
        "The user's own wine cellar app (מרתף יין / Wine Cellar): the source of truth for the wine, whisky and other bottles they have at home and where each one is, for any question about their cellar, wine fridge or bottles. Lists the bottles, one line per vintage, with readiness, where it is and price. All filters are optional.",
      inputSchema: {
        query: z.string().max(100).optional().describe("Words from the winery, wine or country, e.g. 'barolo' or 'Yatir'"),
        type: z.enum(DRAFT_TYPES).optional().describe("Wine type"),
        ready_now: z.boolean().optional().describe("true = only bottles at or past their peak"),
      },
      annotations: read,
    },
    async ({ query, type, ready_now }) => {
      const [bottles, fridges] = await Promise.all([getCellarBottles(cellarId, db), getFridges(cellarId, db, { thumbs: false })]);
      const rows = buildRows(
        bottles,
        {
          ...EMPTY_FILTERS,
          text: query ?? "",
          types: type ? [type] : [],
          states: ready_now ? ["past", "now", "soon", "hold"] : [],
        },
        "state",
      );
      // One wine entered twice (Hebrew and English): the AI offers to make it one.
      const twice = writtenTwice(bottles).map((g) => `- ${g.join(" / ")}`);
      const twiceNote = twice.length
        ? `\n\nThese look like one wine entered twice under two spellings:\n${twice.join("\n")}\nTell the user and offer to make each one wine: with their OK, delete_bottle the bottles of the second spelling and add them again with suggest_bottles under the first, in the same places.`
        : "";
      return text(`${rows.length} vintages, ${rows.reduce((n, r) => n + r.bottles.length, 0)} bottles.\n${formatRows(rows, 40, bottlePlaces(fridges), symbol)}${rows.length ? `\n\n${PLACE_WORDS}\n${MORE_DETAILS}` : ""}${twiceNote}`);
    },
  );

  server.registerTool(
    "what_to_drink",
    {
      title: "What to drink",
      description:
        "What to open from the user's own cellar (מרתף יין / Wine Cellar): the bottles that most need drinking, plus what the household likes. Fits any question about what to open, drink or pair with a meal or occasion, including \"my fridge\" or \"tonight\" (in Hebrew: מה לפתוח, מהמקרר, מהמרתף). Lists bottles they actually have.",
      inputSchema: {},
      annotations: read,
    },
    async () => {
      const [bottles, stats, fridges] = await Promise.all([getCellarBottles(cellarId, db), getStatsData(cellarId, db), getFridges(cellarId, db, { thumbs: false })]);
      const urgent = drinkNow(bottles, 12);
      const likes = (["type", "country", "grape"] as const)
        .flatMap((f) => tasteProfile(stats.bottles, stats.ratings, f).slice(0, 3))
        .map((l) => `${l.label} (${l.average}/5 over ${l.wines} wines)`);
      return text(
        [
          ...(urgent.length
            ? ["Most urgent to drink:", formatRows(urgent, 40, bottlePlaces(fridges), symbol)]
            : [
                // Not "no bottles": the cellar may be full of wines whose drinking window is still empty.
                bottles.length
                  ? "Nothing is urgent to drink (no bottle's drinking window says so; many may have none yet). Call search_cellar to see every bottle, and choose from those."
                  : "The cellar is empty.",
              ]),
          "",
          likes.length ? `They rate highest: ${likes.join(", ")}.` : "Not enough ratings yet for a taste profile.",
          "For a specific occasion, also call search_cellar (e.g. by type) to see everything that fits.",
          PLACE_WORDS,
        ].join("\n"),
      );
    },
  );

  server.registerTool(
    "wine_details",
    {
      title: "Wine details",
      description:
        "Everything about one wine (or a few): every vintage in the cellar with where each bottle is, readiness, price and the link saved on its bottles, its label photo (none, the user's own, or from the web), plus when the household drank it, their notes and rating.",
      inputSchema: { query: z.string().min(2).max(100).describe("Winery and/or wine name, e.g. 'Yatir Forest'") },
      annotations: read,
    },
    async ({ query }) => {
      const [bottles, history, fridges, { data: wines }] = await Promise.all([
        getCellarBottles(cellarId, db),
        getHistory(cellarId, db),
        getFridges(cellarId, db, { thumbs: false }),
        db
          .from("wines")
          .select("id, winery, name, grape, country, region, kosher, shape, label_image_path, wine_vintages(year, drink_from, drink_to, peak_from, peak_to, alcohol, bottles(status, link_url, size, bottle_prices(paid, regular, is_gift)))")
          .eq("cellar_id", cellarId),
      ]);
      const rows = buildRows(bottles, { ...EMPTY_FILTERS, text: query }, "year");
      const facts = rows.length ? formatWineFacts(toWineFacts(matchingWines(wines ?? [], query)), symbol) : "";
      const suggestions = rows.length ? await loadSuggestions(db, matchingWines(wines ?? [], query).map((w) => w.id)) : new Map();
      const reply = text(formatWineDetails(rows, history, query, bottlePlaces(fridges), symbol) + facts + (rows.length ? formatLabelPhotos(wines ?? [], query, siteUrl, suggestions) + `\n\n${PLACE_WORDS}` : ""));
      return rows.length ? withLabels(reply, await loadLabels(db, matchingWines(wines ?? [], query)), CHECK_EXISTING) : reply;
    },
  );

  server.registerTool(
    "history",
    {
      title: "What we drank",
      description: "The most recent bottles the household drank, with date, place and tasting notes.",
      inputSchema: { limit: z.number().int().min(1).max(50).optional().describe("How many, default 15") },
      annotations: read,
    },
    async ({ limit }) => text(formatHistory(await getHistory(cellarId, db), limit ?? 15)),
  );

  server.registerTool(
    "fridge_layout",
    {
      title: "Fridge layout",
      description:
        "The fridges as the site shows them: shelves from the top, the zones on each shelf (rows, or the levels of a pile, top level first), each with numbered slots, and which slots are free. These are the numbers that suggest_bottles `places` and suggest_move take.",
      inputSchema: {},
      annotations: read,
    },
    async () => text(describeFridges(await getFridges(cellarId, db, { thumbs: false }))),
  );

  server.registerTool(
    "suggest_bottles",
    {
      title: "Suggest bottles to add",
      description:
        "Adds bottles (from a photo of a whole shelf, a label, a receipt or the user's words), each into its place when `places` are given: at once, or as drafts the user approves, by the user's setting; the reply says which." +
        " Every detail the site keeps can be filled in: drinking window, peak, grape, body, country, region, price, kosher, alcohol, shape, the bottle size (only when it is not an ordinary bottle), a note, a link (only when the user asks), and a label photo from a web page (image_url, with image_match)." +
        " The reply lists what is still empty.",
      inputSchema: {
        bottles: z
          .array(
            z.object({
              winery: z.string().describe("Producer"),
              name: z.string().describe("Wine name, without the producer"),
              type: z.enum(DRAFT_TYPES).optional().describe("Anything that is not wine (whisky, arak, a liqueur, a soft drink) is 'other'"),
              year: z.number().int().nullable().optional().describe("Vintage; null for NV"),
              quantity: z.number().int().min(1).max(48).optional(),
              price: z.number().nullable().optional().describe(`Per bottle, in ${symbol}: what the user paid, else the winery's or a shop's price (no need to say which, or to add a note about it)`),
              grape: z.string().optional(),
              body: z.enum(BODIES).optional().describe("How full the wine feels in the mouth, from critics' notes, the winery or shops; leave out if unknown"),
              country: z.string().optional(),
              region: z.string().optional().describe(REGION),
              drink_from: z.number().int().nullable().optional().describe(DRINK_WINDOW_SOURCES),
              drink_to: z.number().int().nullable().optional(),
              peak_from: z.number().int().nullable().optional().describe("Its best years inside the window, if a source gives them"),
              peak_to: z.number().int().nullable().optional(),
              kosher: z.enum(["yes", "no"]).optional().describe("From the label or the winery; leave out if unknown"),
              alcohol: z.number().min(0).max(25).optional().describe("% ABV, as on the label"),
              shape: z.enum(["standard", "burgundy"]).optional().describe("burgundy = the wide bottle with sloping shoulders"),
              size: z.enum(BOTTLE_SIZES as [BottleSize, ...BottleSize[]]).optional().describe("Only when the label or the user says so (e.g. a magnum, 1.5 l): half = 375 ml, standard = 750 ml, magnum = 1.5 l, double_magnum = 3 l. Leave out for an ordinary bottle: the app shows a size only once it is set"),
              note: z.string().optional().describe(NOTE),
              link_url: z
                .string()
                .max(2048)
                .regex(/^https?:\/\/\S+$/, "an http(s) address")
                .optional()
                .describe("Only when the user asks for it: a page for these bottles (a shop or the winery), the one they gave or asked you to find; never add one on your own"),
              image_url: z
                .string()
                .optional()
                .describe(
                  "An https link for this wine's label photo: the image file itself (JPEG, PNG or WebP, up to 5MB), or its product page at a shop or the winery (the server takes the page's main photo). Not a search results page. The reply says for each bottle whether it was saved. " + IMAGE_LINKS + " " + LABEL_SOURCES,
                ),
              image_match: imageMatchSchema,
              label_year: labelYearSchema,
              places: z
                .array(
                  z.object({
                    fridge: z.string().optional().describe("Fridge name or number from fridge_layout; needed when there are several fridges"),
                    shelf: z.number().int().min(1).describe("Shelf number from the top, as in fridge_layout"),
                    zone: z.number().int().min(1).optional().describe("Zone on the shelf (1 = back row / upper layer / only row), default 1"),
                    slot: z.number().int().min(1).optional().describe("Place in the row or in that level of the pile, 1 = rightmost"),
                  }),
                )
                .optional()
                .describe("Where each bottle of this wine is (at most `quantity`). Omit if unknown: those bottles wait outside the fridge."),
              on_the_way: z.boolean().optional().describe("true for bottles ordered that have not arrived yet (no places). When they arrive, put them in place with suggest_move"),
            }),
          )
          .min(1)
          .max(30),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ bottles }) => {
      const year = new Date().getFullYear();
      const parsed = bottles.map((b, i) => ({ i, r: parseBottleDraft(b, year) }));
      const errors = parsed.flatMap(({ i, r }) => (r.ok ? [] : [`Bottle ${i + 1}: ${r.error}`]));
      // Label photos from links: fetched and stored before the drafts, so a
      // draft only ever points at a photo that really exists.
      const imageNotes: string[] = [];
      // What was saved differently from what the AI sent: it is told, so it reports the saved form.
      const savedNotes: string[] = bottles.some((b) => b.note?.trim()) ? [NOTE_REMINDER] : [];
      const { data: inCellar } = await db.from("wines").select("winery, name").eq("cellar_id", cellarId);
      const shown: ShownLabel[] = [];
      // Each saved photo's fridge thumbnail, by its path, saved with the bottle.
      const thumbs = new Map<string, string | null>();
      const good = await Promise.all(
        parsed.flatMap(({ i, r }) => (r.ok ? [{ i, draft: r.draft }] : [])).map(async ({ i, draft: sent }) => {
          const same = findSameWine(inCellar ?? [], sent.winery, sent.name);
          // A new wine of a winery the cellar writes another way: under the cellar's name.
          const winery = same ? null : findSameWinery(inCellar ?? [], sent.winery);
          const draft = same ? { ...sent, winery: same.winery, name: same.name } : winery ? { ...sent, winery } : sent;
          savedNotes.push(...[same ? sameWineNote(sent, same) : "", winery ? sameWineryNote(sent.winery, winery) : "", sizeInNote(`${draft.winery} – ${draft.name}`, bottles[i].note, bottles[i].size), savedDifferently(`${draft.winery} – ${draft.name}`, "grape", bottles[i].grape, draft.grape)].filter(Boolean));
          const link = bottles[i].image_url?.trim();
          if (!link) return draft;
          const label = `Bottle ${i + 1} (${draft.winery} – ${draft.name})`;
          const real = checkedMatch(matchFrom(bottles[i].image_match), link, bottles[i].label_year, [draft.year]);
          const saved = await saveWebLabel(db, cellarId, draft, link, real.match);
          if (!saved.ok) {
            imageNotes.push(`${label}: label image NOT saved – ${saved.reason}.`);
            return draft;
          }
          imageNotes.push(savedNote(label, real.match, siteUrl, real.year));
          if (!saved.found) imageNotes.push(notFoundNote(label));
          shown.push(...savedLabels(label, saved));
          const path = saved.path;
          thumbs.set(path, saved.thumb);
          return { ...draft, image: path };
        }),
      );
      if (canEdit && good.length > 0) {
        const fridges = await getFridges(cellarId, db, { thumbs: false });
        const taken = new Set<string>();
        const lines: string[] = [];
        for (const d of good) {
          const r = await applyAdd(db, cellarId, fridges, d, taken, (d.image && thumbs.get(d.image)) || null);
          if (!r.ok) {
            if (d.image) await db.storage.from(LABEL_BUCKET).remove([d.image]);
            lines.push(`${d.winery} – ${d.name}: NOT added (the database refused it).`);
            continue;
          }
          await logChange("add_bottles", d, { bottles: r.bottleIds });
          if (d.onTheWay) {
            lines.push(`${d.winery} – ${d.name}: added ${r.bottleIds.length} bottle(s) as on the way (not in the fridge yet).`);
            continue;
          }
          lines.push(`${d.winery} – ${d.name}: added ${r.bottleIds.length} bottle(s), ${r.placed} in the requested place(s)${r.placed < r.bottleIds.length ? ", the rest outside the fridge" + (d.places.length > r.placed ? " (a place you gave does not exist, is taken, or names no fridge: check fridge_layout and move them with suggest_move)" : "") : ""}.`);
        }
        return withLabels(text(
          [
            "Added at once (the user lets you make changes yourself).",
            APPROVE_ALL,
            ...lines,
            `The user can undo any of these on ${siteUrl}/ai.`,
            ...savedNotes,
            ...imageNotes,
            missingNote(await countMissing(db, cellarId, good), siteUrl),
            ...reportGaps(good, true),
            good.some((d) => d.places.length > 0) ? "Then list where each bottle went and ask the user whether the places are right (fix with suggest_move)." : "",
            ...errors,
            errors.length ? `Fix and call again. Expected shape:\n${DRAFT_FORMAT}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        ), shown, CHECK_SAVED);
      }
      if (good.length > 0) {
        const { error } = await db
          .from("drafts")
          .insert(good.map((d) => ({ cellar_id: cellarId, kind: "add_bottles" as const, payload: d, source: "mcp" as const })));
        if (error) {
          return {
            isError: true,
            content: [{ type: "text" as const, text: error.hint === "too_many_drafts" ? "50 drafts are already waiting. Ask the user to approve or reject them first." : error.hint === "ai_daily_limit" ? "This cellar reached its limit of 5,000 AI changes in 24 hours. Stop and tell the user to try again tomorrow." : "Could not save the drafts. Try again." }],
          };
        }
      }
      return withLabels(text(
        [
          good.length
            ? `Not added yet: the user set you to suggest only, so ${good.length} draft(s) are waiting for their approval at ${siteUrl}/ai. Say so; never claim they were added.`
            : "No drafts were created.",
          ...savedNotes,
          ...imageNotes,
          ...(good.length ? reportGaps(good) : []),
          imageNotes.some((n) => n.includes("NOT saved"))
            ? `Tell the user which label images were not saved and why; you can try another link, or they can take the photo themselves at ${siteUrl}/labels after approving.`
            : "",
          ...errors,
          errors.length ? `Fix and call again. Expected shape:\n${DRAFT_FORMAT}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
      ), good.length ? shown : [], CHECK_DRAFT);
    },
  );

  // Changes to bottles already in the cellar. Each tool takes a list, so
  // "drink / move / delete these three" is one call and one confirmation in
  // the AI's app (calls sent in parallel each ask, and some apps get stuck).
  // In edit mode they take effect at once; otherwise they become drafts.
  const placeSchema = z.object({
    fridge: z.string().optional().describe("Fridge name or number from fridge_layout; needed when there are several fridges"),
    shelf: z.number().int().min(0).describe("From the top, as in fridge_layout; 0 = outside the fridge"),
    zone: z.number().int().min(1).optional(),
    slot: z.number().int().min(1).optional(),
  });
  const bottleRef = {
    winery: z.string().describe("Exactly as in search_cellar"),
    name: z.string().describe("Exactly as in search_cellar"),
    year: z.number().int().nullable().optional().describe("Vintage; null for NV. Omit it when unsure: if the cellar has this wine in one vintage only, that one is used"),
    at: placeSchema.optional().describe("Where the bottle is, as search_cellar shows it; needed when the same wine is in several places"),
  };
  const ONE_CALL = "Takes a list: several bottles go in one call.";
  const label = (o: { winery: string; name: string; year?: number | null }) => `${o.winery} – ${o.name} ${o.year ?? "NV"}`;
  const notFound = "not found in the cellar (check the exact winery, name and vintage with search_cellar)";
  const tooMany = (error: { hint?: string } | null) => error?.hint === "too_many_drafts";
  const DAILY_LIMIT = "this cellar reached its limit of 5,000 AI changes in 24 hours; stop and tell the user to try again tomorrow";

  /** Says which of several identical bottles was taken, so the AI sees at once when it was not the one it meant. */
  const wasAt = (fridges: Parameters<typeof bottlePlaces>[0], id: string) => bottlePlaces(fridges).get(id) ?? "outside the fridge";

  /** One drink or move: done at once in edit mode, else saved as a draft. A line for the reply. */
  const oneAction = async (kind: "drink" | "move", input: Record<string, unknown>): Promise<string> => {
    const ref = input as { winery: string; name: string; year?: number | null };
    const payload = input.year === undefined && typeof ref.winery === "string" ? { ...input, year: guessYear(await getCellarBottles(cellarId, db), ref) } : input;
    const r = parseActionDraft(kind, payload);
    const name = typeof payload.winery === "string" ? label(payload as { winery: string; name: string; year?: number | null }) : "?";
    if (!r.ok) return `${name}: NOT done – ${r.error}`;
    // Looked up again for each bottle, so two identical bottles in one list
    // are two different bottles. Checked before a draft too, so the user is
    // never asked to approve a bottle or a place that does not exist.
    const [fridges, loose] = await Promise.all([getFridges(cellarId, db, { thumbs: false }), getLooseBottles(cellarId, db)]);
    const bottle = findBottle(fridges, loose, r.action);
    if (!bottle) return `${name}: NOT done – ${notFound}.`;
    if (r.action.kind === "move" && isOutside(r.action.to) && loose.some((b) => b.id === bottle.id && b.status === "unplaced")) return `${name}: NOT moved – it is already outside the fridge.`;
    const target = r.action.kind === "move" ? resolveTarget(fridges, r.action.to) : null;
    if (r.action.kind === "move" && !target) {
      const why = r.action.to.fridge && !pickFridge(fridges, r.action.to.fridge) ? `there is no fridge "${r.action.to.fridge}"` : "that place does not exist or is taken";
      return `${name}: NOT moved – ${why} (see fridge_layout).`;
    }
    if (!canEdit) {
      const { error } = await db.from("drafts").insert({ cellar_id: cellarId, kind, payload: r.action, source: "mcp" as const });
      if (error) return `${name}: NOT saved – ${tooMany(error) ? "50 drafts are already waiting; ask the user to approve or reject them first" : error.hint === "ai_daily_limit" ? DAILY_LIMIT : "try again"}.`;
      return `${name}: waiting for the user's approval.`;
    }
    const res = r.action.kind === "drink" ? await applyDrink(db, bottle.id, r.action) : await applyMove(db, bottle.id, target!);
    if (!res.ok) return `${name}: NOT done – the bottle or the place changed meanwhile.`;
    await logChange(kind, r.action, res.undo);
    return `${name}: ${kind === "drink" ? "marked as drunk" : "moved"} (it was ${wasAt(fridges, bottle.id)}).`;
  };

  /** Moves that trade places (two rows swapped), as one step and one undo; null when they can simply run one by one. */
  const moveTogether = async (bottles: Record<string, unknown>[]): Promise<string[] | null> => {
    const [cellar, fridges, loose] = await Promise.all([getCellarBottles(cellarId, db), getFridges(cellarId, db, { thumbs: false }), getLooseBottles(cellarId, db)]);
    const moves = [];
    for (const b of bottles) {
      const r = parseActionDraft("move", b.year === undefined ? { ...b, year: guessYear(cellar, b as { winery: string; name: string }) } : b);
      if (!r.ok || r.action.kind !== "move") return null;
      moves.push(r.action);
    }
    const plan = planTogether(fridges, loose, moves);
    if (!plan) return null;
    const { error } = await db.rpc("move_bottles", { p_moves: plan.moves });
    if (error) return null;
    await logChange("fridge", { fridge: pickFridge(fridges, moves[0].to.fridge)?.name, moved: moves.length }, { moves: plan.back });
    return [...moves.map((m, i) => `${label(m)}: moved (it was ${wasAt(fridges, plan.moves[i].bottle)}).`), "All of them moved together, as one change (one undo)."];
  };

  const replyFor = (lines: string[]) =>
    text(
      [
        lines.every((l) => l.includes("NOT"))
          ? "Nothing was done or saved."
          : canEdit
            ? `Done at once (the user lets you make changes yourself). They can undo any of these on ${siteUrl}/ai.`
            : `Not done yet: the user set you to suggest only, so these wait for their approval at ${siteUrl}/ai. Say so; never claim they were done.`,
        ...lines,
        lines.some((l) => l.includes("NOT")) ? "Tell the user which ones did not work and why." : "",
        APPROVE_ALL,
      ]
        .filter(Boolean)
        .join("\n"),
    );

  server.registerTool(
    "suggest_drink",
    {
      title: "Mark bottles as drunk",
      description: `Marks bottles from the cellar as opened / drunk, with an optional score 1.0-5.0 and tasting notes per bottle. At once or as drafts, by the user's setting; the reply says which. ${ONE_CALL}`,
      inputSchema: {
        bottles: z
          .array(
            z.object({
              ...bottleRef,
              date: z.string().optional().describe("YYYY-MM-DD, default today"),
              notes: z.string().max(1000).optional().describe("Tasting notes in the user's words"),
              score: z.number().min(1).max(5).optional().describe("The user's score, 1.0-5.0"),
            }),
          )
          .min(1)
          .max(30),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ bottles }) => {
      const lines: string[] = [];
      for (const b of bottles) lines.push(await oneAction("drink", b));
      const reply = replyFor(lines);
      // Users did not get that a score given in the chat is kept (AI chat test, 2.12).
      if (bottles.some((b) => b.score === undefined && !b.notes) && lines.some((l) => !l.includes("NOT")))
        reply.content[0].text +=
          "\nNo score or notes yet: offer, in your own words, to add a score (1-5) and a few words on how it was, and make clear these are saved in the app, in the user's drinking history for this bottle" +
          (canEdit ? " (save them with edit_tasting)." : " (pass them with the drink, or the user adds them in the app after approving).");
      return reply;
    },
  );

  server.registerTool(
    "suggest_move",
    {
      title: "Move bottles",
      description: `Moves bottles: to another place in the fridge (fridge_layout shows the free slots), into it from outside, or out of it (to shelf 0). At once or as drafts, by the user's setting; the reply says which. ${ONE_CALL} To swap bottles or whole rows, send every bottle once, with at (its place now) and to (its final place), all in one call: a place that another bottle in the list leaves counts as free, no free slot in between is needed. Without at, a bottle waiting outside the fridge is the one that goes in, also when the same wine is already inside.`,
      inputSchema: { bottles: z.array(z.object({ ...bottleRef, to: placeSchema.describe("The new place") })).min(1).max(30) },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ bottles }) => {
      const together = canEdit ? await moveTogether(bottles) : null;
      if (together) return replyFor(together);
      const lines: string[] = [];
      for (const b of bottles) lines.push(await oneAction("move", b));
      return replyFor(lines);
    },
  );

  // Listed in both modes, so switching mode on the site works without
  // reconnecting (clients keep the tool list they got when connecting).
  // Not marked destructive: every delete can be undone on the site, and apps
  // like Gemini otherwise ask again on every call, even after "always allow".
  server.registerTool(
    "delete_bottle",
    {
      title: "Delete bottles entered by mistake",
      description: `Removes bottles entered by mistake or twice. A bottle that was drunk is marked with suggest_drink instead, so a deletion follows the user's own choice of "delete" over "drunk". Available when the user lets the AI make changes; otherwise the reply says so. Each deletion can be undone on the site. ${ONE_CALL}`,
      inputSchema: {
        bottles: z.array(z.object(bottleRef)).min(1).max(30),
        user_confirmed_delete: z.literal(true).describe("The user said to delete them (not that they drank them)"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ bottles }) => {
      if (!canEdit) {
        return text(
          `Not deleted: the user set you to suggest only. Tell them they can delete bottles on the site, or turn on "helps manage the cellar" (in Hebrew: עוזר בניהול המרתף) for you on ${siteUrl}/ai (it applies at once, no need to reconnect) and ask again.`,
        );
      }
      const lines: string[] = [];
      for (const b of bottles) {
        const [fridges, loose] = await Promise.all([getFridges(cellarId, db, { thumbs: false }), getLooseBottles(cellarId, db)]);
        const year = b.year === undefined ? guessYear(await getCellarBottles(cellarId, db), b) : b.year;
        const ref = { winery: b.winery, name: b.name, year, at: b.at ? { fridge: b.at.fridge ?? "", shelf: b.at.shelf, zone: b.at.zone ?? 1, slot: b.at.slot ?? null } : null };
        const bottle = findBottle(fridges, loose, ref);
        if (!bottle) {
          lines.push(`${label({ ...b, year })}: NOT deleted – ${notFound}.`);
          continue;
        }
        // One inside and one outside, and not said which: never a guess when deleting.
        // (An app that cached the older tool list still says `outside`, which is dropped on the way here.)
        const twin = b.at ? null : findBottle(fridges, loose, { ...ref, at: OUTSIDE });
        if (twin && twin.id !== bottle.id) {
          lines.push(`${label({ ...b, year })}: NOT deleted – there is one in the fridge and one outside it; say which with at (shelf 0 = outside).`);
          continue;
        }
        const { data: snapshot, error } = await db.rpc("ai_delete_bottle", { p_bottle_id: bottle.id });
        if (error || !snapshot) {
          lines.push(`${label({ ...b, year })}: NOT deleted – it did not work.`);
          continue;
        }
        await logChange("delete", { winery: b.winery, name: b.name, year: ref.year }, snapshot as Record<string, unknown>);
        lines.push(`${label({ ...b, year })}: deleted (it was ${wasAt(fridges, bottle.id)}).`);
      }
      return replyFor(lines);
    },
  );

  registerMoreTools(server, { db, cellarId, siteUrl, canEdit, symbol, logChange });
  registerUndoTool(server, { db, cellarId, siteUrl, canEdit });

  server.registerPrompt(
    "scan_label",
    { title: "Add bottles from a photo", description: "Read wine labels or a receipt from a photo and suggest them as drafts." },
    () => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: "I'll attach a photo of wine labels or a receipt. Identify each wine (winery, name, vintage, type, and if you know them: grape, country, region, drinking window). Check search_cellar so the same wine uses the exact existing name. Look up what's missing on the web and find each wine's page for image_url, with an honest image_match. Then call suggest_bottles once with all of them, and tell me what the reply says (added, or waiting for my approval), what is still empty, and which label photos are not an exact match.",
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "drink_tonight",
    {
      title: "What to open tonight",
      description: "Recommend bottles from the cellar for an occasion.",
      argsSchema: { occasion: z.string().max(200).describe("e.g. Italian dinner with friends") },
    },
    ({ occasion }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Occasion: ${occasion}. Call what_to_drink, and search_cellar if needed. Recommend up to 3 bottles from my cellar, weighing readiness, the occasion, style and price, with one short reason each.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "fill_fridge",
    {
      title: "Fill my fridge",
      description: "Enter all the bottles you already have, in their places: shelf by shelf from photos, or everything at once.",
    },
    () => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              "Help me enter every bottle I already have into my wine cellar app, each in its place.",
              "1. Call fridge_layout to see my shelves, zones and free slots. If I have no fridge yet, first set it up with create_fridge (ask me for a photo of it, open, or its model).",
              "2. Ask me for photos one shelf at a time (from the front, labels visible as much as possible), or a list if I prefer to type.",
              "3. For each shelf: identify every wine (winery, name, vintage, type; grape/country/region and drinking window if you know them),",
              "   and where it sits (zone and slot, slot 1 = rightmost as I look at it). If unsure about a bottle, ask me rather than guess.",
              "4. Call suggest_bottles once per shelf with all its bottles and their `places`. Reuse exact names from search_cellar for wines I already have.",
              "   For each new wine, give image_url (a link to a photo of it, the image file itself, or its page at a shop or the winery) and an honest image_match; my own photos cannot be saved from the chat.",
              "5. Tell me what the reply says (added, or waiting for my approval: then 'approve all' on the site puts them in place), what is still empty,",
              "   and which label photos are not an exact match or missing (I can take those on the site's label photos page). Then move on to the next shelf.",
              "Answer me in Hebrew.",
            ].join("\n"),
          },
        },
      ],
    }),
  );

  return server;
}
