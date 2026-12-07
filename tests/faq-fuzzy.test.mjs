import assert from "node:assert/strict";
import test from "node:test";
import { fuzzyTermScore, levenshtein } from "../lib/faq-fuzzy.mjs";

test("levenshtein handles short typo distances", () => {
  assert.equal(levenshtein("휴학", "휴학"), 0);
  assert.equal(levenshtein("休学", "休学"), 0);
  assert.ok(levenshtein("휴학신청", "휴학샹청") <= 2);
});

test("fuzzyTermScore boosts near matches for search", () => {
  assert.equal(fuzzyTermScore("휴학", "휴학"), 1);
  assert.ok(fuzzyTermScore("휴학신청", "휴학샹청") >= 0.5);
});