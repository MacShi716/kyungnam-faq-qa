import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { TREE_KINDS, placeTrees } from "../map-src/dressing.mjs";
import { openRing, pointInRing } from "../map-src/placement.mjs";
import {
  STAIR_SLOPE_DEG,
  distToLine,
  distToRing,
  makeGround,
  planWalkways,
  roadClass,
  walkwayLines,
} from "../map-src/scenery.mjs";

const read = (name) => JSON.parse(fs.readFileSync(new URL("../assets/map/" + name, import.meta.url), "utf8"));
const terrain = read("campus-terrain.json");
const layers = read("osm-campus-layers.json");
const osm = read("osm-buildings.json");
const schematic = read("schematic-buildings.json");
const buildings = osm.buildings.concat((schematic.buildings || []).map((b) => ({ osmId: b.id, footprintXZ: b.footprintXZ })).filter((b) => Array.isArray(b.footprintXZ)));
const ground = makeGround(terrain);
const plan = planWalkways({ terrain, buildings, layers, ground });
const trees = placeTrees({ terrain, buildings, layers, walks: walkwayLines(plan) });

test("roads split into a major artery class and campus lanes", () => {
  const classes = layers.roads.map((road) => roadClass(road.subtype));
  assert.equal(classes.filter((c) => c === "major").length, 8);
  assert.ok(classes.filter((c) => c === "minor").length >= 70);
});

test("hillside stairs: many flights, steep, monotonic, never under the drawn hill", () => {
  assert.ok(plan.stairs.length >= 20, String(plan.stairs.length));
  const steps = plan.stairs.reduce((sum, f) => sum + f.steps.length, 0);
  assert.ok(steps >= 250, String(steps));
  for (const f of plan.stairs) {
    assert.ok(f.slopeDeg >= STAIR_SLOPE_DEG - 0.01, String(f.slopeDeg));
    let prev = -Infinity;
    for (const step of f.steps) {
      assert.ok(step.top >= prev - 1e-9);
      assert.ok(step.bottom < step.top);
      const s = (step.s0 + step.s1) / 2;
      const x = f.lo[0] + f.dir[0] * s;
      const z = f.lo[1] + f.dir[1] * s;
      assert.ok(step.top >= ground(x, z) + 0.04, "step buried");
      assert.ok(step.top - ground(x, z) < 2.2, "step floating");
      prev = step.top;
    }
  }
});

test("stairs and walks stay out of buildings, roads, water, and pitches", () => {
  const rings = buildings.map((b) => openRing(b.footprintXZ));
  const pitches = layers.pitches.filter((p) => p.subtype !== "park").map((p) => openRing(p.points));
  const lines = [...plan.stairs.filter((f) => f.kind !== "footway").map((f) => [f.lo, f.hi]), ...plan.walks.map((w) => w.points)];
  assert.ok(plan.walks.length >= 10, String(plan.walks.length));
  for (const [a, b] of lines) {
    for (let t = 0.05; t <= 0.951; t += 0.05) {
      const x = a[0] + (b[0] - a[0]) * t;
      const z = a[1] + (b[1] - a[1]) * t;
      assert.ok(rings.every((ring) => !pointInRing(x, z, ring)), "inside a building");
      assert.ok(pitches.every((ring) => !pointInRing(x, z, ring)), "on a pitch");
      assert.ok(layers.water.every((w) => !pointInRing(x, z, openRing(w.points))), "in the lake");
      for (const road of layers.roads) assert.ok(distToLine(x, z, road.points) > (road.widthM || 4) / 2, "on a road");
    }
  }
});

test("trees: three times denser, three kinds, never in buildings, roads, walks, stairs, pitches, or water", () => {
  assert.ok(trees.length >= 1200, String(trees.length));
  for (const kind of TREE_KINDS) assert.ok(trees.some((tree) => tree.kind === kind), kind);
  assert.ok(new Set(trees.map((t) => t.scale.toFixed(1))).size >= 5, "varied heights");
  const lines = walkwayLines(plan);
  for (const tree of trees) {
    for (const b of buildings) assert.ok(distToRing(tree.x, tree.z, b.footprintXZ) >= 3, "too close to a wall");
    for (const road of layers.roads) assert.ok(distToLine(tree.x, tree.z, road.points) - (road.widthM || 4) / 2 >= 2, "on a road");
    for (const line of lines) assert.ok(distToLine(tree.x, tree.z, line.points) - line.width / 2 >= 1.5, "on a walk or stair");
    for (const p of layers.pitches.filter((f) => f.subtype !== "park")) assert.ok(!pointInRing(tree.x, tree.z, openRing(p.points)), "on a pitch");
    for (const w of layers.water) assert.ok(distToRing(tree.x, tree.z, w.points) >= 3, "in the lake");
  }
});

test("renderer batches trees and stairs and keeps ground without polygon offset", () => {
  const src = fs.readFileSync(new URL("../map-src/scene-dress.mjs", import.meta.url), "utf8");
  assert.match(src, /new THREE\.InstancedMesh\(shapes\[kind\]/);
  assert.match(src, /mergeAndAdd\(shell, laneGeo, laneMat, false, "lane"\)/);
  assert.match(src, /roundJoint\(/);
  assert.match(src, /buildStairs\(shell, plan, ground\)/);
  assert.equal(src.includes("polygonOffset: true"), false);
});
