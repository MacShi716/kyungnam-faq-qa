import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("local Seoul-clock answers get a clock badge, not the AI badge", () => {
  assert.match(html, /badge\.className = item\.localClock \? "badge clock" : "badge ai"/);
  assert.match(html, /t\(item\.localClock \? "clock_badge" : "ai_badge"\)/);
  for (const label of ["서울 시간 · 기기 시계 기준", "首尔时间 · 按本机时钟", "Seoul time · from device clock"]) {
    assert.ok(html.includes(`"clock_badge": "${label}"`), label);
  }
});

test("local Seoul-clock answers do not append FAQ sources or the 'no FAQ entry' note", () => {
  assert.match(html, /if \(!item\.localClock\) appendAiSources\(card, item\);/);
  assert.equal(/\n\s*appendAiSources\(card, item\);/.test(html), false);
});
