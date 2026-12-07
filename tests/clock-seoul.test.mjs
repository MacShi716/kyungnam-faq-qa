import assert from "node:assert/strict";
import test from "node:test";
import {
  SEOUL_TZ,
  classifyClockQuestion,
  clockSessionActive,
  formatClockAnswer,
  localClockAnswer,
  seoulContextBlock,
  seoulParts,
} from "../lib/clock-seoul.mjs";

/** 2026-12-06 15:30 in Asia/Seoul (Sunday). */
const SAMPLE_INSTANT = new Date("2026-12-06T06:30:00.000Z");

test("classifyClockQuestion detects zh/ko/en calendar wording", () => {
  assert.deepEqual(classifyClockQuestion("今天是星期几"), { kind: "weekday", dayRef: "today" });
  assert.deepEqual(classifyClockQuestion("今天几号"), { kind: "date", dayRef: "today" });
  assert.deepEqual(classifyClockQuestion("现在几点"), { kind: "time", dayRef: "today" });
  assert.deepEqual(classifyClockQuestion("几月了"), { kind: "month", dayRef: "today" });
  assert.deepEqual(classifyClockQuestion("今年是几年"), { kind: "year", dayRef: "today" });
  assert.deepEqual(classifyClockQuestion("昨天几号"), { kind: "date", dayRef: "yesterday" });
  assert.deepEqual(classifyClockQuestion("明天星期几"), { kind: "weekday", dayRef: "tomorrow" });
  assert.deepEqual(classifyClockQuestion("what's the date"), { kind: "date", dayRef: "today" });
  assert.deepEqual(classifyClockQuestion("what time is it"), { kind: "time", dayRef: "today" });

  assert.deepEqual(classifyClockQuestion("오늘 무슨 요일"), { kind: "weekday", dayRef: "today" });
  assert.deepEqual(classifyClockQuestion("오늘 며칠"), { kind: "date", dayRef: "today" });
  assert.deepEqual(classifyClockQuestion("지금 몇 시"), { kind: "time", dayRef: "today" });
  assert.deepEqual(classifyClockQuestion("몇 월이야"), { kind: "month", dayRef: "today" });

  assert.equal(classifyClockQuestion("什么时候可以申请休学？"), null);
  assert.equal(classifyClockQuestion("수강신청은 언제 해요?"), null);
  assert.equal(classifyClockQuestion("你怎么知道我是谁"), null);
});

test("follow-up 几号 routes locally when the session asked 几月了 first", () => {
  const history = [
    { role: "user", text: "几月了" },
    {
      role: "bot",
      kind: "ai",
      localClock: true,
      ai: { zh: { state: "done", answer: "现在是2026年12月。（按首尔时间）" } },
    },
  ];
  assert.equal(classifyClockQuestion("几号", history)?.kind, "date");
  assert.match(localClockAnswer("几号", "zh", SAMPLE_INSTANT, history), /12月6日/);
  assert.ok(clockSessionActive(history));
});

test("formatClockAnswer uses Asia/Seoul parts for Sunday 2026-12-06", () => {
  assert.match(formatClockAnswer("weekday", "zh", SAMPLE_INSTANT), /星期日/);
  assert.match(formatClockAnswer("weekday", "ko", SAMPLE_INSTANT), /일요일/);
  assert.match(formatClockAnswer("date", "zh", SAMPLE_INSTANT), /2026年12月6日/);
  assert.match(formatClockAnswer("month", "zh", SAMPLE_INSTANT), /2026年12月/);
  assert.match(formatClockAnswer("year", "zh", SAMPLE_INSTANT), /2026年/);
  assert.match(formatClockAnswer("time", "zh", SAMPLE_INSTANT), /^现在是15:30/);
  assert.match(formatClockAnswer("time", "ko", SAMPLE_INSTANT), /15시 30분/);
  assert.match(formatClockAnswer("time", "zh", SAMPLE_INSTANT), /按首尔时间/);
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
  assert.match(zh, /2023/);
  assert.match(zh, /严禁/);
  assert.match(ko, /2026-12-06/);
  assert.match(ko, /일요일/);
  assert.match(ko, /15:30/);
  assert.match(ko, /2023/);
  assert.equal(seoulParts(SAMPLE_INSTANT).isoDate, "2026-12-06");
  assert.equal(SEOUL_TZ, "Asia/Seoul");
});