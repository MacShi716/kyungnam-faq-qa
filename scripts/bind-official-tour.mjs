// Binds directory rows to OSM outlines using the official kyungnam.ac.kr campus-tour markers.
// Source: https://www.kyungnam.ac.kr/ko/8013/subview.do (캠퍼스투어, Kakao marker per building).
// Only binds when the official marker lies inside the outline. Never binds the reserved ids.
import fs from "node:fs";

const poiPath = new URL("../assets/map/campus-poi-directory.json", import.meta.url);
const osmPath = new URL("../assets/map/osm-buildings.json", import.meta.url);
const markersPath = new URL("../docs/official-campus-tour-markers.json", import.meta.url);

// 1035936806 stays unbound (no FAQ). 1064495988 is an unnamed dormitory that no official marker or map number covers.
export const RESERVED_OSM_IDS = [1035936806, 1064495988];
export const TOUR_URL = "https://www.kyungnam.ac.kr/ko/8013/subview.do";
export const TOUR_BINDINGS = [
  { faqId: "F54", tour: "혁신융합관", osmId: 1062071802, osmNameKo: "생활과학관" },
  { faqId: "F56", tour: "보건의료관", osmId: 1062070770, osmNameKo: "산학협력관" },
  { faqId: "F61", tour: "제2경영관", osmId: 1062063659, osmNameKo: "제2경상관" },
  { faqId: "F66", tour: "한마관", osmId: 1061923278, osmNameKo: "경남대학교박물관" },
  { faqId: "F73", tour: "제3한마생활관", osmId: 1062066666, osmNameKo: "" },
  // Opened after Malcoam sent the official on-campus map (경남대학교 안내도): numbers 25, 30 and 7.
  {
    faqId: "F65", tour: "제1경영관", osmId: 1061922824, osmNameKo: "",
    note: {
      zh: "位置依据：官网校园导览的「제1경영관」标记落在这栋楼的轮廓内，位置也与校内导览图 25 号一致（中央图书馆与汉马馆之间）。这个轮廓在 OSM 里没有名称。",
      ko: "위치 근거: 공식 캠퍼스투어의 '제1경영관' 표시가 이 건물 윤곽 안에 있으며, 교내 안내도 25번처럼 중앙도서관과 한마관 사이에 있습니다. OSM에는 이름이 없는 윤곽입니다.",
      en: "Location: the official campus-tour marker for Business Building 1 lies inside this outline, and it sits between the Central Library and Hanma Hall as on campus map no. 25. The outline has no name in OpenStreetMap.",
    },
  },
  {
    faqId: "F70", tour: "체육관", osmId: 1062066160, osmNameKo: "",
    note: {
      zh: "位置依据：官网校园导览的「체육관」标记落在这栋楼的轮廓内，对应校内导览图 30 号。这个轮廓在 OSM 里没有名称，只标了健身场馆（fitness centre）用途。",
      ko: "위치 근거: 공식 캠퍼스투어의 '체육관' 표시가 이 건물 윤곽 안에 있으며 교내 안내도 30번에 해당합니다. OSM에는 이름 없이 피트니스 시설(fitness centre) 용도만 표기된 윤곽입니다.",
      en: "Location: the official campus-tour marker for the Gymnasium lies inside this outline (campus map no. 30). The outline has no name in OpenStreetMap, only a fitness-centre use tag.",
    },
  },
  {
    faqId: "F48", tour: "국제어학관", osmId: 1062069659, osmNameKo: "",
    note: {
      zh: "位置依据：官网校园导览的「국제어학관」标记落在这栋楼的轮廓内，对应校内导览图 7 号。OSM 在同一个轮廓上标注了庆南银行（BNK Kyongnam Bank）网点，所以庆南银行就在这栋国际语学馆里；营业时间和所在楼层尚未核实。",
      ko: "위치 근거: 공식 캠퍼스투어의 '국제어학관' 표시가 이 건물 윤곽 안에 있으며 교내 안내도 7번에 해당합니다. OSM은 같은 윤곽에 경남은행(BNK Kyongnam Bank) 지점을 표기하므로 경남은행은 이 국제어학관 건물 안에 있습니다. 영업시간과 층은 확인하지 못했습니다.",
      en: "Location: the official campus-tour marker for the International Language Center lies inside this outline (campus map no. 7). OpenStreetMap labels the same outline as a Kyungnam Bank (BNK Kyongnam Bank) branch, so the bank is inside this building; its hours and floor are not verified.",
    },
  },
];

export function toXZ(projection, lat, lon) {
  return [(lon - projection.originLon) * projection.metersPerDegLon, -(lat - projection.originLat) * projection.metersPerDegLat];
}

