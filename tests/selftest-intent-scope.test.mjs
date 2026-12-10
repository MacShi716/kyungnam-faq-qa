import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("const FAQ_DATA");
const end = html.indexOf("\n  let uiLang");
const api = new Function(`let uiLang = "zh";${html.slice(start, end)}
  return { searchFaqs, acceptedFaq, detectLang, isOutOfScope, relevantSources };`)();
const top = (q) => { const l = api.detectLang(q); const r = api.searchFaqs(q, l, 1)[0]; return r ? r.faq.id : null; };
const acc = (q) => { const l = api.detectLang(q); const f = api.acceptedFaq(q, l); return f ? f.id : null; };

test("intent hints separate look-alike FAQ pairs (ko/zh/en)", () => {
  for (const q of ["유학생 장학금 어떤 게 있어요", "留学生奖学金有哪些", "scholarships for international students"]) assert.equal(top(q), "F14", q);
  for (const q of ["생활관 전화번호", "宿舍电话是多少"]) assert.equal(top(q), "F39", q);
  for (const q of ["학과 사무실 전화번호", "系办公室电话"]) assert.equal(top(q), "F10", q);
  for (const q of ["등록금 금액", "学费金额是多少"]) assert.equal(top(q), "F93", q);
  for (const q of ["등록금 언제 내요", "学费什么时候交"]) assert.equal(top(q), "F08", q);
});

test("entertainment, weather, recipes and trivia are out of scope unless they mention the campus", () => {
  for (const q of ["넷플릭스 추천해줘", "推荐几部好看的网飞电影", "recommend a good netflix series", "今天天气怎么样", "김치찌개 레시피", "write me a poem"]) {
    assert.equal(api.isOutOfScope(q), true, q);
  }
  for (const q of ["宿舍怎么申请", "도서관 운영 시간", "when is course registration", "学校电影节什么时候", "what is the weather like on campus"]) {
    assert.equal(api.isOutOfScope(q), false, q);
  }
});

test("tuition FAQ no longer carries the internal editorial bracket note", () => {
  assert.ok(!html.includes("[未经官方确认的数字不提供]"));
  assert.ok(!html.includes("[공식 확인이 안 된 숫자는 제공하지 않습니다]"));
});

test("uncovered existence questions are not accepted as a FAQ hit (e.g. pool vs address F41)", () => {
  for (const q of ["庆南大学有游泳池吗", "学校有游泳池吗", "학교 수영장 있어요", "is there a swimming pool on campus"]) {
    assert.equal(acc(q), null, q);
  }
  assert.equal(acc("学校地址"), "F41");
  assert.equal(acc("경남대학교 주소 알려주세요"), "F41");
});
