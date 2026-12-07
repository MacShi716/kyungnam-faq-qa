export const SEOUL_TZ = "Asia/Seoul";

const WEEKDAY_ZH = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
const WEEKDAY_KO = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];
const WEEKDAY_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function compactZh(text) {
  return String(text || "").replace(/\s+/g, "");
}

function compactKo(text) {
  return String(text || "").replace(/\s+/g, "");
}

function compactEn(text) {
  return String(text || "").trim().toLowerCase().replace(/\s+/g, " ");
}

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
    weekdayEn: WEEKDAY_EN[weekdayIndex],
    isoDate: ymd,
  };
}

function addSeoulDays(instant, deltaDays) {
  const p = partsFromInstant(instant);
  const anchor = new Date(`${p.isoDate}T12:00:00+09:00`);
  anchor.setTime(anchor.getTime() + deltaDays * 86_400_000);
  return anchor;
}

function withFootnote(answer, lang) {
  if (lang === "ko") return `${answer} (서울 시간 기준)`;
  if (lang === "en") return `${answer} (Asia/Seoul)`;
  return `${answer}（按首尔时间）`;
}

function rejectCalendarFaq(zh, ko, en) {
  if (/(什么时候|何时).{0,14}(申请|截止|开学|放假|考试|办理|注册|交|上课|选课|截止)/.test(zh)) return true;
  if (/(언제).{0,14}(신청|마감|개강|방학|시험|등록|납부|수강)/.test(ko)) return true;
  if (/\bwhen\b.{0,24}\b(apply|deadline|exam|register|tuition|class)\b/.test(en)) return true;
  return false;
}

function dayRefFromText(zh, ko, en) {
  if (/(昨天|昨日)/.test(zh)) return "yesterday";
  if (/(明天|明日)/.test(zh)) return "tomorrow";
  if (/(어제)/.test(ko)) return "yesterday";
  if (/(내일)/.test(ko)) return "tomorrow";
  if (/\byesterday\b/.test(en)) return "yesterday";
  if (/\btomorrow\b/.test(en)) return "tomorrow";
  return "today";
}

/** @typedef {{ kind: "weekday"|"date"|"month"|"year"|"time", dayRef?: "today"|"yesterday"|"tomorrow" }} ClockHit */

/** @param {unknown[]} history Chat turns before the current question (index.html shape). */
export function clockSessionActive(history) {
  if (!Array.isArray(history) || !history.length) return false;
  const tail = history.slice(-8);
  for (let i = tail.length - 1; i >= 0; i -= 1) {
    const item = tail[i];
    if (!item || typeof item !== "object") continue;
    if (item.role === "user") {
      const text = item.text || item.content || "";
      if (text && classifyClockQuestion(text, []) !== null) return true;
      continue;
    }
    if (item.localClock) return true;
    if (item.role === "bot" && item.kind === "ai" && item.ai && typeof item.ai === "object") {
      for (const rec of Object.values(item.ai)) {
        const answer = rec && rec.state === "done" ? String(rec.answer || "") : "";
        if (/首尔时间|서울 시간|Asia\/Seoul/.test(answer)) return true;
      }
    }
  }
  return false;
}

/**
 * @param {string} text
 * @param {unknown[]} [history]
 * @returns {ClockHit | null}
 */
