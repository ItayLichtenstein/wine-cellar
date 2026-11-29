import { describe, expect, it } from "vitest";
import { meaningUnits } from "./meaning-units";

describe("meaningUnits", () => {
  it("splits after commas and periods, keeping the punctuation", () => {
    expect(meaningUnits("המספר הוא שנת הבציר, למשל 19 בשביל 2019, והצבע אומר מתי לשתות. לחצו על בקבוק")).toEqual([
      "המספר הוא שנת הבציר,",
      "למשל 19 בשביל 2019,",
      "והצבע אומר מתי לשתות.",
      "לחצו על בקבוק",
    ]);
  });

  it("splits after a question mark too", () => {
    expect(meaningUnits("רוצים לדעת מתי לפתוח? חברו את ה־AI שלכם, והוא ימליץ")).toEqual([
      "רוצים לדעת מתי לפתוח?",
      "חברו את ה־AI שלכם,",
      "והוא ימליץ",
    ]);
  });

  it("keeps a parenthetical as its own unit", () => {
    expect(meaningUnits("בחרו מקום חדש (בקבוק במקום תפוס יתחלף איתו)")).toEqual(["בחרו מקום חדש", "(בקבוק במקום תפוס יתחלף איתו)"]);
  });

  it("leaves a number with a decimal point whole", () => {
    expect(meaningUnits("Rated 4.5 out of 5")).toEqual(["Rated 4.5 out of 5"]);
  });

  it("returns one unit when there is nothing to split", () => {
    expect(meaningUnits("Tap a bottle")).toEqual(["Tap a bottle"]);
  });
});
