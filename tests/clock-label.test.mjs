import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("local Seoul-clock answers get a clock badge, not the AI badge", () => {
  // Only real clock answers (no localKind) get the clock badge; fixed site answers (校长, 你是谁, scope) get their own badge.
  assert.match(html, /const isClock = item\.localClock && !item\.localKind;/);
  assert.match(html, /badge\.className = isClock \? "badge clock" : item\.localKind \? "badge local" : "badge ai"/);
  for (const label of ["서울 시간 · 기기 시계 기준", "首尔时间 · 按本机时钟", "Seoul time · from device clock"]) {
    assert.ok(html.includes(`"clock_badge": "${label}"`), label);
  }
});

test("local Seoul-clock answers do not append FAQ sources or the 'no FAQ entry' note", () => {
  assert.match(html, /if \(!item\.localClock\) appendAiSources\(card, item\);/);
  assert.equal(/\n\s*appendAiSources\(card, item\);/.test(html), false);
});
