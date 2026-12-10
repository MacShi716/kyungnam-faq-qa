import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { SOURCE_MIN, isSmallTalk, relevantSources } from "../lib/ai-sources.mjs";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const lib = fs.readFileSync(new URL("../lib/ai-sources.mjs", import.meta.url), "utf8");

test("identity and small talk get no FAQ sources", () => {
  for (const q of ["你是谁？是什么模型？", "你好", "谢谢！", "Who are you?", "which model are you", "너는 누구야?", "안녕하세요", "무슨 모델이야?"]) {
    assert.equal(isSmallTalk(q), true, q);
  }
  for (const q of ["宿舍中途退宿能退钱吗", "휴학 신청은 언제 해요?", "图书馆周末开门吗", "How do I extend my visa?", "你好，宿舍怎么申请"]) {
    assert.equal(isSmallTalk(q), false, q);
  }
});

test("only clearly relevant sources are kept (real scores from live FAQ ranking)", () => {
  // 你是谁？是什么模型？ -> F23 0.43 ... ; 二手自行车 -> F41 0.66, F85 0.42
  assert.deepEqual(relevantSources([{ id: "F23", score: 0.43 }, { id: "F01", score: 0.33 }]), []);
  assert.deepEqual(relevantSources([{ id: "F41", score: 0.66 }, { id: "F85", score: 0.42 }]), []);
  // 宿舍中途退宿能退钱吗 -> F31 1.86, F07 1.40, F32 0.68, F71 0.62
  assert.deepEqual(relevantSources([{ id: "F31", score: 1.86 }, { id: "F07", score: 1.4 }, { id: "F32", score: 0.68 }, { id: "F71", score: 0.62 }]).map((c) => c.id), ["F31", "F07"]);
  // never more than 3, and drops items under 60% of the best
  const many = [2.0, 1.35, 1.28, 1.25, 1.23].map((score, i) => ({ id: "F0" + i, score }));
  assert.equal(relevantSources(many).length, 3);
  assert.deepEqual(relevantSources([{ id: "A", score: 2.0 }, { id: "B", score: 0.9 }]).map((c) => c.id), ["A"]);
  // 宿舍可以养猫吗 -> F07 1.67 vs hall-location FAQs 0.86: only F07
  assert.deepEqual(relevantSources([{ id: "F07", score: 1.67 }, { id: "F71", score: 0.86 }, { id: "F72", score: 0.86 }]).map((c) => c.id), ["F07"]);
  assert.ok(SOURCE_MIN >= 0.8);
});

test("index.html inlines the same source-filter code and uses it", () => {
  assert.ok(html.includes(lib.replace(/export /g, "")), "index.html copy of lib/ai-sources.mjs is out of sync");
  assert.match(html, /if \(isSmallTalk\(item\.question\)\) return;\n\s*const shown = isUncoveredExistence\(item\.question\) \? \[\] : relevantSources\(ctx, SOURCE_MIN\);/);
  assert.equal(html.includes("ctx.filter((c) => (c.score == null ? 0 : c.score) >= SEARCH_SHOW_MIN)"), false);
});

test("Enter in the FAQ search box clears it and hides stale results", () => {
  assert.match(html, /function clearFaqSearch\(\) \{[\s\S]{0,300}input\.value = "";[\s\S]{0,200}panel\.hidden = true;/);
  const handler = html.slice(html.indexOf('input.addEventListener("keydown", (e) => {\n      if (e.key === "Enter")'));
  assert.match(handler.slice(0, 1200), /submitAsk\(q\);\n\s*clearFaqSearch\(\);\n\s*return;/);
  assert.match(handler.slice(0, 1200), /else submitAsk\(q\);\n\s*clearFaqSearch\(\);/);
});

test("search row and header controls wrap on narrow phones", () => {
  assert.match(html, /\.faq-search-row \{\n  display: flex;\n  flex-wrap: wrap;/);
  assert.match(html, /\.faq-search-input \{\n  flex: 1 1 180px;\n  min-width: 0;/);
  assert.match(html, /\.top-controls \{ flex-wrap: wrap; max-width: 100%; \}/);
});
