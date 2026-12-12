// Regressions for the 2026-12-12 second retest (个人网站bot): 8 items.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { systemPrompt, cleanEnglishAnswer as relayClean } from "../relay-vercel/lib/relay.mjs";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("const FAQ_DATA");
const end = html.indexOf("\n  let uiLang");
const en = JSON.parse(fs.readFileSync(new URL("../assets/faq-en.json", import.meta.url), "utf8"));
const api = new Function("let uiLang = \"en\";" + html.slice(start, end) +
  "; staticEn = __EN; return { FAQ_DATA, trHash, uncoveredTopics, groundAiAnswer, cleanEnglishAnswer, contextAnswerFor, faqContextPayload, groundShuttleBus, acceptedFaq, detectLang };".replace("__EN", JSON.stringify(en.entries)))();
const HAN = /[\u3400-\u9fff]/;

test("1: follow-up hint asks for steps on the same topic and never admissions; relay prompts say so", () => {
  const fn = html.slice(html.indexOf("function followupReply"), html.indexOf("function buildReply"));
  assert.match(fn, /Same topic; for "how", give the steps from the first excerpt/);
  assert.match(fn, /방법을 물으면 첫 발췌의 절차/);
  assert.match(fn, /contextAnswerFor\(prevFaq, lang\)/);
  assert.match(systemPrompt("en"), /never switch to admission applications/);
  assert.match(systemPrompt("ko"), /입학 지원으로 바꾸지 않는다/);
  assert.match(systemPrompt("zh"), /不要改答入学申请/);
});

test("2: English excerpts and history never carry Chinese text", () => {
  for (const f of api.FAQ_DATA) assert.ok(!HAN.test(api.contextAnswerFor(f, "en")), f.id);
  for (const c of api.faqContextPayload("What scholarships can I apply for? What are the requirements?", 5, "en")) assert.ok(!HAN.test(c.answer + c.question), c.id);
  assert.match(html, /return clipHistoryText\(contextAnswerFor\(item\.faq, lang\)\)/);
  const bad = "For校内奖学金, the selection is based on rules. For 国家奖学金, apply each semester. Contact:校内奖学金 055-249-2033, 国家奖学金 2035, 校外奖学金及学费贷款 2036.";
  for (const out of [api.cleanEnglishAnswer(bad), api.groundAiAnswer("What are the requirements?", bad, "en"), relayClean(bad)]) {
    assert.ok(!HAN.test(out), out);
    assert.match(out, /on-campus scholarships 055-249-2033/);
    assert.match(out, /National Scholarship 2035/);
  }
});

