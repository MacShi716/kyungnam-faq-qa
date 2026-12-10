import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const SETS = ["retrieval-eval.json", "retrieval-eval-final.json"];
const load = (f) => JSON.parse(fs.readFileSync(new URL(`./data/${f}`, import.meta.url), "utf8")).items;
const run = (data) => JSON.parse(execFileSync(process.execPath, ["scripts/eval-retrieval.mjs", `--data=${data}`, "--json"], { encoding: "utf8" }));

test("eval data is well formed, has no personal data and no duplicate questions across sets", () => {
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const ids = new Set([...html.matchAll(/"id":"(F\d\d)"/g)].map((m) => m[1]));
  const seen = new Set();
  for (const f of SETS) {
    const items = load(f);
    assert.ok(items.length >= 250, `${f} has at least 250 items`);
    for (const it of items) {
      assert.ok(typeof it.q === "string" && it.q.trim().length > 0);
      assert.ok(["zh", "ko", "en", "mixed"].includes(it.lang), it.q);
      assert.ok(it.expect === "none" || ids.has(it.expect), `${it.q} -> ${it.expect}`);
      assert.ok(!/@|\d{3}-\d{3,4}-\d{4}|\b\d{8,}\b/.test(it.q), `no emails, phone numbers or student numbers: ${it.q}`);
      assert.ok(!seen.has(it.q), `duplicate question ${it.q}`);
      seen.add(it.q);
    }
    for (const lang of ["zh", "ko", "en"]) {
      assert.ok(items.filter((i) => i.lang === lang && i.expect === "none").length >= 8, `${f}: out-of-scope questions in ${lang}`);
    }
  }
});

test("retrieval quality does not fall below the recorded floor (set 1: tuned on dev; set 2: untouched final set)", () => {
  const floors = {
    "retrieval-eval.json": { top1: 84, top3: 94, direct: 68 },
    "retrieval-eval-final.json": { top1: 78, top3: 92, direct: 56 },
  };
  for (const f of SETS) {
    const r = run(f);
    for (const lang of ["zh", "ko", "en"]) {
      assert.ok(r[lang].top3 >= floors[f].top3 - 4, `${f} ${lang} top3 ${r[lang].top3}`);
      assert.equal(r[lang].falseConfidentOnNone, 0, `${f} ${lang}: no out-of-scope question may get an instant FAQ answer`);
    }
    assert.ok(r.all.top1 >= floors[f].top1, `${f} top1 ${r.all.top1}`);
    assert.ok(r.all.top3 >= floors[f].top3, `${f} top3 ${r.all.top3}`);
    assert.ok(r.all.direct >= floors[f].direct, `${f} direct ${r.all.direct}`);
    assert.ok(r.all.wrongConfident <= 6, `${f} wrong-confident ${r.all.wrongConfident}`);
    assert.ok(r.perQueryMs < 40, `${f} speed ${r.perQueryMs} ms/query`);
  }
});
