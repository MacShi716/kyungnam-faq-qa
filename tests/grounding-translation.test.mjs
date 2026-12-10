import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("const FAQ_DATA");
const end = html.indexOf("\n  let uiLang");
const k = html.indexOf("  const EN_LEFTOVER_FIXES");
const j = html.indexOf("\n  }\n", html.indexOf("  function polishEnglish(text, src)")) + 4;
const api = new Function(`let uiLang = "zh";${html.slice(start, end)}\n${html.slice(k, j)}
  return { isUncoveredExistence, groundAiAnswer, dedupeOfficeConfirm, polishEnglish, verifyTranslation, FAQ_DATA };`)();

test("existence questions about things no FAQ mentions are flagged; covered ones are not", () => {
  for (const q of ["学校有游泳池吗", "学校有没有游泳池", "学校附近有地铁吗", "学校有健身房吗", "학교에 수영장 있어요?", "Does the school have a swimming pool?"]) {
    assert.equal(api.isUncoveredExistence(q), true, q);
  }
  for (const q of ["学校有医务室吗", "校内有保健室吗", "有没有校园导览图", "상담센터 있나요", "学校有食堂吗", "宿舍几点关门", "马山站怎么去学校"]) {
    assert.equal(api.isUncoveredExistence(q), false, q);
  }
});

test("AI answers no longer claim a facility or subway does not exist, and drop invented travel times", () => {
  const pool = api.groundAiAnswer("学校有游泳池吗", "庆南大学没有游泳池。官方 FAQ 中没有提到学校有游泳池的相关信息。建议向院系办公室或国际处确认。", "zh");
  assert.doesNotMatch(pool, /庆南大学没有游泳池/);
  assert.match(pool, /官方 FAQ 中没有提到/);
  const ko = api.groundAiAnswer("학교에 수영장 있어요?", "학교에 수영장이 없습니다. 공식 FAQ에 해당 정보가 없어 추측할 수 없습니다.", "ko");
  assert.doesNotMatch(ko, /수영장이 없습니다/);
  const subway = api.groundAiAnswer("마산역에서 학교까지 지하철 타면 돼요?", "지하철은 아닙니다. 마산역에서 학교까지는 일반 버스를 타시기 바랍니다.", "ko");
  assert.doesNotMatch(subway, /지하철은 아닙니다/);
  assert.match(subway, /일반 버스/);
  const time = api.groundAiAnswer("从马山站坐地铁到学校要多久", "乘坐普通公交20、21路，大约需要30分钟到1小时不等。请注意，市内公交的时刻表未能确认。", "zh");
  assert.doesNotMatch(time, /30分钟/);
  assert.match(time, /普通公交20、21路/);
});

test("grounding guard leaves normal AI answers untouched", () => {
  for (const [q, a, l] of [
    ["宿舍几点关门", "宿舍关门时间官方 FAQ 没有提及，建议向系办公室或楼内指引确认。", "zh"],
    ["学校有健身房吗", "根据官方 FAQ 摘录，没有提到学校有健身房的信息。", "zh"],
    ["图书馆几点开门", "中央图书馆周一至周五09:00~18:00开放。", "zh"],
  ]) assert.equal(api.groundAiAnswer(q, a, l), a, q);
});

test("English translation polish removes leftover Chinese and normalizes names, without touching dorm bracket notes", () => {
  assert.equal(api.polishEnglish("The tuition fee information公示 at Kyungnam University", ""), "The tuition fee information disclosure at Kyungnam University");
  assert.equal(api.polishEnglish("Masan Hapjeong-gu, Changwon-si (Moonshadow-dong)", ""), "Masan Happo-gu, Changwon-si (Woryeong-dong)");
  assert.equal(api.polishEnglish("The main gate (main gate) is located", "正门（정문）"), "The main gate (정문) is located");
  const dorm = "Geonhwa Apartment [Military · male] 533,000 KRW";
  assert.equal(api.polishEnglish(dorm, ""), dorm);
});

test("translation check accepts month names and '1 million' for 100万, but still rejects wrong numbers", () => {
  assert.equal(api.verifyTranslation("申请期间：每年6月、12月", "Application period: June and December each year."), true);
  assert.equal(api.verifyTranslation("最高100万韩元罚款或最高200万韩元过失金", "A fine of up to 1 million KRW or up to 2 million KRW."), true);
  assert.equal(api.verifyTranslation("12.08~12.11 补课周", "December 8-11 makeup week"), true);
  assert.equal(api.verifyTranslation("申请期间为每年12月", "The application period is every November."), false);
  assert.equal(api.verifyTranslation("罚款最高100万韩元", "A fine of up to 2 million KRW."), false);
  assert.equal(api.verifyTranslation("咨询 055-249-2025", "Contact the office."), false);
});

test("polish replaces leftover Chinese college names so the translation passes verification", () => {
  const src = "申请限制学科：师范大学全部学科、未来生活大学全部";
  const raw = "Application restrictions: all departments of 师范大学, all of 未来生活大学 사범";
  const out = api.polishEnglish(raw, src);
  assert.ok(!/[师未来生活]/u.test(out));
  assert.ok(out.includes("College of Education"));
});

test("庆南大学有游泳池吗 is an uncovered existence question", () => {
  assert.equal(api.isUncoveredExistence("庆南大学有游泳池吗"), true);
});

test("groundAiAnswer collapses a repeated Korean office-confirm sentence", () => {
  const twice = "공식 FAQ에는 수영장에 대한 내용이 없습니다. 학과 사무실이나 국제처에 확인하세요. 학과 사무실이나 국제처에 확인하세요.";
  const out = api.groundAiAnswer("학교에 수영장 있어요?", twice, "ko");
  const n = (out.match(/학과 사무실이나 국제처에 확인하세요/g) || []).length;
  assert.equal(n, 1, out);
});
