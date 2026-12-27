import { describe, expect, it } from "vitest";
import { bottlePlaces, describeFridges, findBottle, guessYear, pickFridge, placeText, placesSummary, resolvePlaces, resolveTarget } from "./draft-places";
import { OUTSIDE, parseActionDraft, parseBottleDraft, parsePlace } from "./drafts";

const fridge = {
  name: "מקרר יין",
  shelves: [
    { zones: [{ id: "r1", kind: "row" as const, capacity: 3, label: "שורה", bottles: [{ slot: 2 }] }] },
    { zones: [
      { id: "s1", kind: "stack" as const, capacity: 2, label: "שכבה עליונה", bottles: [{ slot: 1 }] },
      { id: "s2", kind: "stack" as const, capacity: 3, label: "שכבה תחתונה", bottles: [] },
    ] },
  ],
};

describe("parsePlace", () => {
  it("reads shelf / zone / slot, forgivingly", () => {
    expect(parsePlace({ shelf: "3", row: 2, slot: 4 })).toEqual([{ fridge: "", shelf: 3, zone: 2, slot: 4 }]);
    expect(parsePlace({ shelf: 1 })).toEqual([{ fridge: "", shelf: 1, zone: 1, slot: null }]);
    expect(parsePlace({ zone: 1 })).toEqual([]);
    expect(parsePlace("shelf 3")).toEqual([]);
  });
  it("a draft keeps at most one place per bottle", () => {
    const r = parseBottleDraft({ winery: "Y", name: "F", quantity: 1, places: [{ shelf: 1, slot: 1 }, { shelf: 1, slot: 3 }] }, 2026);
    expect(r.ok && r.draft.places).toHaveLength(1);
  });
});

describe("resolvePlaces", () => {
  it("free row slots resolve; taken or missing ones are skipped", () => {
    const places = [
      { fridge: "", shelf: 1, zone: 1, slot: 1 },
      { fridge: "", shelf: 1, zone: 1, slot: 2 }, // already has a bottle
      { fridge: "", shelf: 9, zone: 1, slot: 1 }, // no such shelf
      { fridge: "", shelf: 1, zone: 1, slot: 7 }, // past the end
    ];
    expect(resolvePlaces([fridge], places)).toEqual([{ zoneId: "r1", slot: 1 }]);
  });
  it("one slot is never given twice in a batch", () => {
    const taken = new Set<string>();
    expect(resolvePlaces([fridge], [{ fridge: "", shelf: 1, zone: 1, slot: 3 }], taken)).toHaveLength(1);
    expect(resolvePlaces([fridge], [{ fridge: "", shelf: 1, zone: 1, slot: 3 }], taken)).toHaveLength(0);
  });
  it("a pile's level has numbered places, like a row", () => {
    const p = (slot: number) => ({ fridge: "", shelf: 2, zone: 2, slot });
    expect(resolvePlaces([fridge], [p(2), p(2), p(4)])).toEqual([{ zoneId: "s2", slot: 2 }]);
  });
  it("without a slot, the pile's first free places that nobody else named", () => {
    const p = { fridge: "", shelf: 2, zone: 1, slot: null };
    expect(resolvePlaces([fridge], [p, p, p])).toEqual([{ zoneId: "s1", slot: 2 }]); // 1 already in, room for 1
    const low = { ...p, zone: 2 };
    expect(resolvePlaces([fridge], [low, { ...low, slot: 1 }]).map((x) => x.slot)).toEqual([2, 1]);
  });
});

describe("describeFridges", () => {
  it("numbers shelves and zones like the screen, with free slots", () => {
    const text = describeFridges([fridge]);
    expect(text).toContain('Fridge 1: "מקרר יין"');
    expect(text).toContain("shelf 1 (from the top): zone 1");
    expect(text).toContain("free 1,3");
    expect(text).toContain('zone 2 "שכבה תחתונה" (a level of a pile, slots 1-3, slot 1 = rightmost as seen on the site): free 1,2,3');
  });
  it("tells the AI a cabinet is a cabinet", () => {
    expect(describeFridges([{ ...fridge, name: "ארון", kind: "cabinet" }])).toContain('"ארון" (a cabinet or rack');
    expect(describeFridges([fridge])).not.toContain("cabinet");
  });
  it("says so when there is no fridge", () => {
    expect(describeFridges([])).toContain("No fridge yet");
  });
});

describe("placesSummary", () => {
  it("groups by shelf", () => {
    const p = (shelf: number, slot: number | null) => ({ fridge: "", shelf, zone: 1, slot });
    expect(placesSummary([p(1, 1), p(1, 2), p(2, null), p(2, null), p(2, null)])).toBe("מדף 1 (מקומות 1, 2) · מדף 2 (3 בקבוקים)");
    expect(placesSummary([p(4, 3)])).toBe("מדף 4 (מקום 3)");
    expect(placesSummary([p(1, 1), p(1, 2), p(2, null), p(2, null), p(3, 3)], "en")).toBe("Shelf 1 (places 1, 2) · Shelf 2 (2 bottles) · Shelf 3 (place 3)");
  });
});

