(() => {
  const resolveHomeLanguage = (stored, languages) => {
    if (stored === "zh" || stored === "en") return stored;
    const first = languages && languages[0];
    return typeof first === "string" && /^zh/i.test(first) ? "zh" : "en";
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { resolveHomeLanguage };
  }
  if (typeof document === "undefined") return;

  const languageKey = "rxxldq:home-lang:v1";
  const root = document.documentElement;
  const buttons = Array.from(document.querySelectorAll("[data-home-lang]"));
  const safeWrite = (key, value) => {
    try { window.localStorage.setItem(key, value); } catch (_) {}
  };
  const applyLanguage = (language) => {
    root.dataset.homeLang = language;
    root.lang = language === "en" ? "en" : "zh-CN";
    buttons.forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.homeLang === language));
    });
  };

  buttons.forEach((button) => button.addEventListener("click", () => {
    const language = resolveHomeLanguage(button.dataset.homeLang);
    applyLanguage(language);
    safeWrite(languageKey, language);
  }));
  applyLanguage(resolveHomeLanguage(root.dataset.homeLang));
})();
