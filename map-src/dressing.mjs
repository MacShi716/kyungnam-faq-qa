/** Pure hillside sampling, archetypes, and tree placement. No Three.js, no DOM. */

import { getElevationAt, openRing, pointInRing } from "./placement.mjs";

export const VISUAL_COLS = 96;
export const VISUAL_ROWS = 108;
export const TREE_CLEARANCE_M = 8;
export const TREE_MIN = 350;
export const TREE_MAX = 550;

const LIMESTONE = new Set([1062064821, 1061922793, 1062065818]);
const RIBBON = new Set([
  1062065374,
  1062071979,
  1062071465,
  1062070303,
  1062070057,
  1062070428,
  1061923876,
  1061923944,
]);

export const ARCHETYPE_COLOR = Object.freeze({
  crimson: { mass: 0xd45656, roof: 0x4a2020, skirt: 0xb03838, edge: 0xc92a2a, bay: 3.4, floor: 3.5 },
  limestone: { mass: 0xc6ccd1, roof: 0xb7bec4, skirt: 0x929da6, edge: 0x8e98a1, bay: 4.2, floor: 3.8 },
  ribbon: { mass: 0xc6ccd1, roof: 0xb7bec4, skirt: 0x929da6, edge: 0x8e98a1, bay: 3.3, floor: 3.6 },
  brick: { mass: 0xc6ccd1, roof: 0xb7bec4, skirt: 0x929da6, edge: 0x8e98a1, bay: 3.8, floor: 3.5 },
  context: { mass: 0xc6ccd1, roof: 0xb7bec4, skirt: 0x929da6, edge: 0x8e98a1, bay: 4.0, floor: 3.6 },
});

export function archetypeFor(osmId, kind) {
  const id = Number(osmId);
  if (kind === "red" || id === 1062073167) return "crimson";
  if (LIMESTONE.has(id)) return "limestone";
  if (RIBBON.has(id)) return "ribbon";
  if (kind === "neutral") return "context";
  return "brick";
}

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function locate(arr, value) {
  if (value <= arr[0]) return { i: 0, t: 0 };
  const last = arr.length - 1;
  if (value >= arr[last]) return { i: last - 1, t: 1 };
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= value) lo = mid;
    else hi = mid;
  }
  const span = arr[lo + 1] - arr[lo] || 1;
  return { i: lo, t: (value - arr[lo]) / span };
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

/** Smooth Catmull-Rom height. Clamped to the local sample range so ridges do not ring. */
export function createSmoothSampler(terrain) {
  const xs = terrain.xM;
  const zs = terrain.zM;
  const elev = terrain.elevationsAboveMinM;
  const xN = xs.length;
  const zN = zs.length;
  function rowSample(j, i, t) {
    const row = elev[clamp(j, 0, zN - 1)];
    const i0 = clamp(i - 1, 0, xN - 1);
    const i1 = clamp(i, 0, xN - 1);
    const i2 = clamp(i + 1, 0, xN - 1);
    const i3 = clamp(i + 2, 0, xN - 1);
    const y = catmull(row[i0], row[i1], row[i2], row[i3], t);
    let lo = Infinity;
    let hi = -Infinity;
    for (const idx of [i0, i1, i2, i3]) {
      if (row[idx] < lo) lo = row[idx];
      if (row[idx] > hi) hi = row[idx];
    }
    return clamp(y, lo, hi);
  }
  return function smoothAt(x, z) {
    const cx = locate(xs, x);
    const cz = locate(zs, z);
    const j = cz.i;
    const s0 = rowSample(j - 1, cx.i, cx.t);
    const s1 = rowSample(j, cx.i, cx.t);
    const s2 = rowSample(j + 1, cx.i, cx.t);
    const s3 = rowSample(j + 2, cx.i, cx.t);
    const y = catmull(s0, s1, s2, s3, cz.t);
    return clamp(y, Math.min(s0, s1, s2, s3), Math.max(s0, s1, s2, s3));
  };
}

