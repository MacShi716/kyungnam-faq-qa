/** Campus walkways and hillside stairs, planned from OSM layers and the DSM. Pure: no Three.js, no DOM. */

import { createSmoothSampler, gridMeshHeight, visualGrid } from "./dressing.mjs";
import { openRing, pointInRing } from "./placement.mjs";

/** A walk this steep or steeper becomes a stair flight. */
export const STAIR_SLOPE_DEG = 8;
export const STAIR_WIDTH_M = 3.2;
export const STAIR_TREAD_M = 1.05;
export const WALK_WIDTH_M = 2.4;
export const STAIR_MAX = 72;
export const WALK_MAX = 96;
/** The drawn terrain may bow away from a straight flight by at most this much. */
const STRAIGHT_TOL_M = 1.4;

export const MAJOR_ROADS = new Set(["primary", "secondary", "trunk"]);

export function roadClass(subtype) {
  return MAJOR_ROADS.has(subtype) ? "major" : "minor";
}

/** Height of what is actually drawn: the smooth hill, never below the terrain triangles. */
export function makeGround(terrain) {
  const smooth = createSmoothSampler(terrain);
  const grid = visualGrid(terrain, smooth);
  const ground = (x, z) => {
    const s = smooth(x, z);
    const d = gridMeshHeight(grid, x, z);
    return d == null ? s : Math.max(s, d);
  };
  ground.smooth = smooth;
  return ground;
}

export function distToSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-8) return Math.hypot(px - ax, pz - az);
  let t = ((px - ax) * dx + (pz - az) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function nearestOnSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  let t = len2 < 1e-8 ? 0 : ((px - ax) * dx + (pz - az) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  return [ax + dx * t, az + dz * t];
}

export function distToRing(x, z, ring) {
  const pts = openRing(ring);
  if (pointInRing(x, z, pts)) return 0;
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const d = distToSeg(x, z, a[0], a[1], b[0], b[1]);
    if (d < best) best = d;
  }
  return best;
}

export function distToLine(x, z, points) {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const d = distToSeg(x, z, points[i][0], points[i][1], points[i + 1][0], points[i + 1][1]);
    if (d < best) best = d;
  }
  return best;
}

function bbox(points, pad = 0) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of points) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minZ) minZ = p[1];
    if (p[1] > maxZ) maxZ = p[1];
  }
  return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
}

function inBox(x, z, box, pad = 0) {
  return x >= box.minX - pad && x <= box.maxX + pad && z >= box.minZ - pad && z <= box.maxZ + pad;
}

function ringSamples(ring, spacing) {
  const pts = openRing(ring);
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(len / spacing));
    for (let s = 0; s < n; s++) {
      const t = s / n;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

function segmentsCross(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(c, d, a);
  const d2 = o(c, d, b);
  const d3 = o(a, b, c);
  const d4 = o(a, b, d);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}

function segGap(a, b, c, d) {
  if (segmentsCross(a, b, c, d)) return 0;
  return Math.min(
    distToSeg(a[0], a[1], c[0], c[1], d[0], d[1]),
    distToSeg(b[0], b[1], c[0], c[1], d[0], d[1]),
    distToSeg(c[0], c[1], a[0], a[1], b[0], b[1]),
    distToSeg(d[0], d[1], a[0], a[1], b[0], b[1]),
  );
}

/** Obstacles shared by walkway planning and tree placement. */
export function sceneObstacles({ buildings, layers }) {
  const footprints = (buildings || [])
    .filter((b) => Array.isArray(b.footprintXZ) && b.footprintXZ.length >= 3)
    .map((b) => ({ ring: b.footprintXZ, box: bbox(b.footprintXZ) }));
  const roads = (layers.roads || []).map((road) => ({
    points: road.points,
    width: road.widthM || 4,
    subtype: road.subtype || "",
    box: bbox(road.points),
  }));
  const pitches = (layers.pitches || []).filter((f) => f.subtype !== "park").map((f) => ({ ring: f.points, box: bbox(f.points) }));
  const water = (layers.water || []).map((f) => ({ ring: f.points, box: bbox(f.points) }));
  return { footprints, roads, pitches, water };
}

export function nearBuilding(x, z, obstacles, margin) {
  for (const item of obstacles.footprints) {
    if (!inBox(x, z, item.box, margin)) continue;
    if (distToRing(x, z, item.ring) < margin) return true;
  }
  return false;
}

/** Distance from (x,z) to the nearest road edge (negative inside the asphalt). */
export function roadEdgeGap(x, z, obstacles, reach = 30) {
  let best = Infinity;
  for (const road of obstacles.roads) {
    const half = road.width / 2;
    if (!inBox(x, z, road.box, half + reach)) continue;
    const d = distToLine(x, z, road.points) - half;
    if (d < best) best = d;
  }
  return best;
}

function inAreas(x, z, areas, margin) {
  for (const item of areas) {
    if (!inBox(x, z, item.box, margin)) continue;
    if (margin <= 0 ? pointInRing(x, z, openRing(item.ring)) : distToRing(x, z, item.ring) < margin) return true;
  }
  return false;
}

function segmentClear(a, b, obstacles) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(2, Math.ceil(len / 0.9));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = a[0] + (b[0] - a[0]) * t;
    const z = a[1] + (b[1] - a[1]) * t;
    if (nearBuilding(x, z, obstacles, 0.55)) return false;
    if (roadEdgeGap(x, z, obstacles, 4) < 0.35) return false;
    if (inAreas(x, z, obstacles.water, 1.2)) return false;
    if (inAreas(x, z, obstacles.pitches, 0.4)) return false;
  }
  return true;
}