describe("parseActionDraft", () => {
  it("drink: the wine, and optional date / notes / score", () => {
    const r = parseActionDraft("drink", { winery: "Yatir", name: "Forest", year: 2019, score: "4.25", date: "2026-11-20", notes: "יפה" });
    expect(r).toEqual({ ok: true, action: { kind: "drink", winery: "Yatir", name: "Forest", year: 2019, at: null, date: "2026-11-20", notes: "יפה", score: 4.3 } });
  });
  it("move needs a destination", () => {
    expect(parseActionDraft("move", { winery: "Y", name: "F" }).ok).toBe(false);
    expect(parseActionDraft("move", { winery: "Y", name: "F", to: { shelf: 2, slot: 1 } }).ok).toBe(true);
  });
});

describe("findBottle", () => {
  const f = {
    name: "מקרר",
    shelves: [
      { zones: [{ id: "z1", kind: "row" as const, capacity: 3, label: "", bottles: [{ slot: 1, id: "a", title: "Yatir – Forest", year: 2019 }, { slot: 3, id: "b", title: "Yatir – Forest", year: 2019 }] }] },
    ],
  };
  const ref = { winery: "yatir", name: "forest", year: 2019, at: null };
  it("finds the wine and says where it is", () => {
    expect(findBottle([f], [], ref)).toEqual({ id: "a", where: "מדף 1, מקום 1" });
    expect(findBottle([f], [], ref, "en")?.where).toBe("Shelf 1, Place 1");
    expect(findBottle([], [{ id: "c", title: "Yatir – Forest", year: 2019 }], ref, "en")?.where).toBe("Outside the fridge");
  });
  it("uses the place when given", () => {
    expect(findBottle([f], [], { ...ref, at: { fridge: "", shelf: 1, zone: 1, slot: 3 } })?.id).toBe("b");
    expect(findBottle([f], [], { ...ref, at: { fridge: "", shelf: 1, zone: 1, slot: 2 } })).toBeNull();
  });
  it("the same wine inside and outside: a move puts away the one outside", () => {
    const loose = [{ id: "way", title: "Yatir – Forest", year: 2019, status: "in_transit" as const }, { id: "out", title: "Yatir – Forest", year: 2019, status: "unplaced" as const }];
    expect(findBottle([f], loose, { ...ref, kind: "move" })?.id).toBe("out");
    expect(findBottle([f], loose.slice(0, 1), { ...ref, kind: "move" })?.id).toBe("a"); // not here yet
    expect(findBottle([f], loose, { ...ref, kind: "move", at: { fridge: "", shelf: 1, zone: 1, slot: 3 } })?.id).toBe("b");
    expect(findBottle([f], loose, { ...ref, kind: "drink" })?.id).toBe("a");
    expect(findBottle([f], loose, { ...ref, kind: "drink", at: OUTSIDE })?.id).toBe("out");
    expect(findBottle([f], [], { ...ref, at: OUTSIDE })).toBeNull();
    // Taking a bottle out: the one inside is meant, not the one already outside.
    expect(findBottle([f], loose, { ...ref, kind: "move", to: OUTSIDE })?.id).toBe("a");
  });
  it("shelf 0 is outside the fridge: a place to name and a place to go", () => {
    const base = { winery: "Yatir", name: "Forest", year: 2019 };
    expect(parseActionDraft("move", { ...base, to: { shelf: 0 } })).toMatchObject({ ok: true, action: { to: OUTSIDE } });
    expect(parseActionDraft("drink", { ...base, outside: true })).toMatchObject({ ok: true, action: { at: OUTSIDE } }); // drafts saved before
    expect(resolveTarget([f], OUTSIDE)).toEqual({ zoneId: null, slot: null });
    expect(resolveTarget([f], { fridge: "", shelf: 9, zone: 1, slot: 1 })).toBeNull();
    expect(placeText([f], OUTSIDE)).toBe("מחוץ למקרר");
    const b = parseBottleDraft({ ...base, type: "red", places: [{ shelf: 0 }] }, 2026);
    expect(b.ok && b.draft.places).toEqual([]);
  });
  it("falls back to bottles outside the fridge; another vintage does not match", () => {
    expect(findBottle([], [{ id: "c", title: "Yatir – Forest", year: 2019 }], ref)).toEqual({ id: "c", where: "מחוץ למקרר" });
    expect(findBottle([f], [], { ...ref, year: 2020 })).toBeNull();
  });
});

describe("placeText", () => {
  it("names the zone from the fridge", () => {
    expect(placeText([fridge], { fridge: "", shelf: 2, zone: 2, slot: null })).toBe("מדף 2, שכבה תחתונה");
    expect(placeText([fridge], { fridge: "", shelf: 1, zone: 1, slot: 3 })).toBe("מדף 1, מקום 3");
  });
});

