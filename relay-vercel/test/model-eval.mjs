import assert from "node:assert/strict";
import test from "node:test";
import { MODEL_FALLBACK, MODEL_PRIMARY, UPSTREAM_URL } from "../lib/relay.mjs";

const KEY = process.env.ZHIPU_API_KEY;
const QUESTIONS = [
  "휴학 신청은 언제 해요?",
  "什么时候可以申请休学？",
  "How do I extend my visa?",
  "국제처 전화번호가 뭐예요?",
  "图书馆几点开门？",
  "When is course registration?",
  "유학생도 건강보험에 가입해야 해요?",
  "宿舍中途退宿能退钱吗？",
  "Where is the international office?",
  "学正时怎么登录？",
];

test("optional live model comparison (skipped without ZHIPU_API_KEY)", { skip: !KEY }, async () => {
  const results = [];
  for (const question of QUESTIONS) {
    for (const model of [MODEL_FALLBACK, MODEL_PRIMARY]) {
      const res = await fetch(UPSTREAM_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${KEY.trim()}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: "Answer briefly in the question language. If unsure, say to contact the department office." },
            { role: "user", content: question },
          ],
          temperature: 0.25,
          max_tokens: 256,
          stream: false,
        }),
      });
      assert.equal(res.ok, true, `${model} failed for ${question}`);
      const payload = await res.json();
      const answer = payload?.choices?.[0]?.message?.content?.trim() || "";
      assert.ok(answer.length > 0);
      results.push({ model, question, answerLength: answer.length });
    }
  }
  console.log(JSON.stringify({ compared: results.length, samples: results.slice(0, 4) }, null, 2));
});