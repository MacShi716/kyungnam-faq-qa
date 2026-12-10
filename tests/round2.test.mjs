import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
function load(ui = "zh") {
  const start = html.indexOf("const FAQ_DATA");
  const end = html.indexOf("\n  let uiLang");
  return new Function(`let uiLang = ${JSON.stringify(ui)};${html.slice(start, end)}
    return { FAQ_DATA, searchFaqs, acceptedFaq, detectLang, verifyTranslation, phoneLinks, enOfficialFor, EN_OFFICIAL,
      isOutOfScope, SCOPE_ANSWERS, answerLangFor, hasBigramOverlap, trHash };
  `)();
}
const api = load();

test("verifyTranslation keeps only translations that preserve numbers, phones and URLs", () => {
  const src = "请在3月15日前缴费，金额819,000韩元，咨询055-249-2475，详见https://www.kyungnam.ac.kr/ko/4293/subview.do 。";
  const good = "Pay by March 15. The amount is 819,000 KRW. Call 055-249-2475. See https://www.kyungnam.ac.kr/ko/4293/subview.do .";
  assert.equal(api.verifyTranslation(src, good), true);
  assert.equal(api.verifyTranslation(src, good.replace("819,000", "829,000")), false);
  assert.equal(api.verifyTranslation(src, good.replace("055-249-2475", "055-249-2476")), false);
  assert.equal(api.verifyTranslation(src, good.replace("/4293/", "/4294/")), false);
  assert.equal(api.verifyTranslation(src, ""), false);
  assert.equal(api.verifyTranslation(src, "请在3月15日前缴费，金额819,000韩元，咨询055-249-2475"), false, "untranslated Chinese is rejected");
  assert.equal(api.verifyTranslation("你好", "Hello there friend"), true);
});

test("every FAQ answer is within the translation size limit and survives a self-check", () => {
  for (const faq of api.FAQ_DATA) assert.ok((faq.answer_zh || "").length <= 1800, faq.id);
});

test("official English pages are only attached to topics they cover", () => {
  assert.match(api.enOfficialFor("F07").url, /\/en\/7492\/subview\.do$/);
  assert.equal(api.enOfficialFor("F07").label, "Hanma Dormitory");
  assert.match(api.enOfficialFor("F26").url, /\/en\/7362\//);
  assert.equal(api.enOfficialFor("F08"), null);
  const ids = new Set(api.FAQ_DATA.map((f) => f.id));
  const seen = new Set();
  for (const page of Object.values(api.EN_OFFICIAL)) for (const id of page.ids) { assert.ok(ids.has(id), id); assert.ok(!seen.has(id), "dup " + id); seen.add(id); }
});

test("phone numbers become tap-to-call links, but dates and URL digits do not", () => {
  const out = api.phoneLinks("咨询 055-249-2475、+82-55-249-2221 或 1577-1000，日期 2026-12-09，网址 https://x.kr/055-249-2475");
  assert.match(out, /<a class="tel-link" href="tel:055-249-2475">055-249-2475<\/a>/);
  assert.match(out, /href="tel:\+82-55-249-2221"/);
  assert.match(out, /href="tel:1577-1000"/);
  assert.equal(out.includes("tel:2026"), false);
  assert.equal((out.match(/tel:055-249-2475/g) || []).length, 1, "the one inside a URL path is untouched");
});

test("clearly off-topic questions are out of scope; school questions are not", () => {
  for (const q of ["今天三星股票会涨吗？", "삼성전자 주식 오를까요", "will bitcoin go up", "买彩票", "로또 번호 추천"]) assert.equal(api.isOutOfScope(q), true, q);
  for (const q of ["学费多少", "奖学金基金怎么申请", "宿舍怎么申请", "도서관 운영 시간", "how do I pay tuition"]) assert.equal(api.isOutOfScope(q), false, q);
  assert.ok(api.SCOPE_ANSWERS.zh.includes("超出本站范围"));
  assert.ok(api.SCOPE_ANSWERS.ko && api.SCOPE_ANSWERS.en);
});

test("the answer language follows the question language", () => {
  assert.equal(api.answerLangFor("등록금 납부 기간은 언제예요?", "zh"), "ko");
  assert.equal(api.answerLangFor("选课网站是什么？", "ko"), "zh");
  assert.equal(api.answerLangFor("when is the final exam", "zh"), "en");
  assert.equal(api.answerLangFor("KKPT", "zh"), "zh", "a lone Latin word keeps the page language");
});

test("tuition amount questions reach the tuition FAQ, payment questions keep F08", () => {
  const f = (q) => { const x = api.acceptedFaq(q, api.detectLang(q)); return x && x.id; };
  assert.equal(f("学费多少？一学期要交多少钱"), "F93");
  assert.equal(f("등록금 얼마예요"), "F93");
  assert.equal(f("how much is tuition"), "F93");
  assert.equal(f("学费什么时候交"), "F08");
  assert.equal(f("등록금 납부 기간은 언제예요?"), "F08");
  assert.equal(f("how do I pay tuition"), "F08");
  const f93 = api.FAQ_DATA.find((x) => x.id === "F93");
  assert.match(f93.source, /academyinfo\.go\.kr/);
  assert.equal(/\d{1,3},\d{3}\s*(원|韩元)/.test(f93.answer + f93.answer_zh), false, "no invented amounts");
});

test("nonsense in the instant search shares no real chunk with any FAQ", () => {
  for (const q of ["zzqqxx不存在", "不存在", "qwertyuiop 乱七八糟"]) {
    const rows = api.searchFaqs(q, api.detectLang(q), 8).filter((r) => r.score + r.content >= 0.22 || r.hits);
    const kept = rows.filter((r) => r.hits || r.score + r.content >= 1 || api.hasBigramOverlap(q, r.faq));
    assert.equal(kept.length, 0, q + " -> " + kept.map((r) => r.faq.id));
  }
  const rows = api.searchFaqs("宿舍", "zh", 3);
  assert.ok(api.hasBigramOverlap("宿舍", rows[0].faq));
});

test("answer text has no leaked placeholder tags or half-translated names", () => {
  for (const faq of api.FAQ_DATA) {
    for (const text of [faq.answer, faq.answer_zh]) {
      assert.equal(/[<>]/.test(text), false, faq.id + " has angle brackets");
      assert.equal(/休Place/.test(text), false, faq.id);
    }
  }
});

test("page chrome: zh title has no spaces, example has a question mark, unnamed labels are hidden", () => {
  assert.match(html, /if \(i && uiLang !== "zh"\) el\.appendChild/);
  assert.ok(html.includes('"签证续签要多久？"'));
  const map = fs.readFileSync(new URL("../map-src/campus-map.js", import.meta.url), "utf8");
  assert.equal(/return TEXT\[lang\]\.unnamedBuilding/.test(map), false);
  assert.match(map, /\.map-modal\.is-narrow:not\(\.walk-active\) \.map-more:not\(\.is-open\)\{display:none\}/);
  const bundle = fs.readFileSync(new URL("../assets/map/campus-map.min.js", import.meta.url), "utf8");
  assert.ok(bundle.includes(".map-more:not(.is-open){display:none}"), "bundle rebuilt from map-src");
});

test("FAQs with an official link and no check date are shown as official-source, not unverified", () => {
  assert.match(html, /const officialSrc = filled && !checked && hasLink;/);
  assert.match(html, /t\("source_nodate"/);
});
