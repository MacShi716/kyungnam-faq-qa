export const MAX_FAQ_CONTEXT_ITEMS = 4;
export const MAX_FAQ_CONTEXT_CHARS = 2000;
export const MAX_FAQ_EXCERPT_CHARS = 280;
export const MAX_FAQ_QUESTION_CHARS = 200;

export function sanitizeFaqContext(raw) {
  if (!Array.isArray(raw)) return [];
  const cleaned = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    if (!/^F\d{2}$/.test(id)) continue;
    let question = typeof item.question === "string" ? item.question.replace(/\s+/g, " ").trim() : "";
    let excerpt = typeof item.excerpt === "string" ? item.excerpt.replace(/\s+/g, " ").trim() : "";
    if (!question && !excerpt) continue;
    if (question.length > MAX_FAQ_QUESTION_CHARS) {
      question = question.slice(0, MAX_FAQ_QUESTION_CHARS).trim();
    }
    if (excerpt.length > MAX_FAQ_EXCERPT_CHARS) {
      excerpt = excerpt.slice(0, MAX_FAQ_EXCERPT_CHARS).trim();
    }
    cleaned.push({ id, question, excerpt });
    if (cleaned.length >= MAX_FAQ_CONTEXT_ITEMS) break;
  }
  let total = 0;
  const out = [];
  for (const row of cleaned) {
    const size = row.id.length + row.question.length + row.excerpt.length;
    if (total + size > MAX_FAQ_CONTEXT_CHARS && out.length) break;
    out.push(row);
    total += size;
  }
  return out;
}

export function faqContextBlock(items, lang) {
  if (!items.length) return "";
  const header =
    lang === "ko"
      ? "아래는 경남대 공식 FAQ 발췌입니다. 답변 시 이 내용을 우선하고, FAQ에 없는 학교 사실은 지어내지 마세요."
      : lang === "en"
        ? "Official Kyungnam University FAQ excerpts (prioritize these; do not invent school facts not listed):"
        : "以下是庆南大学官方 FAQ 摘录。回答时请优先依据这些内容，不要编造 FAQ 未记载的学校事实。";
  const body = items
    .map((row) => {
      const q = row.question || row.id;
      const ex = row.excerpt ? `\n${row.excerpt}` : "";
      return `[${row.id}] ${q}${ex}`;
    })
    .join("\n\n");
  return `${header}\n\n${body}`;
}

export function userMessageWithFaqContext(question, items, lang) {
  const block = faqContextBlock(items, lang);
  if (!block) return question;
  if (lang === "ko") return `${block}\n\n질문: ${question}`;
  if (lang === "en") return `${block}\n\nQuestion: ${question}`;
  return `${block}\n\n问题：${question}`;
}