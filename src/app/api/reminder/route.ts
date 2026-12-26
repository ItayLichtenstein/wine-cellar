import type { NextRequest } from "next/server";
import { getT } from "@/i18n/server";
import { calendarFile, parseStamp } from "@/lib/reminder";
import { createClient } from "@/lib/supabase/server";

/**
 * "No time now" as a calendar file (Apple's calendar and others). A real
 * address and not a file made in the page: Safari on an iPhone opens the
 * "add to calendar" screen only for a response of this type.
 */
export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims) return new Response(null, { status: 401 });
  const now = new Date();
  const at = parseStamp(req.nextUrl.searchParams.get("at"), now);
  if (!at) return new Response(null, { status: 400 });
  const r = (await getT()).reminder;
  const home = `${req.nextUrl.protocol}//${req.headers.get("host") ?? req.nextUrl.host}/`;
  return new Response(calendarFile(at, r.eventTitle, `${r.eventText}\n${home}`, now), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="wine-cellar.ics"',
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
