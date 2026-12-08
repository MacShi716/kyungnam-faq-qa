export const SOURCE_MIN = 0.8;
export const SOURCE_MAX = 3;
const SMALL_TALK_ONLY = /^(你好|您好|嗨|哈喽|谢谢|多谢|谢啦|再见|在吗|hi|hello|hey|thanks|thank you|bye|안녕|안녕하세요|고마워|고마워요|감사합니다|감사해요)[\s!！。.,，~？?]*$/i;
const ASSISTANT_SELF = /(你是谁|你叫什么|你是什么|什么模型|哪个模型|什么大模型|你几岁|你多大|你是不是智谱|你是智谱|who are you|what are you|which model|what model|your name|how old are you|너는 누구|넌 누구|누구야|누구세요|무슨 모델|어떤 모델|몇 살)/i;
/** Greetings, thanks, and questions about the assistant itself: no FAQ sources. */
export function isSmallTalk(text) {
  const q = String(text || "").trim();
  if (!q) return true;
  return SMALL_TALK_ONLY.test(q) || ASSISTANT_SELF.test(q);
}
/** Keep only clearly relevant FAQ sources: score >= min, at least 60% of the best, at most SOURCE_MAX. */
export function relevantSources(ctx, min = SOURCE_MIN) {
  const rows = (ctx || []).filter((c) => c && c.id && typeof c.score === "number" && c.score >= min);
  rows.sort((a, b) => b.score - a.score);
  if (!rows.length) return [];
  const top = rows[0].score;
  return rows.filter((c) => c.score >= top * 0.6).slice(0, SOURCE_MAX);
}
