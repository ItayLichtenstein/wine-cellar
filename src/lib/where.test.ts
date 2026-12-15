import { describe, expect, it } from "vitest";
import { placeLine, whereLabel } from "./where";

describe("whereLabel", () => {
  it("names the shelf in either language", () => {
    expect(whereLabel("stored", 2, "he")).toBe("מדף 2");
    expect(whereLabel("stored", 2, "en")).toBe("Shelf 2");
  });
  it("covers bottles outside the fridge", () => {
    expect(whereLabel("stored", null, "en")).toBe("In the fridge");
    expect(whereLabel("unplaced", null, "he")).toBe("מחוץ למקרר");
    expect(whereLabel("in_transit", null, "en")).toBe("On its way");
  });
});

describe("placeLine", () => {
  it("says the exact place, counted from the right as the fridge is drawn", () => {
    expect(placeLine({ shelf: 3, zone: "קדמי", slot: 2 }, "he")).toBe("מדף 3, קדמי, מקום 2 מימין");
    expect(placeLine({ shelf: 3, zone: "קדמי", slot: 2 }, "en")).toBe("Shelf 3, Front, place 2 from the right");
  });
  it("leaves out a plain row's name and a place it does not know, and names the fridge when asked", () => {
    expect(placeLine({ shelf: 1, zone: "שורה", slot: 4 }, "he")).toBe("מדף 1, מקום 4 מימין");
    expect(placeLine({ fridge: "סלון", shelf: 1, zone: "", slot: null }, "he")).toBe("סלון, מדף 1");
  });
});
