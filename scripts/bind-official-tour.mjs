// Binds directory rows to OSM outlines using the official kyungnam.ac.kr campus-tour markers.
// Source: https://www.kyungnam.ac.kr/ko/8013/subview.do (캠퍼스투어, Kakao marker per building).
// Only binds when the official marker lies inside the outline. Never binds the reserved ids.
import fs from "node:fs";

const poiPath = new URL("../assets/map/campus-poi-directory.json", import.meta.url);
const osmPath = new URL("../assets/map/osm-buildings.json", import.meta.url);
const markersPath = new URL("../docs/official-campus-tour-markers.json", import.meta.url);

export const RESERVED_OSM_IDS = [1061922824, 1062066160, 1035936806, 1062069659];
export const TOUR_URL = "https://www.kyungnam.ac.kr/ko/8013/subview.do";
export const TOUR_BINDINGS = [
  { faqId: "F54", tour: "혁신융합관", osmId: 1062071802, osmNameKo: "생활과학관" },
  { faqId: "F56", tour: "보건의료관", osmId: 1062070770, osmNameKo: "산학협력관" },
  { faqId: "F61", tour: "제2경영관", osmId: 1062063659, osmNameKo: "제2경상관" },
  { faqId: "F66", tour: "한마관", osmId: 1061923278, osmNameKo: "경남대학교박물관" },
  { faqId: "F73", tour: "제3한마생활관", osmId: 1062066666, osmNameKo: "" },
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
    if (bind.osmNameKo && bind.osmNameKo !== bind.tour) {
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
  fs.writeFileSync(poiPath, JSON.stringify(poi, null, 2) + "\n");
  console.log("bound", TOUR_BINDINGS.length);
}

if (import.meta.url === new URL(process.argv[1], "file://").href) main();
