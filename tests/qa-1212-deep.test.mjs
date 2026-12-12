// Regressions for the 2026-12-12 deep QA report (个人网站bot): follow-ups, uncovered topics, typos, badges, map.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { formatUserMessage, systemPrompt, stripFaqIds as relayStrip, STREAM_FIRST_MS_PRIMARY } from "../relay-vercel/lib/relay.mjs";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("const FAQ_DATA");
const end = html.indexOf("\n  let uiLang");
const api = new Function("let uiLang = \"zh\";" + html.slice(start, end) +
  "; return { searchFaqs, acceptedFaq, detectLang, isOutOfScope, isConfidentMatch, uncoveredTopics, groundAiAnswer, stripFaqIds };")();
const acc = (q) => { const f = api.acceptedFaq(q, api.detectLang(q)); return f ? f.id : null; };
const en = JSON.parse(fs.readFileSync(new URL("../assets/faq-en.json", import.meta.url), "utf8"));
const mapSrc = fs.readFileSync(new URL("../map-src/campus-map.js", import.meta.url), "utf8");

test("R1/B5: English dorm answers: no raw [open enrollment] tag, one dorm name (Hanma Dormitory)", () => {
  const all = JSON.stringify(en);
  assert.ok(!/\[open enrollment\]/i.test(all));
  assert.ok(!/Haneul/.test(all));
  assert.ok(!/Hanma (Life|Living) (Hall|Dormitory|Quarters)/.test(all));
  assert.match(en.entries.F07.text, /rolling admission/);
});

test("R2: English double typos still find the library hours FAQ", () => {
  for (const q of ["libary closeing time", "libary hours", "library closing time", "libray opning hours"]) assert.equal(acc(q), "F26", q);
});

test("B6: transcript maps to the certificate FAQ, transcript of grades stays with grades", () => {
  assert.equal(acc("How do I get a transcript?"), "F22");
  assert.equal(acc("Where can I get a transcript or enrollment certificate?"), "F22");
  assert.equal(acc("transcript of grades"), "F05");
});

test("B7: a generic scholarship question gets the same FAQ in zh/ko/en; international wording keeps F14", () => {
  for (const q of ["有哪些奖学金", "장학금 뭐가 있어요?", "What scholarships are there?", "What scholarships are available?"]) assert.equal(acc(q), "F06", q);
  for (const q of ["留学生有哪些奖学金", "외국인 유학생 장학금 뭐가 있어요?", "scholarships for international students"]) assert.equal(acc(q), "F14", q);
});

test("13: arithmetic is out of scope; campus questions with numbers are not", () => {
  for (const q of ["1+1等于几？", "1+1=?", "3*4는 얼마야?", "what is 2+2"]) assert.equal(api.isOutOfScope(q), true, q);
  for (const q of ["图书馆几点关门", "TOPIK 3级可以入学吗", "2학기 등록금 언제 내요?"]) assert.equal(api.isOutOfScope(q), false, q);
});

test("A2/A3: uncovered rules and services are detected and AI assertions about them are replaced", () => {
  for (const q of ["宿舍有门禁吗？快递怎么取？", "기숙사 통금 있나요? 택배는 어디서 받아요?", "셔틀버스 있어요?", "学费可以分期缴纳吗？", "Is there a dorm curfew? Where do I pick up packages?", "有没有校车？去市区坐几路公交？"]) {
    assert.ok(api.uncoveredTopics(q).length > 0, q);
  }
  const zh = api.groundAiAnswer("宿舍有门禁吗？快递怎么取？", "宿舍有门禁。快递可以在生活馆行政室领取。", "zh");
  assert.ok(!/宿舍有门禁。|行政室领取/.test(zh), zh);
  assert.match(zh, /官方 FAQ 没有收录宿舍门禁/);
  assert.match(zh, /快递收取/);
  const ko = api.groundAiAnswer("셔틀버스 있어요?", "셔틀버스는 없습니다. 시내버스를 이용하세요.", "ko");
  assert.ok(!/셔틀버스는 없습니다/.test(ko), ko);
  assert.match(ko, /공식 FAQ에는 셔틀버스에 대한 정보가 없습니다/);
  const bus = api.groundAiAnswer("有没有校车？去市区坐几路公交？", "没有校车。去市区可以坐公交车。", "zh");
  assert.match(bus, /坐公交车/);
  assert.ok(!/没有校车。/.test(bus));
});

test("B3: internal excerpt ids never reach the user", () => {
  assert.equal(api.stripFaqIds("请参考官方 FAQ 摘录 [F17]。"), "请参考官方 FAQ 摘录。");
  assert.equal(api.stripFaqIds("See (F08, F93)."), "See.");
  assert.equal(relayStrip("참고 [F17] 하세요"), "참고 하세요");
  for (const l of ["zh", "ko", "en"]) assert.match(systemPrompt(l), /F17/);
});

test("A1: the relay forces the answer language and binds follow-ups to the previous topic", () => {
  assert.match(formatUserMessage("And how do I apply?", [], "en"), /Answer in English only/);
  assert.match(formatUserMessage("那怎么申请？", [], "zh"), /请只用中文回答/);
  assert.match(systemPrompt("zh"), /这是追问/);
  assert.match(systemPrompt("en"), /follow-up to a previous question/);
  assert.match(systemPrompt("ko"), /추가 질문/);
  assert.match(html, /function isBareFollowup\(text\)/);
  assert.match(html, /relayQuestion: \(text \+ hint\)/);
});

test("A2: relay prompts forbid asserting uncovered campus rules in all three languages", () => {
  assert.match(systemPrompt("zh"), /宿舍门禁/);
  assert.match(systemPrompt("ko"), /기숙사 통금/);
  assert.match(systemPrompt("en"), /dorm curfew/);
});

test("B1/B2/B4: send cooldown, site-info badge, longer client timeouts", () => {
  assert.match(html, /const SEND_COOLDOWN_MS = 900;/);
  assert.match(html, /"local_badge": "本站说明"/);
  assert.match(html, /const AI_TOTAL_MS = 20000;/);
  assert.equal(STREAM_FIRST_MS_PRIMARY, 3000);
});

test("B8/B10: English map floor note is English; hidden account rows really hide", () => {
  assert.match(mapSrc, /floorNote: "Only official public information/);
  assert.match(mapSrc, /alt\.textContent = lang === "en" \? ""/);
  assert.match(mapSrc, /\.map-modal \[hidden\]\{display:none !important\}/);
});

test("A2/A3: streamed partial text is grounded too (no uncovered claims while streaming)", () => {
  const paint = html.slice(html.indexOf("function paint(text)"), html.indexOf("function paint(text)") + 400);
  assert.match(paint, /stripFaqIds\(text\)/);
  assert.match(paint, /groundUncovered\(item\.question, text, apiLang\)/);
});
