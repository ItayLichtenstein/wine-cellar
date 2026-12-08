/** While a page loads: the app icon, as on the launch screen, so a slow start does not look broken. One look on every page. */
export function PageLoading({ text }: { text: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 py-24" role="status">
      {/* A small icon drawn by our own route, no need for next/image. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/pwa-icon/192" alt="" width={72} height={72} className="rounded-2xl motion-safe:animate-pulse" />
      <p className="text-sm text-muted">{text}</p>
    </div>
  );
}