/**
 * Lay a straight flight from its low end to its high end.
 * Each step top follows a steady ramp but never dips into the drawn hill,
 * never descends, and its block reaches below the lowest ground under it.
 */
export function layFlight(lo, hi, ground, { width = STAIR_WIDTH_M, tread = STAIR_TREAD_M } = {}) {
  const dx = hi[0] - lo[0];
  const dz = hi[1] - lo[1];
  const len = Math.hypot(dx, dz);
  if (len < 3) return null;
  const ux = dx / len;
  const uz = dz / len;
  const nx = -uz;
  const nz = ux;
  const y0 = ground(lo[0], lo[1]);
  const y1 = ground(hi[0], hi[1]);
  const rise = y1 - y0;
  if (!(rise > 0)) return null;
  let bow = 0;
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    const g = ground(lo[0] + dx * t, lo[1] + dz * t);
    bow = Math.max(bow, Math.abs(g - (y0 + rise * t)));
  }
  if (bow > STRAIGHT_TOL_M) return null;
  const count = Math.max(4, Math.min(64, Math.round(Math.max(len / tread, rise / 0.34))));
  const run = len / count;
  const half = width / 2;
  const steps = [];
  let prevTop = -Infinity;
  for (let i = 0; i < count; i++) {
    const s0 = i * run;
    const s1 = (i + 1) * run;
    let hiG = -Infinity;
    let loG = Infinity;
    for (const s of [s0, (s0 + s1) / 2, s1]) {
      for (const k of [-half, 0, half]) {
        const g = ground(lo[0] + ux * s + nx * k, lo[1] + uz * s + nz * k);
        if (g > hiG) hiG = g;
        if (g < loG) loG = g;
      }
    }
    const ramp = y0 + (rise * (i + 1)) / count;
    const top = Math.max(ramp, hiG + 0.06, prevTop);
    steps.push({ s0, s1, top, bottom: loG - 0.45 });
    prevTop = top;
  }
  return {
    lo: [lo[0], lo[1]],
    hi: [hi[0], hi[1]],
    dir: [ux, uz],
    len,
    width,
    rise,
    slopeDeg: Math.atan(rise / len) * (180 / Math.PI),
    steps,
  };
}

/**
 * Candidate walks: building-to-road connectors, short hops between neighbouring halls,
 * and OSM footway segments. Steep straight ones become stairs, the rest paved walks.
 */
