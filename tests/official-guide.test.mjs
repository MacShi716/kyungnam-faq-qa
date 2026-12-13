import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { SAENG_NOTE, TIMETABLE_CODES } from "../scripts/add-timetable-codes.mjs";
import { TOUR_BINDINGS, inRing, toXZ } from "../scripts/bind-official-tour.mjs";
import { NEUTRAL_OSM_IDS, buildingKind } from "../map-src/colors.mjs";
import { entriesForBuilding, hasMesh } from "../map-src/present.mjs";
import { blobMatchesQuery, entrySearchBlob, nameMatchesQuery, timetableCodeMatches } from "../map-src/search.mjs";

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), "utf8"));
const poi = read("../assets/map/campus-poi-directory.json");
const osm = read("../assets/map/osm-buildings.json");
const markers = read("../docs/official-campus-tour-markers.json").markers;
const byId = (id) => poi.entries.find((e) => e.entryId === id);
const CJK = /[\u3400-\u9fff]/;

const OPENED = [
  { entryId: "F65", osmId: 1061922824, mapNumber: 25, zh: "第一经营馆", ko: "제1경영관", en: "Business Building 1", tour: "제1경영관" },
  { entryId: "F70", osmId: 1062066160, mapNumber: 30, zh: "体育馆", ko: "체육관", en: "Gymnasium", tour: "체육관" },
  { entryId: "F48", osmId: 1062069659, mapNumber: 7, zh: "国际语学馆", ko: "국제어학관", en: "International Language Center", tour: "국제어학관" },
];

test("the three outlines Malcoam confirmed are bound with three-language details", () => {
  for (const o of OPENED) {
    const entry = byId(o.entryId);
    assert.deepEqual(entry.osmBuildingIds, [o.osmId]);
    assert.equal(entry.mapNumber, o.mapNumber);
    assert.equal(entry.nameZh, o.zh);
    assert.equal(entry.nameKo, o.ko);
    assert.equal(entry.nameEn, o.en);
    assert.equal(hasMesh(entry), true);
    assert.equal(buildingKind(o.osmId, true), "mapped");
    assert.equal(NEUTRAL_OSM_IDS.includes(o.osmId), false);
    for (const k of ["locationNoteZh", "locationNoteKo", "locationNoteEn"]) assert.ok(entry[k], o.entryId + k);
    assert.equal(CJK.test(entry.locationNoteEn), false);
    assert.equal(/[\uac00-\ud7af]/.test(entry.locationNoteEn), false);
    const way = osm.buildings.find((b) => b.osmId === o.osmId);
    const m = markers.find((x) => x.nameKo === o.tour);
    const [x, z] = toXZ(osm.projection, m.lat, m.lon);
    assert.ok(inRing(x, z, way.footprintXZ), o.tour);
  }
  assert.equal(TOUR_BINDINGS.filter((b) => OPENED.some((o) => o.osmId === b.osmId)).length, 3);
});

test("the international language center keeps the Kyungnam Bank fact", () => {
  const list = entriesForBuilding(poi.entries, 1062069659);
  assert.deepEqual(list.map((e) => e.faqId || e.entryId), ["F48", "OSM-1062069659"]);
  const f48 = byId("F48");
  assert.match(f48.locationNoteZh, /庆南银行/);
  assert.match(f48.locationNoteKo, /경남은행/);
  assert.match(f48.locationNoteEn, /Kyungnam Bank/);
  const bank = byId("OSM-1062069659");
  assert.equal(bank.nameKo, "경남은행");
  assert.match(bank.textZh, /国际语学馆/);
  assert.match(bank.textKo, /국제어학관/);
  const hit = (q) => poi.entries.filter((e) => blobMatchesQuery(entrySearchBlob(e), q)).map((e) => e.entryId);
  assert.ok(hit("庆南银行").includes("OSM-1062069659"));
  assert.ok(hit("국제어학관").includes("F48"));
});

