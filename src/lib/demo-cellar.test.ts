import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { demoCellar } from "./demo-cellar";
import { DEMO_CREDITS } from "./demo-credits";
import { fromSharedCellar } from "./shared-cellar";

describe("the sample cellar", () => {
  const json = demoCellar(2030, "he", "המקרר במטבח");
  const cellar = fromSharedCellar(json, 2030, "he");
  it("has every bottle in a place of its own, with a photo that exists", () => {
    const places = json.bottles.map((b) => `${b.zone_id}/${b.slot}`);
    expect(new Set(places).size).toBe(json.bottles.length);
    for (const b of json.bottles) expect(existsSync(`public${b.thumb}`), b.thumb ?? "").toBe(true);
  });
  it("credits every photo", () => {
    expect(DEMO_CREDITS.map((c) => c.photo).sort()).toEqual(json.bottles.map((b) => b.id).sort());
  });
  it("shows a mix of ripeness in any year", () => {
    const states = new Set(cellar.bottles.map((b) => b.state));
    for (const s of ["past", "now", "soon", "hold", "young"]) expect(states).toContain(s);
  });
});
