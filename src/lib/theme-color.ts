/**
 * The browser bar (and Android's status bar) takes the page's own
 * background, whichever look is showing: dark, light, or the phone's.
 * Not while a sheet dims the page: PageDim sets it then, and calls this
 * again when the last sheet closes.
 */
export function pageColor(): string {
  return getComputedStyle(document.documentElement).getPropertyValue("--background").trim() || "#2a0b12";
}

export function syncThemeColor(): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta && !document.querySelector(".page-dim")) meta.content = pageColor();
}
