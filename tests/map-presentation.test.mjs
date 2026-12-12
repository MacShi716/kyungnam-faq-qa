import assert from "node:assert/strict";
import test from "node:test";
import {
  BRICK_HALL_IDS,
  NEUTRAL_OSM_IDS,
  RED_OSM_ID,
  buildingKind,
  materialSet,
  paintTokens,
  roofPaint,
  settleTint,
  skyStop,
  terrainColor,
  wallPaint,
} from "../map-src/colors.mjs";
import { layoutLabelBoxes, measureLabel } from "../map-src/labels.mjs";

test("default tint is the natural campus and the ends match cool and warm", () => {
  const day = materialSet(0, "light");
  const night = materialSet(0, "dark");
  assert.equal(day.terrain, 0x6b8f5a);
  assert.equal(day.building, 0xd5d2cb);
  assert.equal(day.road, 0x5c6670);
  assert.equal(night.terrain, 0x2a3a2c);
  assert.equal(night.building, 0x6e7278);
  assert.notEqual(day.road, day.shoulder);
  assert.notEqual(day.road, day.terrain);
  assert.notEqual(day.building, day.foundation);
  const cool = materialSet(-1, "light");
  assert.equal(cool.terrain, 0x87949d);
  assert.equal(cool.building, 0xc6ccd1);
  assert.equal(cool.foundation, 0x929da6);
  assert.equal(cool.road, 0x455563);
  assert.equal(cool.shoulder, 0xa9b5bd);
  const warm = materialSet(1, "light");
  assert.equal(warm.terrain, 0xa39686);
  assert.equal(warm.building, 0xd4ccc4);
  assert.equal(warm.foundation, 0xb3a79b);
  assert.equal(warm.road, 0x5c534b);
  assert.equal(warm.shoulder, 0xc4b8ac);
  const nightCool = materialSet(-1, "dark");
  assert.equal(nightCool.terrain, 0x303d49);
  assert.equal(nightCool.building, 0x788895);
  assert.equal(nightCool.foundation, 0x596c7b);
  assert.equal(nightCool.road, 0x465a6b);
  assert.equal(nightCool.shoulder, 0x8596a3);
  const nightWarm = materialSet(1, "dark");
  assert.equal(nightWarm.terrain, 0x4a4038);
  assert.equal(nightWarm.building, 0x8a8076);
  assert.equal(nightWarm.foundation, 0x6b6057);
  assert.equal(nightWarm.road, 0x5a5249);
  assert.equal(nightWarm.shoulder, 0x9a8e82);
  assert.equal(settleTint(0.08), 0);
  assert.equal(settleTint(-0.08), 0);
  assert.equal(settleTint(0.4), 0.4);
  const lawn = terrainColor(0, "light", 0);
  assert.ok(lawn[1] > lawn[0]);
  assert.ok(lawn[1] > lawn[2]);
  const coolLawn = terrainColor(0, "light", -1);
  assert.ok(coolLawn[2] > coolLawn[0]);
  const warmLawn = terrainColor(0, "light", 1);
  assert.ok(warmLawn[0] > warmLawn[2]);
  assert.equal(skyStop(0.2, "light"), 0x8ebfdf);
  assert.equal(skyStop(0, "light"), 0x8ebfdf);
  assert.equal(skyStop(-0.3, "light"), 0xd7e6f0);
  assert.equal(skyStop(0.2, "dark"), 0x141c2c);
  assert.equal(skyStop(-0.3, "dark"), 0x1c2838);
});

test("international design building is red and unnamed outlines stay neutral", () => {
  assert.equal(buildingKind(RED_OSM_ID, true), "red");
  assert.equal(buildingKind(1061922824, false), "neutral");
  assert.equal(buildingKind(1064495988, false), "neutral");
  assert.equal(buildingKind(1061923278, true), "mapped");
  assert.equal(buildingKind(1062071802, true), "mapped");
  assert.equal(buildingKind(1062063659, true), "mapped");
  assert.equal(buildingKind(1062064821, true), "mapped");
  assert.equal(wallPaint(1062073167, "crimson", 1, "light").mass, 0xd45656);
  assert.equal(wallPaint(1062064821, "limestone", -1, "light").mass, materialSet(-1, "light").building);
  assert.equal(wallPaint(1062064821, "limestone", 0, "dark").tinted, true);
  for (const id of BRICK_HALL_IDS) {
    const brick = wallPaint(id, "brick", 1, "light");
    assert.equal(brick.mass, 0xb27662);
    assert.equal(brick.tinted, false);
    assert.notEqual(brick.mass, 0xc92a2a);
    assert.equal(wallPaint(id, "brick", 0, "dark").mass, 0x6a463c);
    assert.equal(roofPaint(id, "light"), 0x7d8c86);
  }
  assert.equal(BRICK_HALL_IDS.includes(RED_OSM_ID), false);
  assert.equal(roofPaint(1062064821, "light"), 0x6f9479);
  assert.equal(roofPaint(1061922793, "dark"), 0x3d5546);
  assert.equal(wallPaint(1061923278, "brick", 0, "light").mass, 0xd5d2cb);
  for (const id of NEUTRAL_OSM_IDS) assert.equal(buildingKind(id, false), "neutral");
  const red = paintTokens("red", RED_OSM_ID, "light", "idle");
  assert.equal(red.roof, 0xef4444);
  assert.equal(red.mass, 0xd45656);
  assert.equal(red.edge, 0xe03131);
  const redDark = paintTokens("red", RED_OSM_ID, "dark", "idle");
  assert.equal(redDark.roof, 0xef4444);
  assert.equal(redDark.mass, 0xd45656);
  const neutral = paintTokens("neutral", 1061923278, "light", "idle");
  assert.notEqual(neutral.roof, 0xef4444);
  assert.notEqual(neutral.mass, 0xc92a2a);
  const mapped = paintTokens("mapped", 1062064821, "light", "idle");
  assert.notEqual(mapped.roof, neutral.roof);
  assert.notEqual(mapped.mass, 0xc92a2a);
  assert.throws(() => paintTokens("neon", 1, "light", "idle"));
});

