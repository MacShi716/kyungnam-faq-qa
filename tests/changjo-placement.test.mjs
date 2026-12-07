import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { CHANGJO_SCHEMATIC_ID, RED_OSM_ID, buildingKind } from "../map-src/colors.mjs";
import { pointInRing, ringCentroid, signedArea } from "../map-src/placement.mjs";
import { entriesForBuilding, hasMesh, showsNoMesh } from "../map-src/present.mjs";
import { footprintShell } from "../map-src/scene-dress.mjs";

const poi = JSON.parse(fs.readFileSync(new URL("../assets/map/campus-poi-directory.json", import.meta.url), "utf8"));
const osm = JSON.parse(fs.readFileSync(new URL("../assets/map/osm-buildings.json", import.meta.url), "utf8"));
const layers = JSON.parse(fs.readFileSync(new URL("../assets/map/osm-campus-layers.json", import.meta.url), "utf8"));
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
  assert.ok(signedArea(ring) > 4000);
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

function segmentDistance(p, a, b) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}

function segmentsCross(a, b, c, d) {
  const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
}

test("changjo-43 stays inside its road block and off every OSM building", () => {
  const ring = schematic.buildings[0].footprintXZ;
  let clearance = Infinity;
  for (const road of layers.roads) {
    const half = (road.widthM || 5) / 2;
    for (const point of road.points) assert.equal(pointInRing(point[0], point[1], ring), false, `road ${road.osmId} vertex inside`);
    for (let i = 0; i < ring.length - 1; i += 1) {
      for (let s = 0; s <= 20; s += 1) {
        const p = [ring[i][0] + ((ring[i + 1][0] - ring[i][0]) * s) / 20, ring[i][1] + ((ring[i + 1][1] - ring[i][1]) * s) / 20];
        for (let j = 0; j < road.points.length - 1; j += 1) clearance = Math.min(clearance, segmentDistance(p, road.points[j], road.points[j + 1]) - half);
      }
    }
  }
  assert.ok(clearance >= 3, `road clearance ${clearance.toFixed(2)} m`);
  for (const other of osm.buildings) {
    const footprint = other.footprintXZ;
    const center = ringCentroid(footprint);
    assert.equal(pointInRing(center.x, center.z, ring), false, String(other.osmId));
    for (const point of footprint) assert.equal(pointInRing(point[0], point[1], ring), false, String(other.osmId));
    for (let i = 0; i < ring.length - 1; i += 1) {
      for (let j = 0; j < footprint.length - 1; j += 1) {
        assert.equal(segmentsCross(ring[i], ring[i + 1], footprint[j], footprint[j + 1]), false, String(other.osmId));
      }
    }
  }
  const [cx, cz] = schematic.buildings[0].footprintCentroidXZ;
  let ax = 0;
  let az = 0;
  let twice = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const cross = ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    twice += cross;
    ax += (ring[i][0] + ring[i + 1][0]) * cross;
    az += (ring[i][1] + ring[i + 1][1]) * cross;
  }
  assert.ok(Math.hypot(ax / (3 * twice) - cx, az / (3 * twice) - cz) < 0.05);
  const building = schematic.buildings[0];
  assert.equal(building.osmId, null);
  assert.equal("osmBuildingIds" in building, false);
  assert.equal("osmIds" in building, false);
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
  const bankOnly = entriesForBuilding(poi.entries, 1062069659);
  assert.equal(bankOnly.length, 1);
  assert.equal(bankOnly[0].entryId, "OSM-1062069659");
  assert.equal(bankOnly[0].faqId, "");
  assert.equal(buildingKind(1062069659, true), "mapped");
  const design = entriesForBuilding(poi.entries, RED_OSM_ID).map((entry) => entry.faqId);
  assert.ok(design.includes("F76"));
  assert.ok(design.includes("F85"));
  assert.equal(design.includes("F83"), false);
  assert.equal(design.includes("F86"), false);
  assert.deepEqual(poi.entries.find((entry) => entry.faqId === "F76").osmBuildingIds, [RED_OSM_ID]);
  assert.deepEqual(poi.entries.find((entry) => entry.entryId === "POI-MUSEUM").osmBuildingIds, [1062065818]);
});
