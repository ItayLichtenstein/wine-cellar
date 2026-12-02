// undo_changes: the AI takes back its own changes, like the undo button on
// the site's AI page (the same database function, undo_ai_change). Only
// changes the AI made by itself (edit mode) in the last 30 days; drafts
// waiting for approval were never applied, so there is nothing to undo.
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Db } from "../fridges";
import { describeChange } from "./format";

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });

export function registerUndoTool(server: McpServer, { db, cellarId, siteUrl, canEdit }: { db: Db; cellarId: string; siteUrl: string; canEdit: boolean }) {
  server.registerTool(
    "undo_changes",
    {
      title: "Undo your changes",
      description:
        "Takes back changes you made in the cellar (a bottle marked as drunk by mistake, a wrong move, bottles added twice…), exactly like the undo button on the site's AI page. " +
        "Call it first without ids: it lists your recent changes, newest first, each with its id. Then call it again with the ids of the ones the user wants undone " +
        "(if it is obvious, e.g. \"undo that\" right after a change, undo that one without asking again). Never re-create or re-add things instead of undoing them.",
      inputSchema: {
        ids: z.array(z.string().uuid()).max(20).optional().describe("Changes to undo, from the list this tool returns. Leave out to see the list."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ ids }) => {
      if (!canEdit) {
        return text(
          `Nothing to undo: the user set you to suggest only, so you changed nothing yourself. Your suggestions wait for their approval at ${siteUrl}/ai, where they can also reject them.`,
        );
      }
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const { data, error } = await db
        .from("drafts")
        .select("id, kind, payload, undo, decided_at")
        .eq("cellar_id", cellarId)
        .eq("applied_by_ai", true)
        .is("undone_at", null)
        .gte("decided_at", since)
        .order("decided_at", { ascending: false })
        .limit(20);
      if (error) return text("Could not load the changes. Tell the user to try again, or to undo on the site's AI page.");
      const changes = data ?? [];

      if (!ids?.length) {
        if (changes.length === 0) return text("No changes of yours from the last 30 days are left to undo.");
        return text(
          ["Your changes, newest first (id: what). Ask which to undo unless it is obvious:", ...changes.map((c) => `${c.id}: ${describeChange(c.kind, c.payload, c.decided_at)}`)].join("\n"),
        );
      }

      const lines: string[] = [];
      for (const id of ids) {
        const c = changes.find((x) => x.id === id);
        if (!c) {
          lines.push(`${id}: NOT undone – no such change of yours (or it was already undone).`);
          continue;
        }
        const what = describeChange(c.kind, c.payload, c.decided_at);
        const { error: undoError } = await db.rpc("undo_ai_change", { p_draft_id: id });
        lines.push(undoError ? `${what}: NOT undone – the cellar changed since (e.g. the bottle was moved or drunk again).` : `${what}: undone.`);
      }
      const failed = lines.some((l) => l.includes("NOT"));
      return text([...lines, failed ? `Tell the user which ones could not be undone; they can fix them on the site.` : "Tell the user it is back as it was."].join("\n"));
    },
  );
}
