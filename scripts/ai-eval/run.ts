// The AI exam (docs/ai-eval.md): a real AI gets each task in scenarios.ts,
// talks to our MCP server in-process (the same tools the user's AI uses),
// and then the cellar itself is checked. Each task runs several times from
// a clean cellar, because an AI does not answer the same way every time:
// a task passes only when every run passes (pass^k).
//
// Local only: it signs in as the local test user new@example.com and empties
// its cellar. Gemini's free tier may use what it is sent, so it only ever
// sees this made-up cellar.
//
//   npx jiti scripts/ai-eval/run.ts                 all tasks, 3 runs each (needs GEMINI_API_KEY in .env.local)
//   npx jiti scripts/ai-eval/run.ts --runs 5 --only add-two
//   npx jiti scripts/ai-eval/run.ts --self-test     no AI: checks the checks (reference passes, doing nothing fails)

import { readFileSync, writeFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createClient } from "@supabase/supabase-js";
import { buildMcpServer } from "../../src/lib/mcp/server";
import type { Db } from "../../src/lib/fridges";
import { FIXTURE, SCENARIOS, type Check, type Scenario } from "./scenarios";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split("\n")
    .map((l) => l.match(/^([A-Z_]+)=(.*)$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => [m[1], m[2].replace(/^"|"$/g, "")]),
);
const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(SUPABASE_URL ?? "")) {
  console.error("Local Supabase only (it empties the test user's cellar).");
  process.exit(1);
}
const args = process.argv.slice(2);
const opt = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const RUNS = Number(opt("--runs") ?? 3);
const ONLY = opt("--only");
const SELF_TEST = args.includes("--self-test");
const MODEL = env.GEMINI_MODEL || "gemini-flash-latest";
const SITE = "http://localhost:3000";

/** Signs in as the local test user and empties its cellar, then adds the fixture with the tools themselves. */
async function freshCellar(s: Scenario): Promise<{ db: Db; cellarId: string; client: Client }> {
  const db = createClient(SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } }) as unknown as Db;
  const { error } = await db.auth.signInWithPassword({ email: "new@example.com", password: "local-dev-password" });
  if (error) throw new Error("sign-in failed (is `supabase start` running and seeded?)");
  await db.rpc("leave_cellar");
  const { data: cellarId } = await db.rpc("my_cellar_id");
  if (!cellarId) throw new Error("no cellar");
  for (const table of ["wines", "fridges", "wishlist_items", "tastings", "drafts"] as const) await db.from(table).delete().eq("cellar_id", cellarId);
  const server = buildMcpServer({ db, cellarId, siteUrl: SITE, canEdit: true });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "ai-eval", version: "1" });
  await Promise.all([server.connect(a), client.connect(b)]);
  await client.callTool({ name: "suggest_bottles", arguments: { bottles: FIXTURE } });
  await s.setup?.(client);
  return { db, cellarId, client };
}

type Part = { text?: string; functionCall?: { name: string; args: Record<string, unknown> }; functionResponse?: unknown; inlineData?: { mimeType: string; data: string } };
type Content = { role: "user" | "model"; parts: Part[] };

/**
 * One request to Gemini. A busy model (503) or the free tier's per-minute
 * quota (429) is a reason to wait, not a failed task: wait as long as Gemini
 * asks (or 15s, 30s, 60s...) and try again, up to 6 times.
 */
async function askGemini(body: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body,
    });
    if (res.ok) return res;
    const text = await res.text();
    if ((res.status !== 429 && res.status !== 503) || attempt >= 5) {
      throw new Error(`Gemini ${res.status}: ${text.slice(0, 1500)}`);
    }
    const asked = /"retryDelay":\s*"(\d+(?:\.\d+)?)s"/.exec(text);
    const seconds = asked ? Number(asked[1]) + 1 : 15 * 2 ** attempt;
    console.log(`   (Gemini ${res.status}, waiting ${Math.round(seconds)}s)`);
    await new Promise((r) => setTimeout(r, seconds * 1000));
  }
}

