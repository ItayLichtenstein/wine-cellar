import { splash } from "@/lib/splash";

/** iPhone launch screens for the installed app (see src/lib/splash.tsx). */
export async function GET(_request: Request, { params }: RouteContext<"/splash/[device]">) {
  return splash((await params).device) ?? new Response(null, { status: 404 });
}
