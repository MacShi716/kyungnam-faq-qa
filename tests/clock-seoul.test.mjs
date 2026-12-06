import assert from "node:assert/strict";
import test from "node:test";
import {
  SEOUL_TZ,
  classifyClockQuestion,
  formatClockAnswer,
  localClockAnswer,
  seoulContextBlock,
  seoulParts,
} from "../lib/clock-seoul.mjs";

/** 2026-12-06 15:30 in Asia/Seoul (Sunday). */
const SAMPLE_INSTANT = new Date("2026-12-06T06:30:00.000Z");

test("classifyClockQuestion detects zh/ko date and time wording only", () => {
  assert.equal(classifyClockQuestion("今天是星期几"), "weekday");
  assert.equal(classifyClockQuestion("今天几号"), "date");
  assert.equal(classifyClockQuestion("现在几点"), "time");
  assert.equal(classifyClockQuestion("오늘 무슨 요일"), "weekday");
  assert.equal(classifyClockQuestion("오늘 며칠"), "date");
  assert.equal(classifyClockQuestion("지금 몇 시"), "time");

  assert.equal(classifyClockQuestion("什么时候可以申请休学？"), null);
  assert.equal(classifyClockQuestion("수강신청은 언제 해요?"), null);
  assert.equal(classifyClockQuestion("你怎么知道我是谁"), null);
});

test("formatClockAnswer uses Asia/Seoul parts for Sunday 2026-12-06", () => {
  assert.equal(formatClockAnswer("weekday", "zh", SAMPLE_INSTANT), "今天是星期日。");
  assert.equal(formatClockAnswer("weekday", "ko", SAMPLE_INSTANT), "오늘은 일요일입니다.");
  assert.equal(formatClockAnswer("date", "zh", SAMPLE_INSTANT), "今天是2026年12月6日。");
  assert.equal(formatClockAnswer("date", "ko", SAMPLE_INSTANT), "오늘은 2026년 12월 6일입니다.");
  assert.match(formatClockAnswer("time", "zh", SAMPLE_INSTANT), /^现在是15:30/);
  assert.match(formatClockAnswer("time", "ko", SAMPLE_INSTANT), /15시 30분/);
  assert.match(formatClockAnswer("time", "zh", SAMPLE_INSTANT), /Asia\/Seoul/);
});

test("localClockAnswer returns null when the question is not a clock query", () => {
  assert.equal(localClockAnswer("学费什么时候交", "zh", SAMPLE_INSTANT), null);
});

test("seoulContextBlock is injected text for relay prompts", () => {
  const zh = seoulContextBlock("zh", SAMPLE_INSTANT);
  const ko = seoulContextBlock("ko", SAMPLE_INSTANT);
  assert.match(zh, /2026-12-06/);
  assert.match(zh, /星期日/);
  assert.match(zh, /15:30/);
  assert.match(zh, /Asia\/Seoul/);
  assert.match(ko, /2026-12-06/);
  assert.match(ko, /일요일/);
  assert.match(ko, /15:30/);
  assert.match(ko, /Asia\/Seoul/);
  assert.equal(seoulParts(SAMPLE_INSTANT).isoDate, "2026-12-06");
});