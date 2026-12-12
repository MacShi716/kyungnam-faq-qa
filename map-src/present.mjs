/** Directory titles, FAQ buttons, and official-link labels. No DOM, no network. */

const GENERIC_LINK = new Set(["官方说明", "공식 안내", ""]);

const PAGE_LABEL = {
  4218: ["交通指南", "찾아오시는 길"],
  6382: ["楼层配置 ko/6382", "층별 안내 ko/6382"],
  6347: ["楼栋介绍 ko/6347", "건물 안내 ko/6347"],
  6373: ["生活设施 ko/6373", "생활 시설 ko/6373"],
  6362: ["校园设施 ko/6362", "캠퍼스 시설 ko/6362"],
  6365: ["学生服务 ko/6365", "학생 서비스 ko/6365"],
  6338: ["学院介绍 ko/6338", "단과 안내 ko/6338"],
  6398: ["行政办公 ko/6398", "행정 안내 ko/6398"],
  6388: ["场馆介绍 ko/6388", "시설 안내 ko/6388"],
  6392: ["场馆介绍 ko/6392", "시설 안내 ko/6392"],
  4424: ["学事指南 ko/4424", "학사 안내 ko/4424"],
  4311: ["校园生活 ko/4311", "대학 생활 ko/4311"],
  4331: ["校园服务 ko/4331", "캠퍼스 서비스 ko/4331"],
};

const SECTION_LABEL = {
  dorm: ["宿舍官网", "기숙사 안내"],
  museum: ["博物馆官网", "박물관 안내"],
  international: ["国际交流官网", "국제교류 안내"],
  library: ["图书馆页面", "도서관 안내"],
  ipsi: ["招生官网", "입학 안내"],
  cge: ["大学院官网", "대학원 안내"],
  ige: ["国际研究生院", "국제대학원 안내"],
};

export function displayTitle(entry, lang) {
  if (!entry) return "";
  if (entry.faqId === "F41") {
    return lang === "en" ? "Kyungnam University (address & main phone)" : lang === "ko" ? "경남대학교 (주소·대표전화)" : "庆南大学（地址与总机）";
  }
  if (lang === "en") return entry.labelEn || entry.nameEn || entry.labelKo || entry.nameKo || "";
  if (lang === "ko") return entry.labelKo || entry.nameKo || "";
  return entry.labelZh || entry.nameZh || "";
}

/** Numeric OSM way ids stay numbers. Schematic ids such as changjo-43 stay strings. */
export function buildingIdOf(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value == null) return "";
  const text = String(value);
  if (/^\d+$/.test(text)) return Number(text);
  return text;
}

export function sameBuildingId(a, b) {
  if (a == null || b == null || a === "" || b === "") return false;
  return buildingIdOf(a) === buildingIdOf(b);
}

/** A directory row has a drawn mesh when it is OSM-mapped or bound to a schematic footprint. */
export function hasMesh(entry) {
  if (!entry) return false;
  if (entry.spatialStatus === "schematic-mapped" && entry.schematicBuildingId) return true;
  return entry.spatialStatus === "mapped" && (entry.osmBuildingIds || []).length > 0;
}

/** True only while 创造馆 / 国际处 still have no host mesh. */
export function showsNoMesh(entry) {
  if (!entry || hasMesh(entry)) return false;
  return entry.faqId === "F83" || entry.faqId === "F86";
}

export function entriesForBuilding(entries, buildingId) {
  const key = buildingIdOf(buildingId);
  if (key === "") return [];
  return (entries || []).filter((entry) => {
    if (entry.schematicBuildingId && buildingIdOf(entry.schematicBuildingId) === key) return true;
    return (entry.osmBuildingIds || []).some((id) => buildingIdOf(id) === key);
  });
}

export function directoryRank(entry) {
  if (hasMesh(entry) || (entry.osmBuildingIds || []).length || entry.spatialStatus === "mapped") return 0;
  if (entry.faqId === "F41") return 2;
  return 1;
}

export function faqButtonLabel(entry, lang) {
  const name = displayTitle(entry, lang);
  return lang === "zh" ? `FAQ：${name}` : `FAQ: ${name}`;
}

export function officialLinkLabel(link, entry, lang) {
  const raw = lang === "en" ? (link.labelEn || "") : lang === "ko" ? (link.labelKo || "") : (link.labelZh || "");
  if (raw && !GENERIC_LINK.has(raw)) return raw;
  let parsed = null;
  try { parsed = new URL(link.url); } catch (e) { parsed = null; }
  const place = displayTitle(entry, lang);
  if (!parsed) return raw || (link.url || place);
  const host = parsed.hostname.replace(/^www\./, "");
  const parts = parsed.pathname.split("/").filter(Boolean);
  const pageId = parts.find((part) => /^\d+$/.test(part));
  const section = parts[0] && parts[0] !== "ko" ? parts[0] : host.split(".")[0];
  let detail = "";
  if (pageId && PAGE_LABEL[pageId]) detail = PAGE_LABEL[pageId][lang !== "zh" ? 1 : 0];
  else if (SECTION_LABEL[section]) detail = SECTION_LABEL[section][lang !== "zh" ? 1 : 0];
  else detail = pageId ? `${host}/${pageId}` : host;
  if (lang === "en" && (PAGE_LABEL[pageId] || SECTION_LABEL[section])) detail = "official page (" + detail + ")";
  return place ? `${place} · ${detail}` : detail;
}
