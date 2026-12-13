// 2026-12-13 verification round: these FAQs were re-read against the official kyungnam.ac.kr pages.
import assert from "node:assert/strict";
import test from "node:test";
import { loadTranslationApi, readStatic } from "../scripts/en-static-lib.mjs";

const { FAQ_DATA, trHash, verifyTranslation } = loadTranslationApi();
const stat = readStatic();
const DATE = "2026-12-13";
const IDS = ["F01", "F02", "F03", "F04", "F05", "F06", "F24", "F25", "F26", "F36"];
const byId = (id) => FAQ_DATA.find((f) => f.id === id);

test("round 2026-12-13 FAQs carry the check date and an official kyungnam.ac.kr source URL", () => {
  for (const id of IDS) {
    const f = byId(id);
    assert.ok(f, id);
    assert.equal(f.checked_at, DATE, id);
    const urls = f.source.match(/https?:\/\/[^\s;]+/g) || [];
    assert.ok(urls.some((u) => /^https:\/\/(www|library)\.kyungnam\.ac\.kr\//.test(u)), id + " official URL");
    assert.ok(f.answer.length > 80 && f.answer_zh.length > 40, id);
    assert.doesNotMatch(f.answer + f.answer_zh, /@|\b01\d-\d{3,4}-\d{4}\b/, id);
  }
});

test("overall verified count only grows (>= 60 of the FAQs have a check date)", () => {
  assert.ok(FAQ_DATA.filter((f) => (f.checked_at || "").trim()).length >= 60);
});

test("English text of the round is current, passes the number check and has no Chinese characters", () => {
  for (const id of IDS) {
    const e = stat.entries[id];
    assert.ok(e, id);
    assert.equal(e.h, trHash(byId(id).answer_zh.trim()), id + " hash");
    assert.ok(verifyTranslation(byId(id).answer_zh.trim(), e.text), id + " verify");
    assert.doesNotMatch(e.text, /\p{Script=Han}/u, id);
  }
});

test("corrected facts: clinic hours, library accompanying-material loan, leave types, graduation courses", () => {
  const f25 = byId("F25");
  assert.match(f25.answer, /09:00~12:00, 13:00~18:00/);
  assert.match(f25.answer_zh, /09:00~12:00、13:00~18:00/);
  assert.doesNotMatch(f25.answer + f25.answer_zh, /게시되어 있지 않|未公布/);
  assert.match(stat.entries.F25.text, /09:00~12:00 and 13:00~18:00/);
  assert.doesNotMatch(stat.entries.F25.text, /Haneum/);
  const f36 = byId("F36");
  assert.match(f36.answer, /딸림자료는 10권 14일/);
  assert.match(f36.answer_zh, /附属资料10本14天/);
  assert.match(stat.entries.F36.text, /accompanying materials are 10 items for 14 days/);
  assert.match(byId("F01").answer, /입대휴학.*신병휴학.*4주 이상/);
  assert.match(byId("F03").answer, /음악교육과 졸업연주.*건축학부 졸업과제/);
  assert.match(byId("F26").answer, /055-249-2918, 2920/);
});
