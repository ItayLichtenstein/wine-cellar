import { getT } from "@/i18n/server";
import { MeaningUnits } from "@/components/meaning-units";

type Route = { route: string; invocations_1d: number | null; cpu_ms_1d: number; invocations_7d: number; cpu_ms_7d: number };
type AiToday = { cellar_name: string; calls: number; changes: number };

/**
 * Server time per route (ADR 0020), collected by usage.yml because Vercel
 * Hobby shows it for 30 minutes only, and today's AI use per cellar.
 */
export async function ServerPanel({ routes, aiToday }: { routes: Route[]; aiToday: AiToday[] }) {
  const a = (await getT()).admin;
  return (
    <>
      <section className="flex flex-col gap-2 lg:col-span-2">
        <h2 className="text-lg font-semibold">{a.serverTitle}</h2>
        <p className="text-xs text-muted">
          <MeaningUnits text={a.serverNote} />
        </p>
        {routes.length === 0 ? (
          <p className="text-sm text-muted">{a.serverEmpty}</p>
        ) : (
          <table className="w-full rounded-xl bg-surface text-sm shadow-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="px-3 py-2 text-start font-normal">{a.serverRoute}</th>
                <th className="px-3 py-2 text-end font-normal">{a.serverDay}</th>
                <th className="px-3 py-2 text-end font-normal">{a.serverWeek}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-muted/15">
              {routes.map((r) => (
                <tr key={r.route}>
                  <td className="break-all px-3 py-2 font-mono text-xs" dir="ltr" style={{ textAlign: "start" }}>
                    {r.route}
                  </td>
                  <Cell ms={r.cpu_ms_1d} n={r.invocations_1d ?? 0} seconds={a.cpuSeconds} calls={a.calls} />
                  <Cell ms={r.cpu_ms_7d} n={r.invocations_7d} seconds={a.cpuSeconds} calls={a.calls} />
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{a.aiTodayTitle}</h2>
        {aiToday.length === 0 ? (
          <p className="text-sm text-muted">{a.aiTodayEmpty}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-muted/15 rounded-xl bg-surface text-sm shadow-sm">
            {aiToday.map((row, i) => (
              <li key={i} className="flex justify-between gap-3 px-3 py-2">
                <span dir="auto">{row.cellar_name}</span>
                <span className="tabular-nums text-muted">{a.aiToday(row.calls, row.changes)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Cell({ ms, n, seconds, calls }: { ms: number; n: number; seconds: (ms: number) => string; calls: (n: number) => string }) {
  return (
    <td className="whitespace-nowrap px-3 py-2 text-end tabular-nums">
      <div>{seconds(ms)}</div>
      <div className="text-xs text-muted">{calls(n)}</div>
    </td>
  );
}
