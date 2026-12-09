/** Tool calls in a JSON-RPC message or batch (initialize and tools/list are not counted). */
export function countToolCalls(body: unknown): number {
  const list = Array.isArray(body) ? body : [body];
  return list.filter((m) => (m as { method?: unknown } | null)?.method === "tools/call").length;
}
