import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { checkLabel, checkPrompt, verdictFrom } from "./label-check";
import { tellUser } from "./mcp/label-photos";

describe("the server's label check", () => {
  it("passes only this wine's front label", () => {
    expect(verdictFrom('{"kind":"front_label","shows":"Casanova di Neri label"}')).toEqual({ ok: true });
    for (const kind of ["other_wine", "back_label", "not_a_label"]) {
      expect(verdictFrom(JSON.stringify({ kind, shows: "a phone" }))).toMatchObject({ ok: false });
    }
  });
  it("tells the AI what the photo showed instead", () => {
    const v = verdictFrom('{"kind":"not_a_label","shows":"a hand holding a phone"}');
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.reason).toContain("a hand holding a phone");
  });
  it("an answer it cannot read is not a pass", () => {
    expect(verdictFrom("not json")).toMatchObject({ ok: false });
    expect(verdictFrom('{"kind":"maybe"}')).toMatchObject({ ok: false });
  });
  it("asks about this very wine", () => {
    const p = checkPrompt({ winery: "CVNE", name: "Viña Real Gran Reserva" });
    expect(p).toContain("CVNE");
    expect(p).toContain("Viña Real Gran Reserva");
  });
  it("without a key there is no check", async () => {
    const saved = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    const webp = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#fff" } }).webp().toBuffer();
    expect(await checkLabel(webp, { winery: "W", name: "N" })).toEqual({ ok: true });
    if (saved) process.env.GEMINI_API_KEY = saved;
  });
});

describe("what the AI tells the user", () => {
  it("says whether searching again may help, without the technical side", () => {
    const t = tellUser("https://app.example");
    expect(t).toContain("searching again later may help");
    expect(t).toContain("searching again will not help");
    expect(t).toContain("https://app.example/labels");
    expect(t).toContain("never the technical side");
    expect(t).toContain("which wines got a photo and which did not");
  });
});

describe("tolerant label tool input", () => {
  it("reads an unknown or missing match as exact", async () => {
    const { matchFrom } = await import("./mcp/label-photos");
    expect(matchFrom("similar")).toBe("similar");
    expect(matchFrom("Exact match")).toBe("exact");
    expect(matchFrom(undefined)).toBe("exact");
  });
  it("keeps a label box within 0–1000 and refuses an empty one", async () => {
    const { boxFrom } = await import("./mcp/label-photos");
    expect(boxFrom({ left: -5, top: 100, right: 1200, bottom: 900 })).toEqual({ left: 0, top: 100, right: 1000, bottom: 900 });
    expect(boxFrom({ left: 500, top: 100, right: 400, bottom: 900 })).toBeNull();
    expect(boxFrom({ left: 0, top: 0, right: 10 })).toBeNull();
    expect(boxFrom(undefined)).toBeNull();
  });
  it("tells a photo refused for size apart", async () => {
    const { refusedAsSmall } = await import("./mcp/label-photos");
    const { tooSmall } = await import("./label-image");
    expect(refusedAsSmall(tooSmall(150, 300) ?? "")).toBe(true);
    expect(refusedAsSmall("the photo is not a wine label")).toBe(false);
  });
});

describe("several links per wine", () => {
  it("tries each link once, in order, at most 8", async () => {
    const { linksToTry } = await import("./mcp/label-photos");
    expect(linksToTry(" https://a/1.jpg ", ["https://b/2.jpg", "https://a/1.jpg", " "])).toEqual(["https://a/1.jpg", "https://b/2.jpg"]);
    expect(linksToTry("", ["https://b/2.jpg"])).toEqual(["https://b/2.jpg"]);
    expect(linksToTry("https://x/0", Array.from({ length: 12 }, (_, i) => `https://s${i}/p.jpg`))).toHaveLength(8);
  });
  it("says why each site failed, by site", async () => {
    const { whyNone } = await import("./mcp/label-photos");
    expect(whyNone([{ link: "https://shop.example/p/1", reason: "blocked" }, { link: "not a link", reason: "bad" }])).toBe("shop.example: blocked; not a link: bad");
  });
});

describe("the label's box from the check", () => {
  it("passes the box on, a little wider", async () => {
    const { verdictFrom } = await import("./label-check");
    expect(verdictFrom(JSON.stringify({ kind: "front_label", shows: "label", box_2d: [100, 50, 800, 950] }))).toEqual({
      ok: true,
      box: { left: 35, top: 85, right: 965, bottom: 815 },
    });
  });
  it("ignores a box that is the whole photo, tiny or not a box", async () => {
    const { boxFrom2d } = await import("./label-check");
    expect(boxFrom2d([0, 0, 1000, 1000])).toBeUndefined();
    expect(boxFrom2d([100, 100, 150, 900])).toBeUndefined();
    // A label beside its gift box, a fifth of the photo wide, is still cut out.
    expect(boxFrom2d([150, 100, 850, 220])).toEqual({ left: 85, top: 135, right: 235, bottom: 865 });
    expect(boxFrom2d([1, 2, 3])).toBeUndefined();
    expect(boxFrom2d("x")).toBeUndefined();
  });
  it("a pass without a box is still a pass", async () => {
    const { verdictFrom } = await import("./label-check");
    expect(verdictFrom(JSON.stringify({ kind: "front_label", shows: "label" }))).toEqual({ ok: true });
  });
});

describe("the AI keeps searching", () => {
  it("tells it to go on by itself when wines are left", async () => {
    const { keepGoing } = await import("./mcp/label-photos");
    expect(keepGoing(0)).toBe("");
    expect(keepGoing(3)).toContain("3 wine(s) are not saved yet");
    expect(keepGoing(3)).toContain("Do not answer or ask the user yet");
  });
  it("says to search again before answering", async () => {
    expect(tellUser("https://x")).toContain("only after searching");
    const { SEARCH_RULES } = await import("./mcp/label-photos");
    expect(SEARCH_RULES).toContain("up to 3 rounds, before you answer or ask the user");
    expect(SEARCH_RULES).toContain("several different sites in one call");
    expect(SEARCH_RULES).toContain("do not send that site again");
  });
});
