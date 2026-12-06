import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  ARRIVE_RADIUS_M,
  buildWalkGraph,
  etaMinutes,
  navLabel,
  planWalkRoute,
  remainingRouteM,
  WALK_SPEED_MPS,
} from "../map-src/nav.mjs";

const SAMPLE = {
  roads: [
    {
      subtype: "residential",
      points: [[0, 0], [40, 0], [40, 40]],
    },
    {
      subtype: "residential",
      points: [[40, 0], [80, 0]],
    },
  ],
  paths: [
    {
      points: [[80, 0], [80, 50]],
    },
  ],
};

describe("campus walk routing", () => {
  test("graph connects road and path chains", () => {
    const graph = buildWalkGraph(SAMPLE);
    assert.ok(graph.nodes.length >= 4);
    assert.ok(graph.edges.length >= 3);
  });

  test("routes along the network when endpoints snap", () => {
    const graph = buildWalkGraph(SAMPLE);
    const route = planWalkRoute(graph, 2, 0, 78, 0);
    assert.equal(route.onNetwork, true);
    assert.ok(route.lengthM >= 70);
    assert.ok(route.lengthM < 90);
  });

  test("falls back to a straight segment when graph is empty", () => {
    const route = planWalkRoute({ nodes: [], nodeById: new Map(), edges: [] }, 0, 0, 30, 40);
    assert.equal(route.onNetwork, false);
    assert.equal(route.points.length, 2);
    assert.equal(route.lengthM, 50);
  });

  test("remaining distance and ETA use walk speed", () => {
    const pts = [[0, 0], [100, 0]];
    const remain = remainingRouteM(pts, 25, 0);
    assert.ok(remain > 74 && remain < 76);
    assert.equal(WALK_SPEED_MPS, 1.3);
    assert.equal(etaMinutes(ARRIVE_RADIUS_M), 0);
    assert.equal(etaMinutes(130), 2);
    assert.match(navLabel(5, "ko"), /도착/);
    assert.match(navLabel(40, "zh"), /米/);
  });
});