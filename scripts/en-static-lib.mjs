// Shared loader: pulls FAQ_DATA, trHash, polishEnglish and verifyTranslation out of index.html (same code the page runs).
import fs from "node:fs";
export const ROOT = new URL("..", import.meta.url);
export const OUT_PATH = new URL("assets/faq-en.json", ROOT);
export function loadTranslationApi() {
  const html = fs.readFileSync(new URL("index.html", ROOT), "utf8");
  const start = html.indexOf("const FAQ_DATA");
  const end = html.indexOf("\n  let uiLang");
  const k = html.indexOf("  const EN_LEFTOVER_FIXES");
  const j = html.indexOf("\n  }\n", html.indexOf("  function polishEnglish(text, src)")) + 4;
  return new Function(`let uiLang = "zh";${html.slice(start, end)}\n${html.slice(k, j)}
  return { FAQ_DATA, trHash, polishEnglish, verifyTranslation };`)();
}
export function readStatic() {
  try { return JSON.parse(fs.readFileSync(OUT_PATH, "utf8")); } catch { return { entries: {}, failed: [] }; }
}