describe("placeText in English", () => {
  it("names the shelf, the translated zone and the place", () => {
    const row = (id: string, label: string) => ({ id, kind: "row" as const, capacity: 3, label, bottles: [] });
    const fridges = [{ name: "Main", shelves: [{ zones: [row("b", "אחורי"), row("z", "קדמי")] }] }];
    expect(placeText(fridges, { fridge: "", shelf: 1, zone: 2, slot: 2 }, "en")).toBe("Shelf 1, Front, Place 2");
    expect(placeText(fridges, { fridge: "", shelf: 1, zone: 2, slot: 2 })).toBe("מדף 1, קדמי, מקום 2");
  });
});

describe("several fridges", () => {
  const row = (id: string, bottles: { slot: number; id?: string; title?: string; year?: number }[] = []) => ({ zones: [{ id, kind: "row" as const, capacity: 4, label: "", bottles }] });
  const kitchen = { name: "Kitchen", shelves: [row("k1", [{ slot: 1, id: "a", title: "Yatir – Forest", year: 2019 }])] };
  const cellar = { name: "מקרר יין גדול", shelves: [row("c1"), row("c2", [{ slot: 2, id: "b", title: "Yatir – Forest", year: 2019 }])] };
  const both = [kitchen, cellar];

  it("picks a fridge by name in any case, or by its number", () => {
    expect(pickFridge(both, "kitchen ")).toBe(kitchen);
    expect(pickFridge(both, "2")).toBe(cellar);
    expect(pickFridge(both, "Fridge 2")).toBe(cellar);
    expect(pickFridge(both, "מקרר 1")).toBe(kitchen);
    expect(pickFridge(both, undefined)).toBe(kitchen);
  });
  it("never guesses a fridge that was named wrong, unless there is only one", () => {
    expect(pickFridge(both, "garage")).toBeUndefined();
    expect(pickFridge(both, "3")).toBeUndefined();
    expect(pickFridge([kitchen], "garage")).toBe(kitchen);
    expect(resolvePlaces(both, [{ fridge: "garage", shelf: 1, zone: 1, slot: 2 }])).toEqual([]);
    expect(resolvePlaces(both, [{ fridge: "2", shelf: 2, zone: 1, slot: 1 }])).toEqual([{ zoneId: "c2", slot: 1 }]);
  });
  it("finds the bottle in the fridge that was named", () => {
    const ref = { winery: "Yatir", name: "Forest", year: 2019 };
    expect(findBottle(both, [], { ...ref, at: { fridge: "מקרר יין גדול", shelf: 2, zone: 1, slot: 2 } })?.id).toBe("b");
    expect(findBottle(both, [], { ...ref, at: { fridge: "Kitchen", shelf: 2, zone: 1, slot: 2 } })).toBeNull();
  });
  it("tells the AI each bottle's exact place, with the fridge's name", () => {
    expect(bottlePlaces(both)).toEqual(new Map([["a", 'fridge "Kitchen" shelf 1 slot 1'], ["b", 'fridge "מקרר יין גדול" shelf 2 slot 2']]));
    expect(bottlePlaces([kitchen]).get("a")).toBe("shelf 1 slot 1");
    const twoRows = { ...kitchen, shelves: [{ zones: [{ ...kitchen.shelves[0].zones[0], label: "אחורי", bottles: [] }, { ...kitchen.shelves[0].zones[0], label: "קדמי" }] }] };
    expect(bottlePlaces([twoRows]).get("a")).toBe('shelf 1 zone 2 "קדמי" slot 1');
    expect(describeFridges(both)).toContain("always pass `fridge`");
    expect(describeFridges([kitchen])).not.toContain("always pass");
  });
});

describe("guessYear", () => {
  const bottles = [
    { winery: "Yatir", name: "Forest", year: 2019 },
    { winery: "Yatir", name: "Forest", year: 2019 },
    { winery: "Golan", name: "Cab", year: 2018 },
    { winery: "Golan", name: "Cab", year: 2020 },
    { winery: "Arak", name: "Elite", year: null },
  ];
  it("keeps a year or null that was given", () => {
    expect(guessYear(bottles, { winery: "Yatir", name: "Forest", year: 2020 })).toBe(2020);
    expect(guessYear(bottles, { winery: "Yatir", name: "Forest", year: null })).toBeNull();
  });
  it("fills in the only vintage the cellar has, ignoring case", () => {
    expect(guessYear(bottles, { winery: "yatir", name: "FOREST" })).toBe(2019);
    expect(guessYear(bottles, { winery: "Arak", name: "Elite" })).toBeNull();
  });
  it("does not choose between several vintages, or for a wine that is not there", () => {
    expect(guessYear(bottles, { winery: "Golan", name: "Cab" })).toBeNull();
    expect(guessYear(bottles, { winery: "Nope", name: "X" })).toBeNull();
  });
});