test("hard boundaries stay put", () => {
  assert.equal(entriesForBuilding(poi.entries, 1035936806).length, 0);
  assert.equal(entriesForBuilding(poi.entries, 1064495988).length, 0);
  assert.deepEqual(NEUTRAL_OSM_IDS, [1064495988]);
  assert.deepEqual(entriesForBuilding(poi.entries, 1062065818).map((e) => e.faqId || e.entryId).sort(), ["F69", "POI-MUSEUM"]);
  assert.deepEqual(entriesForBuilding(poi.entries, 1062073167).map((e) => e.faqId).sort(), ["F76", "F85"]);
  const unnamed = osm.buildings.filter((b) => !entriesForBuilding(poi.entries, b.osmId).length).map((b) => b.osmId);
  assert.deepEqual(unnamed, [1064495988]);
});

test("all 19 official timetable abbreviations are stored once on the right building", () => {
  assert.equal(TIMETABLE_CODES.length, 19);
  const codes = poi.entries.filter((e) => e.timetableCode);
  assert.equal(codes.length, 19);
  assert.equal(new Set(codes.map((e) => e.timetableCode)).size, 19);
  const expect = { "산-00": "BUILDING-INDUSTRY-ACADEMY", "건-00": "F57", "성훈-00": "F55", "생-00": "F54", "2공-00": "F53", "1공-00": "BUILDING-ENGINEERING-1", "4공-00": "F58", "5공-00": "F59", "고운-00": "F51", "2경-00": "F61", "교-00": "F60", "법-00": "F63", "1경-00": "F65", "한-00": "F66", "국-00": "F48", "창-00": "F83", "문-00": "F74", "디-00": "F76", "예-00": "F80" };
  for (const [code, id] of Object.entries(expect)) assert.equal(byId(id).timetableCode, code, code);
  const names = { "산-00": "산학협력관", "건-00": "건강과학관", "성훈-00": "성훈관", "2공-00": "제2공학관", "1공-00": "제1공학관", "고운-00": "고운관", "2경-00": "제2경영관", "교-00": "교육관", "법-00": "법정관", "1경-00": "제1경영관", "한-00": "한마관", "국-00": "국제어학관", "창-00": "창조관", "문-00": "문무관", "디-00": "디자인관", "예-00": "예술관", "4공-00": "제4공학관", "5공-00": "제5공학관" };
  for (const [code, ko] of Object.entries(names)) assert.ok(byId(expect[code]).nameKo.includes(ko), code);
});

test("생-00 is linked to 혁신융합관 with the old name in all three languages", () => {
  const e = byId("F54");
  assert.equal(e.nameKo, "혁신융합관");
  assert.deepEqual(e.osmBuildingIds, [1062071802]);
  assert.match(e.timetableNoteZh, /生活科学馆/);
  assert.match(e.timetableNoteKo, /생활과학관/);
  assert.match(e.timetableNoteEn, /Human Ecology Hall/);
  assert.equal(CJK.test(SAENG_NOTE.en), false);
  assert.equal(/[\uac00-\ud7af]/.test(e.timetableNoteEn), false);
});

test("typing an abbreviation finds its building first", () => {
  const first = (q) => {
    const rows = poi.entries.filter((e) => timetableCodeMatches(e, q) || blobMatchesQuery(entrySearchBlob(e), q));
    const sorted = rows.map((e, i) => ({ e, i })).sort((a, b) => Number(!timetableCodeMatches(a.e, q)) - Number(!timetableCodeMatches(b.e, q)) || a.i - b.i);
    return sorted[0] && sorted[0].e.entryId;
  };
  const cases = { "1경": "F65", "1경-00": "F65", "1경-": "F65", "1경-101": "F65", "국": "F48", "국-00": "F48", "창": "F83", "문": "F74", "1공": "BUILDING-ENGINEERING-1", "1공-00": "BUILDING-ENGINEERING-1", "생": "F54", "생-00": "F54", "산": "BUILDING-INDUSTRY-ACADEMY", "2공": "F53", "2경": "F61", "성훈": "F55", "한": "F66", "디": "F76", "예": "F80", "건": "F57", "교": "F60", "법": "F63", "고운": "F51", "4공": "F58", "5공": "F59", " 1경 ": "F65" };
  for (const [q, id] of Object.entries(cases)) assert.equal(first(q), id, q);
  assert.equal(timetableCodeMatches(byId("F65"), "1공"), false);
  assert.equal(timetableCodeMatches(byId("F65"), "1경-x"), false);
  assert.equal(nameMatchesQuery(byId("F48"), "국"), true);
});
