/** Campus walk routing on OSM road/path centre lines. Pure maths — no DOM, no Three.js. */

export const WALK_SPEED_MPS = 1.3;
export const ARRIVE_RADIUS_M = 10;

const SNAP_TOLERANCE_M = 4;
const NODE_MERGE_M = 2.5;

function dist2d(ax, az, bx, bz) {
  return Math.hypot(bx - ax, bz - az);
}

function keyOf(x, z) {
  const gx = Math.round(x / NODE_MERGE_M);
  const gz = Math.round(z / NODE_MERGE_M);
  return `${gx}:${gz}`;
}

/**
 * @param {{ roads?: object[], paths?: object[] }} layers
 */
export function buildWalkGraph(layers) {
  const nodes = new Map();
  let nodeSeq = 0;
  const edges = [];

  function nodeAt(x, z) {
    const k = keyOf(x, z);
    if (nodes.has(k)) return nodes.get(k);
    const id = nodeSeq++;
    const row = { id, x, z, edges: [] };
    nodes.set(k, row);
    return row;
  }

  function addEdge(a, b) {
    const w = dist2d(a.x, a.z, b.x, b.z);
    if (w < 0.4) return;
    a.edges.push({ to: b.id, w });
    b.edges.push({ to: a.id, w });
    edges.push([a.id, b.id, w]);
  }

  const lines = [];
  for (const road of layers.roads || []) {
    if (road.subtype === "service") continue;
    lines.push(road.points);
  }
  for (const path of layers.paths || []) lines.push(path.points);

  for (const points of lines) {
    if (!points || points.length < 2) continue;
    let prev = null;
    for (const pt of points) {
      const cur = nodeAt(pt[0], pt[1]);
      if (prev) addEdge(prev, cur);
      prev = cur;
    }
  }

  const nodeList = [...nodes.values()];
  const uniq = new Map();
  for (const [a, b, w] of edges) {
    const k = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (!uniq.has(k)) uniq.set(k, [a, b, w]);
  }
  return {
    nodes: nodeList,
    nodeById: new Map(nodeList.map((n) => [n.id, n])),
    edges: [...uniq.values()],
  };
}

function nearestOnSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  let t = len2 < 1e-8 ? 0 : ((px - ax) * dx + (pz - az) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  const x = ax + dx * t;
  const z = az + dz * t;
  return { x, z, t, d: dist2d(px, pz, x, z) };
}

export function snapPoint(graph, x, z) {
  let best = null;
  for (const edge of graph.edges || []) {
    const a = graph.nodeById.get(edge[0]);
    const b = graph.nodeById.get(edge[1]);
    if (!a || !b) continue;
    const hit = nearestOnSegment(x, z, a.x, a.z, b.x, b.z);
    if (!best || hit.d < best.d) best = { ...hit, a, b };
  }
  if (!best || best.d > SNAP_TOLERANCE_M * 3) {
    let near = null;
    for (const node of graph.nodes) {
      const d = dist2d(x, z, node.x, node.z);
      if (!near || d < near.d) near = { node, d };
    }
    if (!near) return { x, z, nodeId: null, snapped: false, edgeDist: Infinity };
    return { x: near.node.x, z: near.node.z, nodeId: near.node.id, snapped: near.d <= SNAP_TOLERANCE_M * 2, edgeDist: near.d };
  }
  const at = best.t <= 0.02 ? best.a : best.t >= 0.98 ? best.b : null;
  return {
    x: best.x,
    z: best.z,
    nodeId: at ? at.id : best.a.id,
    snapped: best.d <= SNAP_TOLERANCE_M * 2,
    edgeDist: best.d,
    split: at ? null : { a: best.a, b: best.b, t: best.t },
  };
}

function heuristic(graph, id, goalId) {
  const a = graph.nodeById.get(id);
  const b = graph.nodeById.get(goalId);
  if (!a || !b) return Infinity;
  return dist2d(a.x, a.z, b.x, b.z);
}

function reconstruct(cameFrom, current) {
  const path = [current];
  while (cameFrom.has(current)) {
    current = cameFrom.get(current);
    path.push(current);
  }
  path.reverse();
  return path;
}

