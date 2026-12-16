// Applies the look saved on this device before the first paint, so the page
// never flashes in the wrong colours. No choice saved = Automatic: the look
// follows the phone (decision 4ב). "dark" is saved when picked, and is the
// absence of data-theme in the CSS.
// A file (not inline) so the page needs no dangerouslySetInnerHTML; the CSP
// allows scripts from 'self'. Kept in sync with ThemePicker (more-sheet.tsx)
// and syncThemeColor (src/lib/theme-color.ts).
(function () {
  var root = document.documentElement;
  // The page's shell is drawn as Hebrew; on the English address (src/lib/site.ts) it starts as English.
  if (["wine-cellar-app-en.vercel.app", "en.localhost"].indexOf(location.hostname) !== -1) {
    root.lang = "en";
    root.dir = "ltr";
  }
  var t = null;
  try {
    t = localStorage.getItem("theme");
  } catch (e) {}
  if (t === "dark") delete root.dataset.theme;
  else root.dataset.theme = t === "light" ? "light" : "system";

  // The browser bar takes the page's background, also when the phone
  // switches between day and night while the app is open.
  function syncColor() {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta && !document.querySelector(".page-dim")) {
      meta.content = getComputedStyle(root).getPropertyValue("--background").trim() || meta.content;
    }
  }
  document.addEventListener("DOMContentLoaded", syncColor);
  try {
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncColor);
  } catch (e) {}
})();
