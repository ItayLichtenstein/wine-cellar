// The server's own look at a label photo an AI found, before it is saved:
// is it really this wine's front label? The user's AI may not look (or may
// not even see tool images), so a logo, a back label, a phone or another
// wine was saved before. Gemini (our own key, free tier) answers here, the
// same for every AI the user connects. Without a key there is no check.

import sharp from "sharp";

export type WineName = { winery: string; name: string };
export type Verdict = { ok: true } | { ok: false; reason: string };

const MODEL = process.env.LABEL_CHECK_MODEL || "gemini-flash-lite-latest";
const KINDS = ["front_label", "other_wine", "back_label", "not_a_label"] as const;
type Kind = (typeof KINDS)[number];

/** What the model is asked: one kind and a few words on what the photo shows. */
export function checkPrompt(wine: WineName): string {
  return (
    `This photo should show the front label of the wine "${wine.name}" by "${wine.winery}". ` +
    "Answer with kind: front_label if the front label of this wine is clearly visible and readable (any vintage is fine; a whole bottle is fine if its label is readable); " +
    "other_wine if it is a front label but of another wine or another winery; back_label if it is the back label (mostly small text); " +
    "not_a_label for anything else (a logo or emblem alone, a capsule, bare glass, a box, a person, a phone, a screenshot, a banner, several different wines). " +
    "In shows, say in a few English words what the photo shows."
  );
}

/** The model's answer as a verdict; an answer that cannot be read is not a pass. */
export function verdictFrom(raw: string): Verdict {
  let kind: Kind | undefined;
  let shows = "";
  try {
    const parsed = JSON.parse(raw) as { kind?: string; shows?: string };
    kind = KINDS.find((k) => k === parsed.kind);
    shows = typeof parsed.shows === "string" ? parsed.shows.slice(0, 120) : "";
  } catch {
    kind = undefined;
  }
  const seen = shows ? ` (it shows: ${shows})` : "";
  switch (kind) {
    case "front_label":
      return { ok: true };
    case "other_wine":
      return { ok: false, reason: `the photo is of another wine${seen}: find a photo of this wine` };
    case "back_label":
      return { ok: false, reason: `the photo is the back label${seen}: find a photo of the front label` };
    case "not_a_label":
      return { ok: false, reason: `the photo is not a wine label${seen}: find a photo of the bottle's front label` };
    default:
      return { ok: false, reason: "the photo could not be checked: try again in a minute" };
  }
}

/** Asks Gemini whether the photo (the cut label, as it will be saved) is this wine's front label. */
export async function checkLabel(webp: Buffer, wine: WineName): Promise<Verdict> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    // Visible in the server logs, so a missing key is noticed.
    console.warn("label check off: GEMINI_API_KEY is not set");
    return { ok: true };
  }
  const jpeg = (await sharp(webp).resize({ width: 768, height: 768, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer()).toString("base64");
  const body = JSON.stringify({
    contents: [{ role: "user", parts: [{ inlineData: { mimeType: "image/jpeg", data: jpeg } }, { text: checkPrompt(wine) }] }],
    generationConfig: {
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: { kind: { type: "STRING", enum: [...KINDS] }, shows: { type: "STRING" } },
        required: ["kind", "shows"],
      },
    },
  });
  // The free tier allows a few requests a minute: when Gemini is busy or the
  // quota is used up, wait a little and try again (at most 3 tries).
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body,
        signal: AbortSignal.timeout(20_000),
      });
      if (res.ok) {
        const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        return verdictFrom(data.candidates?.[0]?.content?.parts?.[0]?.text ?? "");
      }
      if (res.status !== 429 && res.status !== 503) break;
      const asked = /"retryDelay":\s*"(\d+(?:\.\d+)?)s"/.exec(await res.text());
      await new Promise((r) => setTimeout(r, Math.min(asked ? Number(asked[1]) + 1 : 5 * (attempt + 1), 15) * 1000));
    } catch {
      // A timeout or a network error: try again.
    }
  }
  return { ok: false, reason: "the photo could not be checked right now: try again in a minute" };
}