export function inRing(x, z, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

function main() {
  const poi = JSON.parse(fs.readFileSync(poiPath, "utf8"));
  const osm = JSON.parse(fs.readFileSync(osmPath, "utf8"));
  const markers = JSON.parse(fs.readFileSync(markersPath, "utf8")).markers;
  for (const bind of TOUR_BINDINGS) {
    if (RESERVED_OSM_IDS.includes(bind.osmId)) throw new Error("reserved id " + bind.osmId);
    const marker = markers.find((m) => m.nameKo === bind.tour);
    const way = osm.buildings.find((b) => b.osmId === bind.osmId);
    const [x, z] = toXZ(osm.projection, marker.lat, marker.lon);
    if (!inRing(x, z, way.footprintXZ)) throw new Error(bind.tour + " marker is outside " + bind.osmId);
    const entry = poi.entries.find((e) => e.faqId === bind.faqId);
    entry.osmBuildingIds = [bind.osmId];
    entry.spatialStatus = "mapped";
    entry.officialTourMarker = { lat: marker.lat, lon: marker.lon, url: TOUR_URL, checkedAt: "2026-12-12" };
    if (!entry.sourceUrls.includes(TOUR_URL)) entry.sourceUrls.push(TOUR_URL);
    if (!entry.officialUrls.some((u) => u.url === TOUR_URL)) {
      entry.officialUrls.push({ labelZh: "官网校园导览（캠퍼스투어）", labelKo: "공식 캠퍼스투어", labelEn: "Official campus tour", url: TOUR_URL });
    }
    entry.provenance = "Official kyungnam.ac.kr campus-tour marker lies inside this OSM outline (checked 2026-12-12)";
    if (bind.note) {
      entry.locationNoteZh = bind.note.zh;
      entry.locationNoteKo = bind.note.ko;
      entry.locationNoteEn = bind.note.en;
      delete entry.osmOldNameKo;
    } else if (bind.osmNameKo && bind.osmNameKo !== bind.tour) {
      entry.osmOldNameKo = bind.osmNameKo;
      entry.locationNoteZh = "位置依据：官网校园导览的「" + bind.tour + "」标记落在这栋楼的轮廓内（OSM 旧名「" + bind.osmNameKo + "」）。";
      entry.locationNoteKo = "위치 근거: 공식 캠퍼스투어의 '" + bind.tour + "' 표시가 이 건물 윤곽 안에 있습니다 (OSM 옛 이름 '" + bind.osmNameKo + "').";
      entry.locationNoteEn = "Location: the official campus-tour marker for " + entry.nameEn + " lies inside this outline (older map name differs).";
    } else {
      entry.locationNoteZh = "位置依据：官网校园导览的「" + bind.tour + "」标记落在这栋楼的轮廓内。";
      entry.locationNoteKo = "위치 근거: 공식 캠퍼스투어의 '" + bind.tour + "' 표시가 이 건물 윤곽 안에 있습니다.";
      entry.locationNoteEn = "Location: the official campus-tour marker for " + entry.nameEn + " lies inside this outline.";
    }
  }
  const OSM_NOTES = {
    "OSM-1062071802": ["혁신융합관", "创新融合馆"],
    "OSM-1062063659": ["제2경영관", "第二经营馆"],
  };
  for (const [id, [ko, zh]] of Object.entries(OSM_NOTES)) {
    const entry = poi.entries.find((e) => e.entryId === id);
    entry.osmBuildingIds = [];
    entry.textZh = entry.summaryZh = "这是 OSM 里的旧楼名。官网校园导览把「" + ko + "」标在这栋楼上，地图上按" + zh + "（" + ko + "）显示。";
    entry.textKo = entry.summaryKo = "OSM의 옛 건물명입니다. 공식 캠퍼스투어는 이 건물을 '" + ko + "'(으)로 표시하므로 지도에서는 " + ko + "(으)로 보여 줍니다.";
    entry.verificationLevel = "osm-old-name";
    entry.sourceUrls = [TOUR_URL];
  }
  const bank = poi.entries.find((e) => e.entryId === "OSM-1062069659");
  bank.osmBuildingIds = [1062069659];
  bank.parentEntryId = "F48";
  bank.textZh = bank.summaryZh = "OpenStreetMap 在国际语学馆（地图 7 号）这栋楼的轮廓上标注了庆南银行（BNK Kyongnam Bank）网点。营业时间、电话和楼层尚未核实，未填写。";
  bank.textKo = bank.summaryKo = "OpenStreetMap은 국제어학관(캠퍼스맵 7번) 건물 윤곽에 경남은행(BNK Kyongnam Bank) 지점을 표기합니다. 영업시간·전화·층은 확인하지 못해 넣지 않았습니다.";
  bank.sourceUrls = ["https://www.openstreetmap.org/way/1062069659", TOUR_URL];
  bank.provenance = "OpenStreetMap name tag for the bank branch; the outline is the 국제어학관 (official campus-tour marker inside, checked 2026-12-13)";
  bank.verificationLevel = "osm-bank-in-international-language-center";
  fs.writeFileSync(poiPath, JSON.stringify(poi, null, 2) + "\n");
  console.log("bound", TOUR_BINDINGS.length);
}

if (import.meta.url === new URL(process.argv[1], "file://").href) main();
