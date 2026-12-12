import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { RESERVED_OSM_IDS, TOUR_BINDINGS, TOUR_URL, inRing, toXZ } from "../scripts/bind-official-tour.mjs";
import { buildingKind } from "../map-src/colors.mjs";
import { entriesForBuilding, hasMesh } from "../map-src/present.mjs";

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), "utf8"));
const poi = read("../assets/map/campus-poi-directory.json");
const osm = read("../assets/map/osm-buildings.json");
const markers = read("../docs/official-campus-tour-markers.json").markers;

test("official campus-tour markers sit inside every bound outline", () => {
  for (const bind of TOUR_BINDINGS) {
    const m = markers.find((x) => x.nameKo === bind.tour);
    const way = osm.buildings.find((b) => b.osmId === bind.osmId);
    const [x, z] = toXZ(osm.projection, m.lat, m.lon);
    assert.ok(inRing(x, z, way.footprintXZ), bind.tour);
    const entry = poi.entries.find((e) => e.faqId === bind.faqId);
    assert.deepEqual(entry.osmBuildingIds, [bind.osmId]);
    assert.equal(hasMesh(entry), true);
    assert.equal(buildingKind(bind.osmId, true), "mapped");
    assert.ok(entry.officialUrls.some((u) => u.url === TOUR_URL));
    for (const k of ["locationNoteZh", "locationNoteKo", "locationNoteEn"]) assert.ok(entry[k], bind.faqId + k);
    assert.equal(/[\u3400-\u9fff\uac00-\ud7af]/.test(entry.locationNoteEn), false);
  }
});

test("official markers also confirm the earlier name bindings", () => {
  const known = { "본관": 1062064821, "고운관": 1062064428, "제1공학관": 1062065374, "중앙도서관": 1061922793, "법정관": 1061922762, "한마미래관": 1062065818, "디자인관": 1062073167, "문무관": 1062066249, "제1한마생활관": 1061923876, "제5공학관": 1062070057, "제4공학관": 1062070303, "건강과학관": 1062070428 };
  for (const [name, id] of Object.entries(known)) {
    const m = markers.find((x) => x.nameKo === name);
    const way = osm.buildings.find((b) => b.osmId === id);
    const [x, z] = toXZ(osm.projection, m.lat, m.lon);
    assert.ok(inRing(x, z, way.footprintXZ), name);
  }
});

test("reserved outlines stay unbound and the old museum outline now shows 한마관", () => {
  for (const id of RESERVED_OSM_IDS.filter((id) => id !== 1062069659)) assert.equal(entriesForBuilding(poi.entries, id).length, 0, String(id));
  const bank = entriesForBuilding(poi.entries, 1062069659);
  assert.deepEqual(bank.map((e) => e.entryId), ["OSM-1062069659"]);
  assert.equal(bank[0].faqId, "");
  assert.deepEqual(entriesForBuilding(poi.entries, 1061923278).map((e) => e.faqId), ["F66"]);
  assert.deepEqual(entriesForBuilding(poi.entries, 1062065818).map((e) => e.faqId || e.entryId).sort(), ["F69", "POI-MUSEUM"]);
  assert.deepEqual(entriesForBuilding(poi.entries, 1062073167).map((e) => e.faqId).sort(), ["F76", "F85"]);
  assert.equal(entriesForBuilding(poi.entries, 1064495988).length, 0);
});