test("label collision keeps the red hub and drops overlaps", () => {
  const size = measureLabel("设计馆 · 留学生服务中心");
  assert.ok(size.w > 80 && size.h === 26);
  const bounds = { left: 0, top: 0, right: 400, bottom: 300 };
  const items = [
    { id: 1062073167, priority: 1, x: 120, y: 140, w: 160, h: 26, text: "设计馆 · 留学生服务中心", red: true },
    { id: 1062064821, priority: 2, x: 120, y: 140, w: 80, h: 26, text: "本馆", red: false },
    { id: 1062071979, priority: 3, x: 280, y: 80, w: 90, h: 26, text: "第二工学馆", red: false },
  ];
  const placed = layoutLabelBoxes(items, bounds, []);
  const ids = placed.map((box) => box.id);
  assert.ok(ids.includes(1062073167));
  assert.equal(ids.includes(1062064821), false);
  assert.ok(ids.includes(1062071979));
  const bothRed = layoutLabelBoxes([
    { id: 1062073167, priority: 1, x: 80, y: 200, w: 160, h: 26, text: "设计馆 · 留学生服务中心", red: true },
    { id: "changjo-43", priority: 1, x: 280, y: 80, w: 180, h: 26, text: "国际处 · 创造馆 1F", red: true },
  ], bounds, []);
  const bothIds = bothRed.map((box) => box.id);
  assert.ok(bothIds.includes(1062073167));
  assert.ok(bothIds.includes("changjo-43"));
  const hidden = layoutLabelBoxes([
    { id: 9, priority: 3, x: -40, y: 40, w: 80, h: 26, text: "外", red: false },
  ], bounds, []);
  assert.equal(hidden.length, 0);
});

test("priority-1 red label near the right edge keeps its stem on the anchor", () => {
  const bounds = { left: 8, top: 58, right: 400, bottom: 300 };
  const item = {
    id: 1062073167,
    priority: 1,
    x: 390,
    y: 160,
    w: 200,
    h: 26,
    text: "设计馆 · 留学生服务中心",
    red: true,
  };
  const placed = layoutLabelBoxes([item], bounds, []);
  assert.equal(placed.length, 1);
  const [box] = placed;
  assert.equal(box.id, 1062073167);
  assert.equal(box.red, true);
  // The pill rectangle itself is shifted to stay readable inside the viewport.
  assert.ok(box.x >= bounds.left);
  assert.ok(box.x + box.w <= bounds.right);
  assert.ok(box.y === item.y - item.h - 8);
  // The stem stays on the projected roof anchor, not under the shifted box center.
  assert.equal(box.anchorX, 390);
  assert.equal(box.anchorY, 160);
  assert.ok(box.stemX >= 0 && box.stemX <= box.w);
  assert.ok(Math.abs(box.x + box.stemX - 390) <= 0.01);
  assert.ok(Math.abs(box.x + box.stemX - (box.x + box.w / 2)) > 1);
  assert.equal(box.x + box.stemX, 390);
  assert.notEqual(box.x + box.stemX, bounds.right);
});

test("an off-screen anchor hides the label even at priority 1", () => {
  const bounds = { left: 8, top: 58, right: 400, bottom: 300 };
  for (const x of [-20, 420]) {
    const placed = layoutLabelBoxes([
      { id: 1062073167, priority: 1, x, y: 160, w: 120, h: 26, text: "设计馆", red: true },
    ], bounds, []);
    assert.equal(placed.length, 0, `anchor x=${x} must not be parked on the edge`);
  }
  const above = layoutLabelBoxes([
    { id: 1062073167, priority: 1, x: 200, y: 20, w: 120, h: 26, text: "设计馆", red: true },
  ], bounds, []);
  assert.equal(above.length, 0);
});

test("a pill overflowing the top edge keeps its stem on the anchor", () => {
  const bounds = { left: 8, top: 58, right: 400, bottom: 300 };
  const item = {
    id: 1062073167,
    priority: 1,
    x: 200,
    y: 60,
    w: 200,
    h: 26,
    text: "设计馆 · 留学生服务中心",
    red: true,
  };
  const placed = layoutLabelBoxes([item], bounds, []);
  assert.equal(placed.length, 1);
  const [box] = placed;
  assert.equal(box.y, 60 - 26 - 8);
  assert.equal(box.anchorY, 60);
  assert.equal(box.y + box.h + 8, 60);
  assert.ok(Math.abs(box.x + box.stemX - 200) <= 0.01);
});
