import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_FAQ_CONTEXT_ITEMS,
  sanitizeFaqContext,
  userMessageWithFaqContext,
} from "../lib/faq-context.mjs";

test("sanitizeFaqContext keeps valid FAQ rows and caps count", () => {
  const rows = Array.from({ length: MAX_FAQ_CONTEXT_ITEMS + 2 }, (_, i) => ({
    id: `F${String(i + 1).padStart(2, "0")}`,
    question: `Q${i}`,
    excerpt: `A${i}`,
  }));
  const cleaned = sanitizeFaqContext(rows);
  assert.equal(cleaned.length, MAX_FAQ_CONTEXT_ITEMS);
  assert.equal(cleaned[0].id, "F01");
});

test("userMessageWithFaqContext localizes the question prefix", () => {
  const items = [{ id: "F01", question: "休学", excerpt: "流程说明" }];
  assert.match(userMessageWithFaqContext("怎么办", items, "zh"), /问题：怎么办/);
  assert.match(userMessageWithFaqContext("어떻게", items, "ko"), /질문: 어떻게/);
  assert.match(userMessageWithFaqContext("how", items, "en"), /Question: how/);
});