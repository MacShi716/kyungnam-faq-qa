#!/usr/bin/env node
// Pre-translate every FAQ answer_zh to English with the site's own free relay (mode "translate"),
// polish it with the page's polishEnglish and keep it only if the page's verifyTranslation passes.
// Output: assets/faq-en.json  { version, generated, entries: { F01: { h, text } }, failed: [ids] }
// Usage: node scripts/pretranslate-en.mjs [--only=F01,F02] [--stale]   (--stale = only missing/outdated)
import fs from "node:fs";
import { loadTranslationApi, OUT_PATH, readStatic } from "./en-static-lib.mjs";

const ENDPOINT = "https://kyungnam-faq-zhipu-relay.vercel.app/api/ask";
const arg = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || "").split("=")[1];
const only = arg("only") ? new Set(arg("only").split(",")) : null;
const staleOnly = process.argv.includes("--stale");
const api = loadTranslationApi();
const prev = readStatic();
const out = { version: 1, generated: new Date().toISOString().slice(0, 10), entries: { ...(prev.entries || {}) }, failed: [] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function translate(src) {
  const r = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://macshi716.github.io" },
    body: JSON.stringify({ mode: "translate", lang: "en", text: src, stream: true }),
    signal: AbortSignal.timeout(60000),
  });
  if (!r.ok) throw new Error("http " + r.status);
  let text = "";
  for (const line of (await r.text()).split("\n")) {
    if (!line.trim()) continue;
    let m; try { m = JSON.parse(line); } catch { continue; }
    if (typeof m.d === "string") text += m.d;
    else if (m.error) throw new Error(m.error);
  }
  return text.trim();
}

const todo = api.FAQ_DATA.filter((f) => {
  if (only && !only.has(f.id)) return false;
  const src = String(f.answer_zh || "").trim();
  if (!src) return false;
  if (staleOnly) { const e = out.entries[f.id]; return !e || e.h !== api.trHash(src); }
  return true;
});
for (const id of Object.keys(out.entries)) if (!api.FAQ_DATA.some((f) => f.id === id)) delete out.entries[id];
console.log(`translating ${todo.length} entries`);
for (const faq of todo) {
  const src = String(faq.answer_zh).trim();
  let ok = "";
  for (let attempt = 0; attempt < 3 && !ok; attempt++) {
    try {
      const raw = api.polishEnglish(await translate(src), src);
      if (api.verifyTranslation(src, raw)) ok = raw;
      else console.log(`  ${faq.id} attempt ${attempt + 1}: failed check`);
    } catch (e) { console.log(`  ${faq.id} attempt ${attempt + 1}: ${e.message}`); await sleep(5000); }
    await sleep(2200);
  }
  if (ok) { out.entries[faq.id] = { h: api.trHash(src), text: ok }; console.log(`ok ${faq.id}`); }
  else { delete out.entries[faq.id]; console.log(`FAIL ${faq.id}`); }
}
out.failed = api.FAQ_DATA.filter((f) => (f.answer_zh || "").trim() && !out.entries[f.id]).map((f) => f.id);
const sorted = {};
for (const id of Object.keys(out.entries).sort()) sorted[id] = out.entries[id];
out.entries = sorted;
fs.writeFileSync(OUT_PATH, JSON.stringify(out, null, 1) + "\n");
console.log(`wrote ${Object.keys(out.entries).length} entries; failed: ${out.failed.join(", ") || "none"}`);
