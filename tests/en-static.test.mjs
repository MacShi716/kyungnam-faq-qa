// Pre-translated English answers (assets/faq-en.json): every FAQ must have a current, verified translation or be
// listed in `failed`. A changed Chinese answer makes its entry stale; regenerate with `node scripts/pretranslate-en.mjs --stale`.
import assert from "node:assert/strict";
import test from "node:test";
import { loadTranslationApi, readStatic } from "../scripts/en-static-lib.mjs";

const { FAQ_DATA, trHash, verifyTranslation } = loadTranslationApi();
const stat = readStatic();

test("static English file covers every FAQ with a current hash", () => {
  const failed = new Set(stat.failed || []);
  const stale = [];
  const missing = [];
  for (const faq of FAQ_DATA) {
    const src = String(faq.answer_zh || "").trim();
    if (!src) continue;
    const e = stat.entries[faq.id];
    if (!e) { if (!failed.has(faq.id)) missing.push(faq.id); continue; }
    if (e.h !== trHash(src)) stale.push(faq.id);
  }
  assert.deepEqual(stale, [], `stale translations (Chinese answer changed): ${stale.join(", ")}; run node scripts/pretranslate-en.mjs --stale`);
  assert.deepEqual(missing, [], `FAQs with no translation and not listed as failed: ${missing.join(", ")}`);
});

test("every static translation passes the number/phone/link check", () => {
  const byId = new Map(FAQ_DATA.map((f) => [f.id, f]));
  const bad = Object.entries(stat.entries)
    .filter(([id, e]) => !byId.has(id) || !verifyTranslation(String(byId.get(id).answer_zh || "").trim(), e.text))
    .map(([id]) => id);
  assert.deepEqual(bad, []);
});

test("failed entries have no English text (they stay Chinese on the page)", () => {
  for (const id of stat.failed || []) assert.equal(stat.entries[id], undefined, id);
});

test("page loads the static file and keeps the machine-translation note and original toggle", async () => {
  const fs = await import("node:fs");
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /fetch\("assets\/faq-en\.json"/);
  assert.match(html, /e\.h === trHash\(src\)/);
  assert.match(html, /"tr_note": "Machine-translated/);
  assert.match(html, /tr_show_orig/);
  assert.doesNotMatch(html, /localStorage\.clear\(\)/);
});
