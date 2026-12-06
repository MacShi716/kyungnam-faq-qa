export const SEOUL_TZ = "Asia/Seoul";

const WEEKDAY_ZH = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
const WEEKDAY_KO = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];

function partsFromInstant(instant) {
  const time = instant instanceof Date ? instant : new Date(instant);
  const dateFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: SEOUL_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const timeFmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: SEOUL_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const weekdayFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: SEOUL_TZ,
    weekday: "short",
  });
  const ymd = dateFmt.format(time);
  const [year, month, day] = ymd.split("-");
  const [hour, minute] = timeFmt.format(time).split(":");
  const weekdayEn = weekdayFmt.format(time);
  const weekdayIndex = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[weekdayEn] ?? 0;
  return {
    year,
    month,
    day,
    hour,
    minute,
    weekdayZh: WEEKDAY_ZH[weekdayIndex],
    weekdayKo: WEEKDAY_KO[weekdayIndex],
    isoDate: ymd,
  };
}

/** @param {string} text */
export function classifyClockQuestion(text) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const zh = raw.replace(/\s+/g, "");
  const ko = raw.replace(/\s+/g, "");

  const zhWeekday = /(今天|今日).{0,6}(星期几|周几|礼拜几)/.test(zh)
    || /^(星期几|周几|礼拜几)/.test(zh)
    || (/星期几|周几|礼拜几/.test(zh) && /今天|今日/.test(zh));
  const zhDate = /(今天|今日).{0,6}(几号|哪天|日期)/.test(zh) || /^(今天几号|今日几号)/.test(zh);
  const zhTime = /(现在|此时|这会儿).{0,4}(几点|几时)/.test(zh)
    || /^(现在几点|几点了|现在几点了)/.test(zh);

  const koWeekday = /오늘.{0,4}(무슨요일|요일)/.test(ko) || /^무슨요일/.test(ko);
  const koDate = /오늘.{0,4}며칠/.test(ko) || /^오늘며칠/.test(ko);
  const koTime = /지금.{0,4}몇시/.test(ko) || /^지금몇시/.test(ko) || /몇시(야|예요|인가요|죠)\??$/.test(ko);

  if (zhWeekday || koWeekday) return "weekday";
  if (zhDate || koDate) return "date";
  if (zhTime || koTime) return "time";
  return null;
}

/**
 * @param {"weekday"|"date"|"time"} kind
 * @param {"zh"|"ko"} lang
 * @param {Date|number} [instant]
 */
export function formatClockAnswer(kind, lang, instant = new Date()) {
  const p = partsFromInstant(instant);
  if (kind === "weekday") {
    return lang === "ko" ? `오늘은 ${p.weekdayKo}입니다.` : `今天是${p.weekdayZh}。`;
  }
  if (kind === "date") {
    return lang === "ko"
      ? `오늘은 ${p.year}년 ${Number(p.month)}월 ${Number(p.day)}일입니다.`
      : `今天是${p.year}年${Number(p.month)}月${Number(p.day)}日。`;
  }
  if (lang === "ko") {
    return `지금은 ${Number(p.hour)}시 ${Number(p.minute)}분입니다(한국 ${SEOUL_TZ} 기준).`;
  }
  return `现在是${p.hour}:${p.minute}（韩国 ${SEOUL_TZ} 时间）。`;
}

/** @param {string} text @param {"zh"|"ko"} lang @param {Date|number} [instant] */
export function localClockAnswer(text, lang, instant = new Date()) {
  const kind = classifyClockQuestion(text);
  if (!kind) return null;
  const answerLang = lang === "ko" ? "ko" : "zh";
  return formatClockAnswer(kind, answerLang, instant);
}

/** @param {"zh"|"ko"} lang @param {Date|number} [instant] */
export function seoulContextBlock(lang, instant = new Date()) {
  const p = partsFromInstant(instant);
  if (lang === "ko") {
    return [
      "시간 기준:",
      `- 한국 표준시(${SEOUL_TZ}) 기준 현재 날짜·요일·시각: ${p.year}-${p.month}-${p.day}, ${p.weekdayKo}, ${p.hour}:${p.minute}.`,
      '- 사용자가 "오늘", "지금", 요일·날짜·시각을 물으면 위 시각을 기준으로 답한다.',
    ].join("\n");
  }
  return [
    "时间基准:",
    `- 韩国标准时（${SEOUL_TZ}）当前日期、星期与时间：${p.year}-${p.month}-${p.day}，${p.weekdayZh}，${p.hour}:${p.minute}。`,
    "- 用户问“今天”“现在”、星期、日期或时刻时，一律按以上时间作答。",
  ].join("\n");
}

export function seoulParts(instant = new Date()) {
  return partsFromInstant(instant);
}