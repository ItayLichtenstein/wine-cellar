/**
 * Region and note as the user wants them written (7 Dec 2026). ChatGPT wrote
 * the region "למרגלות תל שיפון, צפון הגולן, ישראל" (a phrase, a hill, the
 * area and the country again) and filled the note with where it found each
 * detail ("מחיר שוק לפי אתר היקב… חלון שתייה משוער…"). A region is one area
 * name; a note is only what the user said about the bottles.
 */

// "At the foot of", "near", "the area of"…: words around a place, not a place.
const FILLER = /^(?:למרגלות|על מורדות|מורדות|על גבעות|באזור|אזור|בסמוך ל|סמוך ל|ליד|בלב|at the foot of|foothills of|the foot of|slopes of|the slopes of|near|the area of|area of|region of|the heart of)\s+/i;

// Countries an AI tends to repeat after the region, when the country field
// says the same in another language or spelling.
const COUNTRIES = new Set(
  [
    "ישראל", "israel", "צרפת", "france", "איטליה", "italy", "ספרד", "spain", "פורטוגל", "portugal",
    "גרמניה", "germany", "אוסטריה", "austria", "יוון", "greece", "ארגנטינה", "argentina", "צ'ילה", "chile",
    "אוסטרליה", "australia", "ניו זילנד", "new zealand", "דרום אפריקה", "south africa", "ארה\"ב", "ארצות הברית",
    "usa", "us", "united states", "גאורגיה", "georgia", "לבנון", "lebanon", "הונגריה", "hungary",
  ].map((c) => c.toLowerCase()),
);

/**
 * One area name: the filler words and the country dropped, and of several
 * places ("a hill, an area") the broadest, the last one. Empty stays empty.
 */
export function cleanRegion(region: string, country = ""): string {
  const own = country.trim().toLowerCase();
  const parts = region
    .split(/\s*[,;]\s*/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .map((p) => {
      let before = "";
      while (before !== p) [before, p] = [p, p.replace(FILLER, "").trim()];
      return p;
    })
    .filter((p) => p && p.toLowerCase() !== own && !COUNTRIES.has(p.toLowerCase()));
  return parts.at(-1) ?? "";
}

// How an AI writes where it found a detail or that it guessed one.
const SOURCE_NOTE =
  /לפי (?:אתר|היקב|ה?חנות|ה?מקור|ויוינו)|מחיר שוק|לא מחיר ששולם|משוער|משוערים|מקור:|מקורות:|תמונת ה?מוצר|באתר היקב|according to|estimated|market price|not (?:the )?(?:price )?paid|sources?:|per the (?:winery|shop)|product (?:photo|image)|on the winery'?s (?:site|website)/i;

/** True when a note says where details came from or that they are guesses: not the user's words. */
export function isSourceNote(note: string): boolean {
  return SOURCE_NOTE.test(note);
}
