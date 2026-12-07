import { describe, expect, it } from "vitest";
import { cleanRegion, isSourceNote } from "./detail-text";

describe("cleanRegion", () => {
  it("keeps one area name, without filler words and the country", () => {
    expect(cleanRegion("למרגלות תל שיפון, צפון הגולן, ישראל", "ישראל")).toBe("צפון הגולן");
    expect(cleanRegion("גליל עליון, ישראל", "ישראל")).toBe("גליל עליון");
    expect(cleanRegion("Napa Valley, California, USA", "ארצות הברית")).toBe("California");
    expect(cleanRegion("at the foot of Mount Carmel", "Israel")).toBe("Mount Carmel");
    expect(cleanRegion("באזור השומרון")).toBe("השומרון");
  });
  it("leaves a plain region and an empty one alone", () => {
    expect(cleanRegion("רמת הגולן", "ישראל")).toBe("רמת הגולן");
    expect(cleanRegion("Toscana", "Italy")).toBe("Toscana");
    expect(cleanRegion("", "ישראל")).toBe("");
    expect(cleanRegion("ישראל", "ישראל")).toBe("");
  });
});

describe("isSourceNote", () => {
  it("finds where the AI says it found or guessed a detail", () => {
    expect(isSourceNote("מחיר שוק לפי אתר היקב: 150 ₪ (6.12.2026), לא מחיר ששולם. חלון שתייה ושיא משוערים.")).toBe(true);
    expect(isSourceNote("100% קברנה פרנק לפי אתר היקב; תמונת המוצר באתר מתוארת כבציר 2023.")).toBe(true);
    expect(isSourceNote("Drinking window estimated from critics")).toBe(true);
    expect(isSourceNote("Price according to the winery's website")).toBe(true);
  });
  it("keeps the user's own words", () => {
    expect(isSourceNote("מתנה מדן ליום ההולדת")).toBe(false);
    expect(isSourceNote("לפתוח בחתונה של נועה")).toBe(false);
    expect(isSourceNote("A gift from Dan")).toBe(false);
  });
});
