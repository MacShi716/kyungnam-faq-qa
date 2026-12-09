import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

function loadApi() {
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const start = html.indexOf("const FAQ_DATA");
  const end = html.indexOf("\n  let uiLang");
  assert.ok(start > 0 && end > start, "retriever source markers");
  return new Function(`let uiLang = "zh";${html.slice(start, end)}
    return { FAQ_DATA, FAQ_EN, searchFaqs, acceptedFaq, suggestedFaqs, detectLang, quickPicks: typeof quickPicks === "function" ? quickPicks : undefined };
  `)();
}

const api = loadApi();
const accepted = (q) => {
  const f = api.acceptedFaq(q, api.detectLang(q));
  return f ? f.id : null;
};

test("every FAQ has an English title and its own title/keywords resolve to it", () => {
  for (const faq of api.FAQ_DATA) {
    const en = api.FAQ_EN[faq.id];
    assert.ok(en && en.q && en.k.length, `FAQ_EN for ${faq.id}`);
    for (const q of [en.q, ...en.k.filter((k) => !k.includes("&"))]) {
      const rows = api.searchFaqs(q, "en", 3);
      assert.equal(rows[0].faq.id, faq.id, `${faq.id} keyword "${q}" -> ${rows[0].faq.id}`);
      assert.ok(rows[0].enOK, `${faq.id} keyword "${q}" is ambiguous`);
    }
  }
});

test("English examples shown in the EN UI are answered from the FAQ, not the AI", () => {
  assert.equal(accepted("When can I apply for leave?"), "F01");
  assert.equal(accepted("When is course registration?"), "F04");
  assert.equal(accepted("How do I extend my visa?"), "F09");
});

const CASES = [
  ["I want to take a leave of absence next semester", "F01"],
  ["how many credits to graduate", "F03"],
  ["where can I check my grades", "F05"],
  ["how to apply for scholarship", "F06"],
  ["tuition payment", "F08"],
  ["can international students work part-time?", "F17"],
  ["certificate of enrollment", "F22"],
  ["is there a counseling center", "F24"],
  ["library hours", "F26"],
  ["where is the design hall", "F76"],
  ["how do I get to the school from masan station", "F11"],
  ["how can I change my major", "F88"],
  ["when is the final exam", "F92"],
  ["휴학하고 싶어요", "F01"],
  ["복학하고 싶어요", "F02"],
  ["要修多少学分才能毕业", "F03"],
  ["签证延期", "F09"],
  ["办居留证", "F15"],
  ["地址变更", "F16"],
  ["开在学证明", "F22"],
  ["图书馆开放时间", "F26"],
  ["借书", "F36"],
  ["食堂", "F12"],
  ["学校电话", "F41"],
  ["怎么去学校", "F11"],
  ["韩语课程", "F20"],
  ["留学生奖学金", "F14"],
  ["怎么转专业", "F88"],
  ["退学", "F89"],
  ["双学位", "F90"],
  ["再入学", "F91"],
  ["期末考试什么时候", "F92"],
  ["전과 신청", "F88"],
  ["자퇴하고 싶어요", "F89"],
  ["복수전공", "F90"],
  ["기말고사", "F92"],
];
for (const [q, id] of CASES) {
  test(`"${q}" -> ${id}`, () => assert.equal(accepted(q), id));
}

test("unrelated or unknown questions are not answered with a wrong FAQ", () => {
  for (const q of ["how are you", "what is the weather", "tell me a joke", "wifi password", "where can I buy a laptop", "比特币价格", "推荐一家好吃的餐厅", "今天天气怎么样"]) {
    assert.equal(accepted(q), null, q);
  }
});

test("new FAQ entries cite official kyungnam.ac.kr pages and carry a check date", () => {
  for (const id of ["F88", "F89", "F90", "F91", "F92"]) {
    const faq = api.FAQ_DATA.find((f) => f.id === id);
    assert.ok(faq, id);
    assert.match(faq.source, /https:\/\/www\.kyungnam\.ac\.kr\/ko\/\d+\/subview\.do/);
    assert.match(faq.checked_at, /^2026-12-09$/);
    assert.ok(faq.answer.length > 80 && faq.answer_zh.length > 40);
    assert.doesNotMatch(faq.answer + faq.answer_zh, /@|\b010-\d{3,4}-\d{4}\b/);
  }
});

test("quickPicks offers tap-to-answer candidates for near misses", () => {
  const picks = api.quickPicks("食堂多少钱一顿", "zh", 3).map((f) => f.id);
  assert.ok(picks.includes("F12"), picks.join());
  assert.deepEqual(api.quickPicks("how are you", "en", 3), []);
});