function astar(graph, startId, goalId) {
  if (startId == null || goalId == null || startId === goalId) return [startId].filter((id) => id != null);
  const open = new Set([startId]);
  const cameFrom = new Map();
  const g = new Map([[startId, 0]]);
  const f = new Map([[startId, heuristic(graph, startId, goalId)]]);
  while (open.size) {
    let current = null;
    let bestF = Infinity;
    for (const id of open) {
      const score = f.get(id) ?? Infinity;
      if (score < bestF) {
        bestF = score;
        current = id;
      }
    }
    if (current === goalId) return reconstruct(cameFrom, current);
    open.delete(current);
    const node = graph.nodeById.get(current);
    if (!node) break;
    for (const edge of node.edges) {
      const tentative = (g.get(current) ?? Infinity) + edge.w;
      if (tentative < (g.get(edge.to) ?? Infinity)) {
        cameFrom.set(edge.to, current);
        g.set(edge.to, tentative);
        f.set(edge.to, tentative + heuristic(graph, edge.to, goalId));
        open.add(edge.to);
      }
    }
  }
  return null;
}

/**
 * Route from (x,z) to destination. Returns polyline in XZ, total length, and whether OSM routing was used.
 */
export function planWalkRoute(graph, fromX, fromZ, toX, toZ) {
  const start = snapPoint(graph, fromX, fromZ);
  const end = snapPoint(graph, toX, toZ);
  const straight = [
    [fromX, fromZ],
    [toX, toZ],
  ];
  const straightLen = dist2d(fromX, fromZ, toX, toZ);
  if (!graph.nodes.length || start.nodeId == null || end.nodeId == null) {
    return { points: straight, lengthM: straightLen, onNetwork: false };
  }
  const ids = astar(graph, start.nodeId, end.nodeId);
  if (!ids || ids.length < 2) {
    return { points: straight, lengthM: straightLen, onNetwork: false };
  }
  const points = [[fromX, fromZ]];
  if (start.split && dist2d(fromX, fromZ, start.x, start.z) > 0.5) points.push([start.x, start.z]);
  for (const id of ids) {
    const node = graph.nodeById.get(id);
    if (node) points.push([node.x, node.z]);
  }
  if (end.split && dist2d(end.x, end.z, toX, toZ) > 0.5) points.push([end.x, end.z]);
  if (dist2d(points[points.length - 1][0], points[points.length - 1][1], toX, toZ) > 0.5) {
    points.push([toX, toZ]);
  }
  let lengthM = 0;
  for (let i = 1; i < points.length; i++) {
    lengthM += dist2d(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1]);
  }
  return { points, lengthM, onNetwork: true };
}

export function polylineLength(points, fromIndex, alongFromX, alongFromZ) {
  if (!points || points.length < 2) return 0;
  let total = 0;
  let startIdx = Math.max(0, fromIndex || 0);
  if (alongFromX != null && alongFromZ != null && startIdx < points.length) {
    total += dist2d(alongFromX, alongFromZ, points[startIdx][0], points[startIdx][1]);
  }
  for (let i = startIdx; i < points.length - 1; i++) {
    total += dist2d(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1]);
  }
  return total;
}

/** Remaining walk distance along a route polyline from the player's position. */
export function remainingRouteM(points, x, z) {
  if (!points || points.length < 2) return dist2d(x, z, points[0][0], points[0][1]);
  let bestI = 0;
  let bestRemain = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const hit = nearestOnSegment(x, z, points[i][0], points[i][1], points[i + 1][0], points[i + 1][1]);
    let tail = dist2d(hit.x, hit.z, points[i + 1][0], points[i + 1][1]);
    for (let j = i + 1; j < points.length - 1; j++) {
      tail += dist2d(points[j][0], points[j][1], points[j + 1][0], points[j + 1][1]);
    }
    const leg = hit.d + tail;
    if (leg < bestRemain) {
      bestRemain = leg;
      bestI = i;
    }
  }
  const end = points[points.length - 1];
  const toEnd = dist2d(x, z, end[0], end[1]);
  return Math.min(bestRemain, toEnd);
}

export function etaMinutes(distanceM) {
  if (distanceM <= ARRIVE_RADIUS_M) return 0;
  return Math.max(1, Math.ceil((distanceM - ARRIVE_RADIUS_M) / WALK_SPEED_MPS / 60));
}

export function navLabel(distanceM, lang) {
  if (distanceM <= ARRIVE_RADIUS_M) return lang === "en" ? "Arrived" : lang === "ko" ? "도착" : "已到达";
  const meters = Math.round(distanceM);
  const mins = etaMinutes(distanceM);
  if (lang === "en") return `${meters} m · about ${mins} min`;
  if (lang === "ko") return `${meters} m · 약 ${mins}분`;
  return `${meters} 米 · 约 ${mins} 分钟`;
}