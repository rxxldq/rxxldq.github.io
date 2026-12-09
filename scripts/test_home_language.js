const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { resolveHomeLanguage } = require("../home-language.js");

const rootPath = path.join(__dirname, "..");
const source = fs.readFileSync(path.join(rootPath, "home-language.js"), "utf8");
const homepage = fs.readFileSync(path.join(rootPath, "index.html"), "utf8");
const chineseControls = homepage.match(/<a\b[^>]*class="work-title"[^>]*>|<button\b[^>]*data-home-lang="zh"[^>]*>/g) || [];
assert.deepEqual(
  chineseControls.map((tag) => /\slang="zh-CN"/.test(tag)),
  [true, true, true],
  "Chinese work-title anchors and language button retain Chinese language metadata"
);
const headScript = homepage.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const languageKey = "rxxldq:home-lang:v1";

function environment({ stored = null, languages, language, storageUnavailable = false, theme = null, large = false } = {}) {
  const values = new Map();
  if (stored !== null) values.set(languageKey, stored);
  if (theme) values.set("rxxldq:theme:v1", theme);
  if (large) values.set("rxxldq:text-size:v1", "large");
  const classes = new Set();
  const root = { dataset: {}, lang: "zh-CN", classList: { add(value) { classes.add(value); } } };
  const buttons = ["zh", "en"].map((value) => ({
    dataset: { homeLang: value },
    attributes: {},
    listeners: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(name, listener) { this.listeners[name] = listener; }
  }));
  const metas = [{ content: "#f8f5ee" }, { content: "#1c1915" }];
  const localStorage = {
    getItem(key) { return values.get(key) || null; },
    setItem(key, value) { values.set(key, value); }
  };
  const context = {
    navigator: { languages, language },
    document: {
      documentElement: root,
      querySelectorAll(selector) {
        if (selector === "[data-home-lang]") return buttons;
        if (selector === 'meta[name="theme-color"]') return metas;
        throw new Error(`Unexpected selector: ${selector}`);
      }
    }
  };
  Object.defineProperty(context, "localStorage", {
    get() {
      if (storageUnavailable) throw new Error("Storage unavailable");
      return localStorage;
    }
  });
  context.window = context;
  return { context, root, buttons, values, classes, metas };
}

const cases = [
  { stored: "en", languages: ["zh-CN"], expected: "en" },
  { stored: "zh", languages: ["en-US"], expected: "zh" },
  { stored: "invalid", languages: ["zh-TW", "en"], expected: "zh" },
  { languages: ["en-US", "zh-CN"], expected: "en" },
  { languages: ["fr"], expected: "en" },
  { languages: [], expected: "en" },
  { languages: undefined, expected: "en" },
  { stored: "ZH", languages: ["fr"], expected: "en" },
  { languages: ["ZH-hk"], expected: "zh" },
  { languages: [null, "zh-CN"], expected: "en" }
];

cases.forEach(({ stored, languages, expected }) => {
  assert.equal(resolveHomeLanguage(stored, languages), expected);
  const env = environment({ stored, languages });
  vm.runInNewContext(headScript, env.context);
  assert.equal(env.root.dataset.homeLang, expected, "head preset agrees with exported resolver");
  assert.equal(env.root.lang, expected === "en" ? "en" : "zh-CN");
});

[
  { language: "zh-CN", expected: "zh" },
  { languages: [], language: "zh-CN", expected: "en" },
  { languages: ["zh-TW"], storageUnavailable: true, expected: "zh" },
  { language: "en-US", storageUnavailable: true, expected: "en" }
].forEach(({ expected, ...options }) => {
  const env = environment(options);
  vm.runInNewContext(headScript, env.context);
  assert.equal(env.root.dataset.homeLang, expected, "navigator fallback works even if storage throws");
  assert.equal(env.root.lang, expected === "en" ? "en" : "zh-CN");
});

function assertSelection(env, language) {
  assert.equal(env.root.dataset.homeLang, language);
  assert.equal(env.root.lang, language === "en" ? "en" : "zh-CN");
  env.buttons.forEach((button) => {
    assert.equal(button.attributes["aria-pressed"], String(button.dataset.homeLang === language));
  });
}

[false, true].forEach((storageUnavailable) => {
  const env = environment({ languages: ["en-US"], storageUnavailable });
  vm.runInNewContext(headScript, env.context);
  vm.runInNewContext(source, env.context);
  assertSelection(env, "en");
  assert.equal(env.values.has(languageKey), false, "automatic selection is not persisted");
  env.buttons[0].listeners.click();
  assertSelection(env, "zh");
  if (!storageUnavailable) {
    assert.equal(env.values.get(languageKey), "zh");
    const reloaded = environment({ stored: env.values.get(languageKey), languages: ["en-US"] });
    vm.runInNewContext(headScript, reloaded.context);
    vm.runInNewContext(source, reloaded.context);
    assertSelection(reloaded, "zh");
  }
  env.buttons[1].listeners.click();
  assertSelection(env, "en");
  if (!storageUnavailable) assert.equal(env.values.get(languageKey), "en");
});

["light", "dark", "auto"].forEach((theme) => {
  const env = environment({ languages: ["zh-CN"], theme, large: true });
  vm.runInNewContext(headScript, env.context);
  assert.equal(env.root.dataset.homeLang, "zh", "theme early return cannot skip language preset");
  assert.equal(env.classes.has("text-large"), true);
  assert.equal(env.root.dataset.theme, theme === "auto" ? undefined : theme);
  if (theme !== "auto") {
    env.metas.forEach((meta) => assert.equal(meta.content, theme === "dark" ? "#1c1915" : "#f8f5ee"));
  }
});

console.log("Home language resolution, head preset, storage fallback, switching, persistence, and theme compatibility tests passed.");
