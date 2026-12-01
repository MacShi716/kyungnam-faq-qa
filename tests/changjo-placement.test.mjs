import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { CHANGJO_SCHEMATIC_ID, RED_OSM_ID, buildingKind } from "../map-src/colors.mjs";
import { pointInRing, ringCentroid, signedArea } from "../map-src/placement.mjs";
import { entriesForBuilding, hasMesh, showsNoMesh } from "../map-src/present.mjs";
import { footprintShell } from "../map-src/scene-dress.mjs";

const poi = JSON.parse(fs.readFileSync(new URL("../assets/map/campus-poi-directory.json", import.meta.url), "utf8"));
const osm = JSON.parse(fs.readFileSync(new URL("../assets/map/osm-buildings.json", import.meta.url), "utf8"));
const schematic = JSON.parse(fs.readFileSync(new URL("../assets/map/schematic-buildings.json", import.meta.url), "utf8"));

const REJECTED_OSM_IDS = [1062069659, 1061922824, 1061923278, 1062066160];

test("changjo-43 is a closed schematic ring around the official marker", () => {
  assert.equal(schematic.notOsm, true);
  assert.equal(schematic.notOdbl, true);
  assert.equal(schematic.license.includes("ODbL-1.0"), false);
  assert.equal(schematic.buildings.length, 1);
  const building = schematic.buildings[0];
  assert.equal(building.id, CHANGJO_SCHEMATIC_ID);
  assert.equal(building.osmId, null);
  assert.equal(Number.isFinite(building.osmId), false);
  assert.equal(building.nameKo, "창조관");
  assert.equal(building.nameZh, "创造馆");
  assert.ok(building.footprintXZ.length >= 4);
  const ring = building.footprintXZ;
  const first = ring[0];
  const last = ring[ring.length - 1];
  assert.deepEqual(first, last);
  assert.ok(signedArea(ring) > 6000);
  const [x, z] = building.officialMarker.xz;
  assert.equal(pointInRing(x, z, ring), true);
  assert.deepEqual(building.labelAnchorXZ, [-17.06, -66.01]);
  assert.equal(building.officialMarker.lat, 35.18209224201133);
  assert.equal(building.officialMarker.lon, 128.5534323395435);
  const built = footprintShell(ring, { baseY: 10, roofY: 24, skirtBottomY: 4 });
  assert.ok(built.walls.pos.length >= 9);
  assert.ok(built.open.length >= 3);
  for (const id of REJECTED_OSM_IDS) {
    const other = osm.buildings.find((item) => item.osmId === id);
    assert.ok(other, String(id));
    const center = ringCentroid(other.footprintXZ);
    assert.equal(pointInRing(center.x, center.z, ring), false, String(id));
  }
  const design = osm.buildings.find((item) => item.osmId === RED_OSM_ID);
  const designCenter = ringCentroid(design.footprintXZ);
  assert.equal(pointInRing(designCenter.x, designCenter.z, ring), false);
  assert.equal(osm.buildings.length, 25);
});

test("changjo is the red host for 国际处 and unnamed OSM ways stay neutral", () => {
  assert.equal(buildingKind(CHANGJO_SCHEMATIC_ID, true), "red");
  assert.equal(buildingKind(CHANGJO_SCHEMATIC_ID, false), "neutral");
  assert.equal(buildingKind(1062069659, false), "neutral");
  assert.equal(buildingKind(RED_OSM_ID, true), "red");
  const f83 = poi.entries.find((entry) => entry.faqId === "F83");
  const f86 = poi.entries.find((entry) => entry.faqId === "F86");
  assert.equal(hasMesh(f83), true);
  assert.equal(hasMesh(f86), true);
  assert.equal(showsNoMesh(f83), false);
  assert.equal(showsNoMesh(f86), false);
  const hosted = entriesForBuilding(poi.entries, CHANGJO_SCHEMATIC_ID).map((entry) => entry.faqId);
  assert.deepEqual(hosted, ["F83", "F86"]);
  assert.equal(entriesForBuilding(poi.entries, 1062069659).length, 0);
  const design = entriesForBuilding(poi.entries, RED_OSM_ID).map((entry) => entry.faqId);
  assert.ok(design.includes("F76"));
  assert.ok(design.includes("F85"));
  assert.equal(design.includes("F83"), false);
  assert.equal(design.includes("F86"), false);
  assert.deepEqual(poi.entries.find((entry) => entry.faqId === "F76").osmBuildingIds, [RED_OSM_ID]);
  assert.deepEqual(poi.entries.find((entry) => entry.entryId === "POI-MUSEUM").osmBuildingIds, [1062065818]);
});