test("3: send button shows a busy state and a 3-language notice; typed text is kept", () => {
  const fn = html.slice(html.indexOf("function submitAsk("), html.indexOf("function ask(text)"));
  assert.match(fn, /if \(sendBusy\(\)\) \{ showSendHint\(\); syncSendState\(\); return; \}/);
  assert.ok(!/input"\)\.value = ""/.test(fn));
  assert.match(html, /"send_busy": "回复中…"/);
  assert.match(html, /"send_busy": "답변 중…"/);
  assert.match(html, /"send_busy": "Replying…"/);
  assert.match(html, /\.composer button\.send\.busy/);
});

test("4: nearby restaurants are an uncovered topic; invented shop names are removed", () => {
  for (const q of ["学校附近有什么好吃的餐厅推荐？", "学校附近有什么好吃的餐厅", "학교 근처 맛집 추천해 주세요", "Any good restaurants near campus?"]) assert.ok(api.uncoveredTopics(q).length, q);
  assert.equal(api.uncoveredTopics("食堂在哪里？").length, 0);
  const out = api.groundAiAnswer("学校附近有什么好吃的餐厅推荐？", "学校附近有很多好吃的餐厅，比如韩式烤肉店、寿司店和咖啡厅。你可以去看看。", "zh");
  assert.ok(!/烤肉|寿司|很多好吃/.test(out), out);
  assert.match(out, /官方 FAQ 没有收录学校附近餐厅、美食推荐的信息/);
  assert.match(systemPrompt("zh"), /学校附近的餐厅或美食推荐/);
});

test("5: shuttle + city bus: shuttle not in FAQ, Masan Station bus lines kept or added", () => {
  const q = "有没有校车？去市区坐几路公交？";
  const out = api.groundAiAnswer(q, "官方 FAQ 没有提到校车信息，也没有提供去市区乘坐的公交线路。建议咨询学校。", "zh");
  assert.ok(!/没有提供去市区乘坐的公交线路/.test(out), out);
  assert.match(out, /从马山站可乘普通公交20、21/);
  assert.match(out, /校车/);
  const ko = api.groundAiAnswer("셔틀버스 있어요? 시내는 몇 번 버스 타요?", "공식 FAQ에는 셔틀버스 정보가 없습니다.", "ko");
  assert.match(ko, /마산역/);
  const en = api.groundAiAnswer("Is there a campus shuttle? Which bus goes downtown?", "The official FAQ does not mention a campus shuttle. The buses that go downtown are not specified in the FAQ.", "en");
  assert.ok(!/not specified/.test(en), en);
  assert.match(en, /Masan Station|마산역/);
  const zh2 = api.groundAiAnswer("有没有校车？去市区坐几路公交？", "官方 FAQ 没有提到校车。去市区的公交线路 FAQ 没有写明。", "zh");
  assert.ok(!/没有写明/.test(zh2), zh2);
  assert.match(zh2, /马山站/);
  const r2 = api.groundAiAnswer("学校附近有什么好吃的餐厅推荐？", "关于学校附近好吃的餐厅\n具体推荐，官方 FAQ 里没有提到。", "zh");
  assert.ok(/^官方 FAQ 没有收录学校附近餐厅/.test(r2) && !/具体推荐，/.test(r2), r2);
  assert.equal(api.groundShuttleBus("有没有校车？", "官方 FAQ 没有收录校车的信息。", "zh"), "官方 FAQ 没有收录校车的信息。");
  const fn = html.slice(html.indexOf("function buildReply"), html.indexOf("function submitAskAi"));
  assert.match(fn, /contextFaqs\.unshift\(\{ id: "F11"/);
});

test("6: follow-ups send at most 3 excerpts and the last exchange only", () => {
  const fn = html.slice(html.indexOf("function followupReply"), html.indexOf("function buildReply"));
  assert.match(fn, /contextFaqs: ctx\.slice\(0, 3\)/);
  assert.match(fn, /historyLimit: 2/);
  assert.match(html, /const limit = current && current\.historyLimit \? current\.historyLimit : AI_HISTORY_LIMIT;/);
  assert.match(systemPrompt("ko"), /4문장 이내/);
});

test("7: scholarship wording: no 校内奖学生 / 교내 장학생", () => {
  const f = api.FAQ_DATA.find((x) => x.id === "F06");
  assert.ok(!/奖学生/.test(f.answer_zh));
  assert.ok(!/교내 장학생/.test(f.answer));
  assert.match(f.answer_zh, /校内奖学金获奖者的选拔/);
  assert.equal(en.entries.F06.h, api.trHash(f.answer_zh.trim()));
  assert.equal(api.acceptedFaq("有哪些奖学金", "zh").id, "F06");
});

test("8: one English dorm name everywhere", () => {
  const all = JSON.stringify(en);
  assert.ok(!/Hanma (Life|Living|Residence|Residential|Student) (Halls?|Dormitory|Quarters|Center)/.test(all));
  assert.ok(!/(Life|Living|Residence|Residential) Halls?/.test(all));
  assert.equal(api.cleanEnglishAnswer("Pay the Life Hall fee. The Residence Hall office helps."), "Pay the Hanma Dormitory fee. The Hanma Dormitory office helps.");
  for (const s of ["Hanma Life Hall", "Hanma Residence Hall", "Hanma Living Hall", "Haneul Residence Hall", "Hanma Residence"]) {
    assert.equal(api.cleanEnglishAnswer(s + " is open."), "Hanma Dormitory is open.", s);
    assert.equal(relayClean(s.replace("Hanma Residence", "Hanma Residence Hall") + " is open.").startsWith("Hanma Dormitory"), true, s);
  }
  assert.match(systemPrompt("en"), /never Hanma Life Hall, Residence Hall or Living Hall/);
  assert.match(html, /\.\.\.EN_DORM_FIXES,/);
});
