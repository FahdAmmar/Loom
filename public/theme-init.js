// Applied before React mounts so there's no flash of the wrong theme.
// Kept in sync with useSettingsStore's persisted "loom-settings" key.
(function () {
  try {
    var raw = localStorage.getItem("loom-settings");
    var state = raw ? JSON.parse(raw).state : {};
    var theme = state.theme || "system";
    var isRtl = state.direction === "rtl";
    if (["mint", "violet", "rose"].indexOf(state.accent) !== -1) {
      document.documentElement.dataset.accent = state.accent;
    }
    document.documentElement.dir = isRtl ? "rtl" : "ltr";
    document.documentElement.lang = isRtl ? "ar" : "en";
    var prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    var isDark = theme === "dark" || (theme === "system" && prefersDark);
    document.documentElement.classList.toggle("dark", isDark);
  } catch {
    // If anything goes wrong, fall back to system preference.
    var prefersDarkFallback =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.classList.toggle("dark", prefersDarkFallback);
  }
})();