/** One conversation with Gemini: the task, then tool calls until it answers in words (at most 12 rounds). */
async function talk(client: Client, prompt: string): Promise<{ reply: string; calls: string[] }> {
  const { tools } = await client.listTools();
  const declarations = tools.map((t) => {
    const schema = { ...(t.inputSchema as Record<string, unknown>) };
    delete schema.$schema;
    return { name: t.name, description: t.description, parametersJsonSchema: schema };
  });
  const contents: Content[] = [{ role: "user", parts: [{ text: prompt }] }];
  const calls: string[] = [];
  for (let round = 0; round < 12; round++) {
    const res = await askGemini(JSON.stringify({
      systemInstruction: { parts: [{ text: client.getInstructions() ?? "" }] },
      contents,
      tools: [{ functionDeclarations: declarations }],
    }));
    const parts: Part[] = (await res.json()).candidates?.[0]?.content?.parts ?? [];
    contents.push({ role: "model", parts });
    const asked = parts.filter((p) => p.functionCall);
    if (asked.length === 0) return { reply: parts.map((p) => p.text ?? "").join(""), calls };
    const answers: Part[] = [];
    const images: Part[] = [];
    for (const p of asked) {
      const { name, args } = p.functionCall!;
      calls.push(name);
      const r = await client.callTool({ name, arguments: args });
      const content = r.content as { type: string; text?: string; data?: string; mimeType?: string }[];
      const text = content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
      answers.push({ functionResponse: { name, response: { content: text, isError: !!r.isError } } });
      for (const c of content) if (c.type === "image" && c.data) images.push({ inlineData: { mimeType: c.mimeType ?? "image/jpeg", data: c.data } });
    }
    contents.push({ role: "user", parts: [...answers, ...images] });
  }
  return { reply: "(no answer after 12 rounds)", calls };
}

async function selfTest(s: Scenario): Promise<string> {
  const lines: string[] = [];
  if (s.reference) {
    const { db, cellarId, client } = await freshCellar(s);
    await s.reference(client);
    const c = await s.check(db, cellarId, "");
    lines.push(`  done right   → ${c.pass ? "pass" : "FAIL (the check or the reference is wrong)"}: ${c.detail}`);
  }
  const { db, cellarId } = await freshCellar(s);
  const nothing = await s.check(db, cellarId, s.readOnly ? "Tignanello" : "");
  const want = !!s.readOnly;
  lines.push(`  nothing done → ${nothing.pass === want ? "ok" : "WRONG"} (${nothing.pass ? "pass" : "fail"}, want ${want ? "pass" : "fail"}): ${nothing.detail}`);
  return lines.join("\n");
}

const chosen = SCENARIOS.filter((s) => !ONLY || s.id === ONLY);
if (SELF_TEST) {
  for (const s of chosen) console.log(`${s.id}\n${await selfTest(s)}`);
  process.exit(0);
}
if (!env.GEMINI_API_KEY) {
  console.error("Add GEMINI_API_KEY=... to .env.local (https://aistudio.google.com/apikey), or run --self-test.");
  process.exit(1);
}

const report: { id: string; runs: (Check & { calls: string[]; reply: string })[] }[] = [];
for (const s of chosen) {
  const runs: (Check & { calls: string[]; reply: string })[] = [];
  for (let i = 0; i < RUNS; i++) {
    const { db, cellarId, client } = await freshCellar(s);
    try {
      const { reply, calls } = await talk(client, s.prompt);
      runs.push({ ...(await s.check(db, cellarId, reply)), calls, reply });
    } catch (e) {
      runs.push({ pass: false, detail: `error: ${(e as Error).message}`, calls: [], reply: "" });
    }
  }
  const passed = runs.filter((r) => r.pass).length;
  console.log(`${passed === RUNS ? "PASS" : "FAIL"} ${s.id}: ${passed}/${RUNS}`);
  for (const r of runs.filter((r) => !r.pass)) console.log(`   ✗ ${r.detail}\n     tools: ${r.calls.join(", ") || "none"}\n     reply: ${r.reply.slice(0, 200).replace(/\n/g, " ")}`);
  report.push({ id: s.id, runs });
}
const all = report.filter((r) => r.runs.every((x) => x.pass)).length;
console.log(`\n${MODEL}: ${all}/${report.length} tasks passed every run (pass^${RUNS})`);
writeFileSync(`ai-eval-${MODEL}.json`, JSON.stringify(report, null, 2));
