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
    expect(t).toContain("searching again may help");
    expect(t).toContain("searching again will not help");
    expect(t).toContain("https://app.example/labels");
    expect(t).toContain("Never the technical side");
  });
});
