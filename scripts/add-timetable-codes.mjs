// Writes the 19 official timetable building abbreviations (경남대학교 지도 Campus Map, "건물 약칭")
// into campus-poi-directory.json as entry.timetableCode ("<abbr>-00"). Search and detail cards read it.
import fs from "node:fs";

const poiPath = new URL("../assets/map/campus-poi-directory.json", import.meta.url);

/** [entryId, code, 한글 building name on the official abbreviation sheet] */
export const TIMETABLE_CODES = [
  ["BUILDING-INDUSTRY-ACADEMY", "산-00", "산학협력관"],
  ["F57", "건-00", "건강과학관"],
  ["F55", "성훈-00", "성훈관(제3공학관)"],
  ["F54", "생-00", "생활과학관 (현 혁신융합관)"],
  ["F53", "2공-00", "제2공학관"],
  ["BUILDING-ENGINEERING-1", "1공-00", "제1공학관"],
  ["F58", "4공-00", "제4공학관"],
  ["F59", "5공-00", "제5공학관"],
  ["F51", "고운-00", "고운관"],
  ["F61", "2경-00", "제2경영관"],
  ["F60", "교-00", "교육관"],
  ["F63", "법-00", "법정관"],
  ["F65", "1경-00", "제1경영관"],
  ["F66", "한-00", "한마관"],
  ["F48", "국-00", "국제어학관"],
  ["F83", "창-00", "창조관"],
  ["F74", "문-00", "문무관"],
  ["F76", "디-00", "디자인관"],
  ["F80", "예-00", "예술관"],
];

export const SAENG_NOTE = {
  zh: "「生」是旧称生活科学馆（생활과학관）的课表缩写；该楼 2026 年现名创新融合馆（혁신융합관），课表上仍写 생-00。",
  ko: "'생'은 옛 이름 생활과학관의 시간표 약칭입니다. 이 건물은 2026년 현재 혁신융합관이며 시간표에는 여전히 생-00으로 적습니다.",
  en: "The code is the old abbreviation of Human Ecology Hall (the previous name of this building, now Innovation Convergence Hall). Timetables still use it.",
};

function main() {
  const poi = JSON.parse(fs.readFileSync(poiPath, "utf8"));
  for (const [entryId, code] of TIMETABLE_CODES) {
    const entry = poi.entries.find((e) => e.entryId === entryId);
    if (!entry) throw new Error("missing entry " + entryId);
    entry.timetableCode = code;
    if (entryId === "F54") {
      entry.timetableNoteZh = SAENG_NOTE.zh;
      entry.timetableNoteKo = SAENG_NOTE.ko;
      entry.timetableNoteEn = SAENG_NOTE.en;
    }
  }
  fs.writeFileSync(poiPath, JSON.stringify(poi, null, 2) + "\n");
  console.log("timetable codes", TIMETABLE_CODES.length);
}

if (import.meta.url === new URL(process.argv[1], "file://").href) main();