export function planWalkways({ terrain, buildings, layers, ground = null }) {
  const g = ground || makeGround(terrain);
  const obstacles = sceneObstacles({ buildings, layers });
  const rings = obstacles.footprints;
  const samples = rings.map((item) => ringSamples(item.ring, 2.5));
  const candidates = [];
  // 1. Building to nearest road edge.
  rings.forEach((item, bi) => {
    let best = null;
    for (const p of samples[bi]) {
      for (const road of obstacles.roads) {
        if (!inBox(p[0], p[1], road.box, 50)) continue;
        const pts = road.points;
        for (let i = 0; i < pts.length - 1; i++) {
          const q = nearestOnSeg(p[0], p[1], pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
          const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
          if (!best || d < best.d) best = { d, p, q, road };
        }
      }
    }
    if (!best) return;
    const gap = best.d - best.road.width / 2;
    if (gap < 6 || gap > 46) return;
    const ux = (best.p[0] - best.q[0]) / best.d;
    const uz = (best.p[1] - best.q[1]) / best.d;
    const a = [best.q[0] + ux * (best.road.width / 2 + 0.9), best.q[1] + uz * (best.road.width / 2 + 0.9)];
    const b = [best.p[0] - ux * 1.1, best.p[1] - uz * 1.1];
    candidates.push({ a, b, kind: "connector" });
  });
  // 2. Neighbouring halls.
  for (let i = 0; i < rings.length; i++) {
    for (let j = i + 1; j < rings.length; j++) {
      const bi = rings[i].box;
      const bj = rings[j].box;
      if (bi.maxX + 44 < bj.minX || bj.maxX + 44 < bi.minX || bi.maxZ + 44 < bj.minZ || bj.maxZ + 44 < bi.minZ) continue;
      let best = null;
      for (const p of samples[i]) {
        for (const q of samples[j]) {
          const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
          if (!best || d < best.d) best = { d, p, q };
        }
      }
      if (!best || best.d < 9 || best.d > 44) continue;
      const ux = (best.q[0] - best.p[0]) / best.d;
      const uz = (best.q[1] - best.p[1]) / best.d;
      candidates.push({ a: [best.p[0] + ux * 1.1, best.p[1] + uz * 1.1], b: [best.q[0] - ux * 1.1, best.q[1] - uz * 1.1], kind: "hop" });
    }
  }
  // 3a. Hillside short-cuts between two road edges (a road above, a road below).
  if (rings.length) {
    let core = null;
    for (const item of rings) {
      const b = item.box;
      core = core
        ? { minX: Math.min(core.minX, b.minX), maxX: Math.max(core.maxX, b.maxX), minZ: Math.min(core.minZ, b.minZ), maxZ: Math.max(core.maxZ, b.maxZ) }
        : { ...b };
    }
    const along = obstacles.roads.map((road) => {
      const acc = [0];
      for (let i = 1; i < road.points.length; i++) acc.push(acc[i - 1] + Math.hypot(road.points[i][0] - road.points[i - 1][0], road.points[i][1] - road.points[i - 1][1]));
      return acc;
    });
    obstacles.roads.forEach((road, ri) => {
      const pts = road.points;
      for (let i = 0; i < pts.length - 1; i++) {
        const seg = along[ri][i + 1] - along[ri][i];
        const n = Math.max(1, Math.floor(seg / 14));
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n;
          const p = [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
          if (!inBox(p[0], p[1], core, 70)) continue;
          const pAlong = along[ri][i] + seg * t;
          let best = null;
          obstacles.roads.forEach((other, oi) => {
            if (!inBox(p[0], p[1], other.box, 50)) return;
            const op = other.points;
            for (let m = 0; m < op.length - 1; m++) {
              const q = nearestOnSeg(p[0], p[1], op[m][0], op[m][1], op[m + 1][0], op[m + 1][1]);
              const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
              if (oi === ri) {
                const qa = along[oi][m] + Math.hypot(q[0] - op[m][0], q[1] - op[m][1]);
                if (Math.abs(qa - pAlong) < Math.max(60, d * 3)) continue;
              }
              const gap = d - road.width / 2 - other.width / 2;
              if (gap < 7 || gap > 40) continue;
              if (!best || d < best.d) best = { d, q, other };
            }
          });
          if (!best) continue;
          const ux = (best.q[0] - p[0]) / best.d;
          const uz = (best.q[1] - p[1]) / best.d;
          const a = [p[0] + ux * (road.width / 2 + 0.9), p[1] + uz * (road.width / 2 + 0.9)];
          const b = [best.q[0] - ux * (best.other.width / 2 + 0.9), best.q[1] - uz * (best.other.width / 2 + 0.9)];
          candidates.push({ a, b, kind: "shortcut" });
        }
      }
    });
  }
  // 3. OSM footway segments (rendered as paths already: only their steep parts gain stairs).
  for (const path of layers.paths || []) {
    const pts = path.points || [];
    for (let i = 0; i < pts.length - 1; i++) {
      candidates.push({ a: pts[i], b: pts[i + 1], kind: "footway" });
    }
  }
  for (const c of candidates) {
    c.len = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]);
    c.rise = g(c.b[0], c.b[1]) - g(c.a[0], c.a[1]);
    c.slopeDeg = c.len > 0 ? Math.atan(Math.abs(c.rise) / c.len) * (180 / Math.PI) : 0;
  }
  candidates.sort((p, q) => q.slopeDeg - p.slopeDeg || p.len - q.len || p.a[0] - q.a[0] || p.a[1] - q.a[1]);
  const stairs = [];
  const walks = [];
  const taken = [];
  for (const c of candidates) {
    if (c.len < 4) continue;
    const steep = c.slopeDeg >= STAIR_SLOPE_DEG;
    if (c.kind === "footway" && !steep) continue;
    if (c.kind !== "footway" && !segmentClear(c.a, c.b, obstacles)) continue;
    // Keep flights apart: parallel short-cuts would read as a "stair farm".
    if (taken.some((t) => segGap(c.a, c.b, t.a, t.b) < (c.kind === "shortcut" || t.kind === "shortcut" ? 24 : 5))) continue;
    let flight = null;
    if (steep && stairs.length < STAIR_MAX) {
      const lo = c.rise >= 0 ? c.a : c.b;
      const hi = c.rise >= 0 ? c.b : c.a;
      flight = layFlight(lo, hi, g);
    }
    if (flight) {
      flight.kind = c.kind;
      stairs.push(flight);
      taken.push(c);
    } else if (c.kind !== "footway" && c.len >= 6 && walks.length < WALK_MAX) {
      walks.push({ points: [c.a, c.b], widthM: WALK_WIDTH_M, kind: c.kind, slopeDeg: c.slopeDeg });
      taken.push(c);
    }
  }
  return { stairs, walks };
}

/** Lines (with a full width) that trees must keep off. */
export function walkwayLines(plan) {
  if (!plan) return [];
  return [
    ...plan.stairs.map((f) => ({ points: [f.lo, f.hi], width: f.width + 0.8 })),
    ...plan.walks.map((w) => ({ points: w.points, width: w.widthM })),
  ];
}