export function slopeDegrees(sample, x, z) {
  const step = 8;
  const y = sample(x, z);
  const dx = (sample(x + step, z) - sample(x - step, z)) / (step * 2);
  const dz = (sample(x, z + step) - sample(x, z - step)) / (step * 2);
  return Math.atan(Math.hypot(dx, dz)) * (180 / Math.PI) || (y ? 0 : 0);
}

export function visualGrid(terrain, sample) {
  const xs = terrain.xM;
  const zs = terrain.zM;
  const x0 = xs[0];
  const x1 = xs[xs.length - 1];
  const z0 = zs[0];
  const z1 = zs[zs.length - 1];
  const positions = new Float32Array(VISUAL_COLS * VISUAL_ROWS * 3);
  const heights = new Float32Array(VISUAL_COLS * VISUAL_ROWS);
  let p = 0;
  for (let j = 0; j < VISUAL_ROWS; j++) {
    const z = z0 + ((z1 - z0) * j) / (VISUAL_ROWS - 1);
    for (let i = 0; i < VISUAL_COLS; i++) {
      const x = x0 + ((x1 - x0) * i) / (VISUAL_COLS - 1);
      const y = sample(x, z);
      positions[p++] = x;
      positions[p++] = y;
      positions[p++] = z;
      heights[j * VISUAL_COLS + i] = y;
    }
  }
  return { positions, heights, width: VISUAL_COLS, rows: VISUAL_ROWS, x0, x1, z0, z1 };
}

/**
 * Height of the drawn terrain triangles at (x, z). Cells split along a(i,j)–d(i+1,j+1),
 * matching terrainCellIndices. Returns null outside the grid.
 */
export function gridMeshHeight(grid, x, z) {
  const cols = grid.width;
  const rows = grid.rows || grid.heights.length / cols;
  const fx = ((x - grid.x0) / (grid.x1 - grid.x0)) * (cols - 1);
  const fz = ((z - grid.z0) / (grid.z1 - grid.z0)) * (rows - 1);
  if (!(fx >= 0 && fx <= cols - 1 && fz >= 0 && fz <= rows - 1)) return null;
  const i = Math.min(cols - 2, Math.floor(fx));
  const j = Math.min(rows - 2, Math.floor(fz));
  const u = fx - i;
  const v = fz - j;
  const h = grid.heights;
  const ha = h[j * cols + i];
  const hb = h[j * cols + i + 1];
  const hc = h[(j + 1) * cols + i];
  const hd = h[(j + 1) * cols + i + 1];
  if (u >= v) return ha + u * (hb - ha) + v * (hd - hb);
  return ha + v * (hc - ha) + u * (hd - hc);
}

function distToSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-8) return Math.hypot(px - ax, pz - az);
  let t = ((px - ax) * dx + (pz - az) * dz) / len2;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function distToRing(x, z, ring) {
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

function hash01(ix, iz, salt) {
  let n = Math.imul(ix + salt * 13, 374761393) + Math.imul(iz + 17, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function bbox(points) {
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
  return { minX, maxX, minZ, maxZ };
}

/** Kinds a tree can be: round broadleaf, conifer, and a small ornamental (cherry/maple). */
export const TREE_KINDS = Object.freeze(["leaf", "pine", "bloom"]);
export const TREE_CAP = 2200;
/** Clearance each zone keeps from building walls, pitch/water edges, road edges, and walk/stair edges. */
export const ZONE_CLEARANCE = Object.freeze({
  wood: { building: TREE_CLEARANCE_M, area: TREE_CLEARANCE_M, road: TREE_CLEARANCE_M, walk: 2 },
  park: { building: TREE_CLEARANCE_M, area: TREE_CLEARANCE_M, road: TREE_CLEARANCE_M, walk: 2 },
  shore: { building: 6, area: 4, road: 3, walk: 1.8 },
  hill: { building: 10, area: 6, road: 5, walk: 2.2 },
  green: { building: 6, area: 4, road: 3.2, walk: 1.8 },
  street: { building: 4.5, area: 3, road: 2.1, walk: 1.6 },
});

/**
 * Low-poly trees: dense hillside woods, scattered hill stands, park and campus-green
 * clumps, a two-ring lake shore, and orderly street trees along campus roads.
 * Nothing goes inside a building, pitch, lake, road, walk, or stair.
 * The two woods that share an osm id are one wood: a point is planted once.
 */
export function placeTrees({ terrain, buildings, layers, walks = [], clearance = TREE_CLEARANCE_M, cap = TREE_CAP }) {
  const sample = createSmoothSampler(terrain);
  const linear = (x, z) => getElevationAt(terrain, x, z);
  const footprints = (buildings || []).map((b) => ({
    ring: b.footprintXZ,
    box: bbox(b.footprintXZ),
  }));
  const pitches = (layers.pitches || []).filter((feature) => feature.subtype !== "park").map((feature) => ({
    ring: feature.points,
    box: bbox(feature.points),
  }));
  const roads = (layers.roads || []).map((road) => ({
    points: road.points,
    width: road.widthM || 4,
    subtype: road.subtype || "",
    box: bbox(road.points),
  }));
  const walkLines = (walks || []).map((w) => ({ points: w.points, width: w.width || 2, box: bbox(w.points) }));
  const woods = (layers.woods || []).map((wood) => wood.points);
  const parks = (layers.pitches || []).filter((feature) => feature.subtype === "park").map((feature) => feature.points);
  const lake = (layers.water || []).find((feature) => feature.osmId === 1035938120) || null;
  const lakeRing = lake ? lake.points : null;
  const waters = (layers.water || []).map((feature) => ({ ring: feature.points, box: bbox(feature.points) }));
  const xs = terrain.xM;
  const zs = terrain.zM;
  const x0 = xs[0];
  const x1 = xs[xs.length - 1];
  const z0 = zs[0];
  const z1 = zs[zs.length - 1];
  let core = null;
  for (const item of footprints) {
    const b = item.box;
    core = core
      ? { minX: Math.min(core.minX, b.minX), maxX: Math.max(core.maxX, b.maxX), minZ: Math.min(core.minZ, b.minZ), maxZ: Math.max(core.maxZ, b.maxZ) }
      : { ...b };
  }
  const inCore = (x, z, pad) => !!core && x >= core.minX - pad && x <= core.maxX + pad && z >= core.minZ - pad && z <= core.maxZ + pad;
  const candidates = [];
  const seen = new Set();
  const grid = new Map();
  const cellKey = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
  function crowded(x, z, minGap) {
    const cx = Math.floor(x / 4);
    const cz = Math.floor(z / 4);
    for (let i = cx - 1; i <= cx + 1; i++) {
      for (let j = cz - 1; j <= cz + 1; j++) {
        const list = grid.get(i + "," + j);
        if (!list) continue;
        for (const t of list) if (Math.hypot(t.x - x, t.z - z) < minGap) return true;
      }
    }
    return false;
  }
  function plant(px, pz, ix, iz, zone, opts = {}) {
    const key = px.toFixed(1) + "," + pz.toFixed(1);
    if (seen.has(key)) return false;
    if (px < x0 + 2 || px > x1 - 2 || pz < z0 + 2 || pz > z1 - 2) return false;
    if (lakeRing && pointInRing(px, pz, lakeRing)) return false;
    const rule = zone === "wood" || zone === "park"
      ? { building: clearance, area: clearance, road: clearance, walk: ZONE_CLEARANCE[zone].walk }
      : ZONE_CLEARANCE[zone];
    if (!clearsRule(px, pz, footprints, pitches, roads, walkLines, rule)) return false;
    for (const w of waters) if (distToRing(px, pz, w.ring) < 3) return false;
    if (crowded(px, pz, opts.gap || 3.2)) return false;
    const y = sample(px, pz);
    if (!Number.isFinite(y) || Math.abs(y - linear(px, pz)) > 40) return false;
    seen.add(key);
    const r = hash01(ix, iz, 3);
    let kind = opts.kind;
    if (!kind) {
      if (zone === "wood" || zone === "hill") kind = r > 0.48 ? "pine" : "leaf";
      else if (zone === "shore" || zone === "green" || zone === "park") kind = r > 0.72 ? "bloom" : (r > 0.55 ? "pine" : "leaf");
      else kind = "leaf";
    }
    const base = zone === "street" ? 0.92 + hash01(ix, iz, 4) * 0.16
      : zone === "wood" || zone === "hill" ? 0.85 + hash01(ix, iz, 4) * 0.7
        : 0.75 + hash01(ix, iz, 4) * 0.5;
    const tree = {
      x: px,
      z: pz,
      y,
      kind,
      scale: kind === "bloom" ? base * 0.78 : base,
      hue: hash01(ix, iz, 5),
      zone,
    };
    candidates.push(tree);
    const ck = cellKey(px, pz);
    if (!grid.has(ck)) grid.set(ck, []);
    grid.get(ck).push(tree);
    return true;
  }
  // Street trees first so the rows stay orderly; every few metres along campus roads, both sides.
  roads.forEach((road, ri) => {
    const pts = road.points;
    let carried = 5;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const ux = (b[0] - a[0]) / seg;
      const uz = (b[1] - a[1]) / seg;
      const spacing = road.subtype === "primary" || road.subtype === "secondary" ? 14 : 17;
      while (carried < seg) {
        const x = a[0] + ux * carried;
        const z = a[1] + uz * carried;
        if (inCore(x, z, 25)) {
          const off = road.width / 2 + 3.1;
          plant(x - uz * off, z + ux * off, ri * 7 + i, Math.round(carried), "street", { gap: 6 });
          plant(x + uz * off, z - ux * off, ri * 7 + i + 3, Math.round(carried) + 1, "street", { gap: 6 });
        }
        carried += spacing;
      }
      carried -= seg;
    }
  });
  if (lakeRing && lakeRing.length > 2) {
    let cx = 0;
    let cz = 0;
    for (const p of lakeRing) {
      cx += p[0];
      cz += p[1];
    }
    cx /= lakeRing.length;
    cz /= lakeRing.length;
    for (const [ring, offset, spacing] of [[0, 6.5, 9], [1, 12, 11]]) {
      for (let i = 0; i < lakeRing.length; i++) {
        const a = lakeRing[i];
        const b = lakeRing[(i + 1) % lakeRing.length];
        const seg = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const steps = Math.max(1, Math.round(seg / spacing));
        for (let s = 0; s < steps; s++) {
          const t = (s + 0.5 + ring * 0.5) / steps;
          const x = a[0] + (b[0] - a[0]) * Math.min(1, t);
          const z = a[1] + (b[1] - a[1]) * Math.min(1, t);
          const dx = x - cx;
          const dz = z - cz;
          const len = Math.hypot(dx, dz) || 1;
          plant(x + (dx / len) * offset, z + (dz / len) * offset, i + ring * 101, s, "shore");
        }
      }
    }
  }
  let ix = 0;
  for (let x = x0 + 4; x <= x1 - 4; x += 6.5) {
    let iz = 0;
    for (let z = z0 + 4; z <= z1 - 4; z += 6.5) {
      const px = x + (hash01(ix, iz, 1) - 0.5) * 4.2;
      const pz = z + (hash01(ix, iz, 2) - 0.5) * 4.2;
      const inWood = woods.some((ring) => pointInRing(px, pz, ring));
      const inPark = !inWood && parks.some((ring) => pointInRing(px, pz, ring));
      const roll = hash01(ix, iz, 6);
      if (inWood) {
        if (roll > 0.8) plant(px, pz, ix, iz, "wood", { gap: 4 });
      } else if (inPark) {
        if (roll > 0.5) plant(px, pz, ix, iz, "park", { gap: 4.5 });
      } else if (inCore(px, pz, 10)) {
        if (roll > 0.86) plant(px, pz, ix, iz, "green", { gap: 5.5 });
      } else if ((ix + iz) % 2 === 0) {
        const slope = slopeDegrees(sample, px, pz);
        const want = slope >= 14 ? 0.8 : slope >= 8 ? 0.9 : 0.97;
        if (roll > want) plant(px, pz, ix, iz, "hill", { gap: 4.5 });
      }
      iz += 1;
    }
    ix += 1;
  }
  candidates.sort((a, b) => a.x - b.x || a.z - b.z || a.hue - b.hue);
  if (candidates.length > cap) {
    const stride = candidates.length / cap;
    const kept = [];
    for (let i = 0; i < cap; i++) kept.push(candidates[Math.floor(i * stride)]);
    return kept;
  }
  return candidates;
}

function clearsRule(x, z, footprints, blocked, roads, walks, rule) {
  for (const item of footprints) {
    const box = item.box;
    const c = rule.building;
    if (x < box.minX - c || x > box.maxX + c || z < box.minZ - c || z > box.maxZ + c) continue;
    if (distToRing(x, z, item.ring) < c) return false;
  }
  for (const item of blocked) {
    const box = item.box;
    const c = rule.area;
    if (pointInRing(x, z, openRing(item.ring))) return false;
    if (x < box.minX - c || x > box.maxX + c || z < box.minZ - c || z > box.maxZ + c) continue;
    if (distToRing(x, z, item.ring) < c) return false;
  }
  for (const list of [roads, walks]) {
    for (const road of list) {
      const reach = road.width / 2 + (list === roads ? rule.road : rule.walk);
      const box = road.box;
      if (x < box.minX - reach || x > box.maxX + reach || z < box.minZ - reach || z > box.maxZ + reach) continue;
      const pts = road.points;
      for (let i = 0; i < pts.length - 1; i++) {
        const d = distToSeg(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
        if (d < reach) return false;
      }
    }
  }
  return true;
}

function clears(x, z, footprints, blocked, roads, clearance) {
  for (const item of footprints) {
    const box = item.box;
    if (x < box.minX - clearance || x > box.maxX + clearance || z < box.minZ - clearance || z > box.maxZ + clearance) continue;
    if (distToRing(x, z, item.ring) < clearance) return false;
  }
  for (const item of blocked) {
    const box = item.box;
    if (x < box.minX - clearance || x > box.maxX + clearance || z < box.minZ - clearance || z > box.maxZ + clearance) continue;
    if (distToRing(x, z, item.ring) < clearance) return false;
  }
  for (const road of roads) {
    const reach = road.width / 2 + clearance;
    const box = road.box;
    if (x < box.minX - reach || x > box.maxX + reach || z < box.minZ - reach || z > box.maxZ + reach) continue;
    const pts = road.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = distToSeg(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (d < reach) return false;
    }
  }
  return true;
}

export function nearestClearance(trees, buildings, layers) {
  let worst = Infinity;
  const footprints = (buildings || []).map((b) => b.footprintXZ);
  const blocked = [...(layers.pitches || []), ...(layers.water || [])].map((feature) => feature.points);
  const roads = layers.roads || [];
  for (const tree of trees) {
    for (const ring of footprints) {
      const d = distToRing(tree.x, tree.z, ring);
      if (d < worst) worst = d;
    }
    for (const ring of blocked) {
      const d = distToRing(tree.x, tree.z, ring);
      if (d < worst) worst = d;
    }
    for (const road of roads) {
      const reach = (road.widthM || 4) / 2;
      const pts = road.points;
      for (let i = 0; i < pts.length - 1; i++) {
        const d = distToSeg(tree.x, tree.z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) - reach;
        if (d < worst) worst = d;
      }
    }
  }
  return worst;
}

export function featureCounts(layers) {
  return {
    roads: (layers.roads || []).length,
    paths: (layers.paths || []).length,
    water: (layers.water || []).length,
    pitches: (layers.pitches || []).length,
    woods: (layers.woods || []).length,
  };
}