export function classifyClockQuestion(text, history = []) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const zh = compactZh(raw);
  const ko = compactKo(raw);
  const en = compactEn(raw);
  if (rejectCalendarFaq(zh, ko, en)) return null;

  const dayRef = dayRefFromText(zh, ko, en);
  const followUp = clockSessionActive(history);

  const zhWeekday = /(今天|今日|昨天|昨日|明天|明日).{0,8}(星期几|周几|礼拜几)/.test(zh)
    || /^(星期几|周几|礼拜几)\??$/.test(zh)
    || (followUp && /^(星期几|周几)\??$/.test(zh));
  const koWeekday = /(오늘|어제|내일).{0,6}(무슨요일|요일)/.test(ko)
    || /^무슨요일/.test(ko)
    || (followUp && /^요일\??$/.test(ko));
  const enWeekday = /\bwhat\s+day\b/.test(en)
    || /\b(day\s+of\s+the\s+week)\b/.test(en)
    || (/\btoday\b/.test(en) && /\bwhat\b/.test(en) && /\bday\b/.test(en));

  const zhDate = /(今天|今日|昨天|昨日|明天|明日).{0,8}(几号|几日|哪天|日期)/.test(zh)
    || /^(今天几号|今日几号)/.test(zh)
    || /几月几号/.test(zh)
    || /^几号了?\??$/.test(zh)
    || /^几日\??$/.test(zh)
    || (followUp && /^(几号|哪天|日期)\??$/.test(zh));
  const koDate = /(오늘|어제|내일).{0,6}며칠/.test(ko)
    || /^오늘며칠/.test(ko)
    || /^며칠(이야|예요|인가요|죠)?\??$/.test(ko)
    || /^날짜(가)?\s*뭐/.test(ko)
    || (followUp && /^며칠\??$/.test(ko));
  const enDate = /\bwhat('s| is)\s+(the\s+)?date\b/.test(en)
    || /\btoday'?s?\s+date\b/.test(en)
    || /\bwhat\s+date\b/.test(en);

  const zhMonth = /(现在|今年|这个月).{0,6}几月/.test(zh)
    || /^几月了?\??$/.test(zh)
    || /几月了/.test(zh)
    || (followUp && /^几月\??$/.test(zh));
  const koMonth = /몇\s*월/.test(ko)
    || /^지금몇월/.test(ko)
    || (followUp && /^몇월\??$/.test(ko));
  const enMonth = /\bwhat\s+month\b/.test(en);

  const zhYear = /(现在|今年|今年是).{0,4}(几年|哪年|几几年)/.test(zh)
    || /^几年了?\??$/.test(zh)
    || /^哪年\??$/.test(zh)
    || (followUp && /^(几年|哪年)\??$/.test(zh));
  const koYear = /몇\s*년/.test(ko) || /^올해몇년/.test(ko);
  const enYear = /\bwhat\s+year\b/.test(en);

  const zhTime = /(现在|此时|这会儿).{0,6}(几点|几时|时间)/.test(zh)
    || /^(现在几点|几点了|现在几点了|现在时间|几点钟)\??$/.test(zh)
    || (followUp && /^(几点|几时|几点了)\??$/.test(zh));
  const koTime = /지금.{0,6}몇\s*시/.test(ko)
    || /^지금몇시/.test(ko)
    || /몇\s*시(야|예요|인가요|죠)\??$/.test(ko)
    || (followUp && /^몇시\??$/.test(ko));
  const enTime = /\bwhat\s+time\b/.test(en)
    || /\bwhat('s| is)\s+the\s+time\b/.test(en)
    || /\bcurrent\s+time\b/.test(en);

  if (zhWeekday || koWeekday || enWeekday) return { kind: "weekday", dayRef };
  if (zhDate || koDate || enDate) return { kind: "date", dayRef };
  if (zhMonth || koMonth || enMonth) return { kind: "month", dayRef: "today" };
  if (zhYear || koYear || enYear) return { kind: "year", dayRef: "today" };
  if (zhTime || koTime || enTime) return { kind: "time", dayRef: "today" };
  return null;
}

/** @param {"zh"|"ko"|"en"} lang */
function dayLabel(lang, dayRef) {
  if (dayRef === "yesterday") {
    if (lang === "ko") return "어제는";
    if (lang === "en") return "Yesterday was";
    return "昨天是";
  }
  if (dayRef === "tomorrow") {
    if (lang === "ko") return "내일은";
    if (lang === "en") return "Tomorrow will be";
    return "明天是";
  }
  if (lang === "ko") return "오늘은";
  if (lang === "en") return "Today is";
  return "今天是";
}

/** @param {ClockHit|string} kindOrHit */
export function formatClockAnswer(kindOrHit, lang, instant = new Date()) {
  const hit = typeof kindOrHit === "string" ? { kind: kindOrHit, dayRef: "today" } : kindOrHit;
  const { kind } = hit;
  const dayRef = hit.dayRef || "today";
  const answerLang = lang === "ko" ? "ko" : lang === "en" ? "en" : "zh";
  const refInstant = dayRef === "today" ? instant : addSeoulDays(instant, dayRef === "yesterday" ? -1 : 1);
  const p = partsFromInstant(refInstant);
  const prefix = dayLabel(answerLang, dayRef);

  if (kind === "weekday") {
    if (answerLang === "ko") return withFootnote(`${prefix} ${p.weekdayKo}입니다.`, answerLang);
    if (answerLang === "en") return withFootnote(`${prefix} ${p.weekdayEn}.`, answerLang);
    return withFootnote(`${prefix}${p.weekdayZh}。`, answerLang);
  }
  if (kind === "date") {
    if (answerLang === "ko") {
      return withFootnote(`${prefix} ${p.year}년 ${Number(p.month)}월 ${Number(p.day)}일입니다.`, answerLang);
    }
    if (answerLang === "en") {
      return withFootnote(`${prefix} ${p.year}-${p.month}-${p.day}.`, answerLang);
    }
    return withFootnote(`${prefix}${p.year}年${Number(p.month)}月${Number(p.day)}日。`, answerLang);
  }
  if (kind === "month") {
    if (answerLang === "ko") {
      return withFootnote(`지금은 ${p.year}년 ${Number(p.month)}월입니다.`, answerLang);
    }
    if (answerLang === "en") {
      return withFootnote(`It is ${p.year}-${p.month} now.`, answerLang);
    }
    return withFootnote(`现在是${p.year}年${Number(p.month)}月。`, answerLang);
  }
  if (kind === "year") {
    if (answerLang === "ko") return withFootnote(`올해는 ${p.year}년입니다.`, answerLang);
    if (answerLang === "en") return withFootnote(`The year is ${p.year}.`, answerLang);
    return withFootnote(`现在是${p.year}年。`, answerLang);
  }
  if (answerLang === "ko") {
    return withFootnote(`지금은 ${Number(p.hour)}시 ${Number(p.minute)}분입니다.`, answerLang);
  }
  if (answerLang === "en") {
    return withFootnote(`It is ${p.hour}:${p.minute} now.`, answerLang);
  }
  return withFootnote(`现在是${p.hour}:${p.minute}。`, answerLang);
}

export function answerLangForClock(text, uiLang) {
  const en = compactEn(text);
  const ko = compactKo(text);
  if (/[a-z]/.test(en) && /\b(what|time|date|day|month|year|today|tomorrow|yesterday)\b/.test(en)) {
    return "en";
  }
  if (/[가-힣]/.test(ko) && /(요일|며칠|몇\s*시|몇\s*월|몇\s*년|날짜|지금|오늘|어제|내일)/.test(ko)) {
    return "ko";
  }
  return uiLang === "ko" ? "ko" : "zh";
}

/**
 * @param {string} text
 * @param {"zh"|"ko"} uiLang
 * @param {Date|number} [instant]
 * @param {unknown[]} [history]
 */
export function localClockAnswer(text, uiLang, instant = new Date(), history = []) {
  const hit = classifyClockQuestion(text, history);
  if (!hit) return null;
  const answerLang = answerLangForClock(text, uiLang);
  return formatClockAnswer(hit, answerLang, instant);
}

/** @param {"zh"|"ko"|"en"} lang @param {Date|number} [instant] */
export function seoulContextBlock(lang, instant = new Date()) {
  const p = partsFromInstant(instant);
  if (lang === "ko") {
    return [
      "시간 기준:",
      `- 한국 표준시(${SEOUL_TZ}) 기준 현재 날짜·요일·시각: ${p.year}-${p.month}-${p.day}, ${p.weekdayKo}, ${p.hour}:${p.minute}.`,
      `- 반드시 위 시각의 연도 ${p.year}년을 사용한다. 2023년 등 다른 연도를 절대 말하지 않는다.`,
      '- 사용자가 "오늘", "지금", 요일·날짜·월·연도·시각을 물으면 위 시각을 기준으로 답한다.',
    ].join("\n");
  }
  if (lang === "en") {
    return [
      "Time baseline:",
      `- Current date, weekday, and time in Korea Standard Time (${SEOUL_TZ}): ${p.year}-${p.month}-${p.day}, ${p.weekdayEn}, ${p.hour}:${p.minute}.`,
      `- Always use year ${p.year}; never say 2023 or another wrong year.`,
      '- For "today", "now", weekday, date, month, year, or clock questions, answer from this timestamp.',
    ].join("\n");
  }
  return [
    "时间基准:",
    `- 韩国标准时（${SEOUL_TZ}）当前日期、星期与时间：${p.year}-${p.month}-${p.day}，${p.weekdayZh}，${p.hour}:${p.minute}。`,
    `- 必须使用以上年份 ${p.year} 年作答，严禁说成 2023 年或其他错误年份。`,
    "- 用户问“今天”“现在”、星期、日期、月份、年份或时刻时，一律按以上时间作答。",
  ].join("\n");
}

export function seoulParts(instant = new Date()) {
  return partsFromInstant(instant);
}