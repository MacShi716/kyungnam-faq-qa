/** Walk navigation visuals: route line, minimap, fly-to tween helpers. */

import * as THREE from "three";
import {
  ARRIVE_RADIUS_M,
  buildWalkGraph,
  navLabel,
  planWalkRoute,
  remainingRouteM,
  snapPoint,
} from "./nav.mjs";
import { sampleTerrainY } from "./placement.mjs";

const HUD_PAINT_MS = 250;
const MINIMAP_PAINT_MS = 200;
const ROUTE_Y_OFFSET_M = 0.07;
const ROUTE_HALF_WIDTH_M = 0.38;
const ROUTE_SAMPLE_STEP_M = 1.1;
const ROUTE_TRIM_M = 2.6;

function graphSnapKey(graph, x, z) {
  const snap = snapPoint(graph, x, z);
  if (snap.nodeId != null) return `n:${snap.nodeId}`;
  return `xz:${Math.round(x / 2)}:${Math.round(z / 2)}`;
}

export function ensureWalkGraph(shell) {
  if (!shell.walkGraph && shell.layers) shell.walkGraph = buildWalkGraph(shell.layers);
  return shell.walkGraph;
}

export function destinationForRecord(shell, record) {
  if (!record) return null;
  return { x: record.centroid.x, z: record.centroid.z, record };
}

export function setWalkDestination(shell, dest) {
  if (!shell) return;
  shell.nav = shell.nav || {};
  if (!dest) {
    shell.nav.dest = null;
    shell.nav.route = null;
    disposeRoute(shell);
    shell.nav.routeSnapKey = null;
    paintNavHud(shell);
    return;
  }
  shell.nav.dest = dest;
  const graph = ensureWalkGraph(shell);
  const fromX = shell.walk?.active ? shell.walk.x : (shell.camera?.position.x || 0);
  const fromZ = shell.walk?.active ? shell.walk.z : (shell.camera?.position.z || 0);
  shell.nav.route = planWalkRoute(graph, fromX, fromZ, dest.x, dest.z);
  shell.nav.routeSnapKey = graphSnapKey(graph, fromX, fromZ);
  rebuildRouteLine(shell);
  if (shell.walk?.active) refreshWalkNavChrome(shell);
  else paintNavHud(shell);
}

function disposeRoute(shell) {
  if (!shell.navLine) return;
  shell.scene?.remove(shell.navLine);
  shell.navLine.traverse?.((child) => {
    if (!child.isMesh) return;
    child.geometry?.dispose();
    if (Array.isArray(child.material)) child.material.forEach((mat) => mat.dispose());
    else child.material?.dispose();
  });
  shell.navLine = null;
}

function terrainY(shell, x, z) {
  return shell.sampleHeight ? shell.sampleHeight(x, z) : sampleTerrainY(shell.terrain, x, z);
}

/** XZ-linear samples with per-point terrain Y — avoids 3D splines that bow into walls. */
function sampleRouteOnGround(shell, path) {
  const pts = [];
  if (!path || path.length < 2) return pts;
  for (let i = 0; i < path.length - 1; i++) {
    const [x0, z0] = path[i];
    const [x1, z1] = path[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.ceil(len / ROUTE_SAMPLE_STEP_M));
    for (let s = 0; s <= steps; s++) {
      if (i > 0 && s === 0) continue;
      const t = s / steps;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      pts.push(new THREE.Vector3(x, terrainY(shell, x, z) + ROUTE_Y_OFFSET_M, z));
    }
  }
  return pts;
}

function trimRouteNearPlayer(shell, pts) {
  if (!shell.walk?.active || pts.length < 2) return pts;
  let start = 0;
  while (start < pts.length - 1) {
    const p = pts[start];
    if (Math.hypot(p.x - shell.walk.x, p.z - shell.walk.z) >= ROUTE_TRIM_M) break;
    start += 1;
  }
  return pts.slice(start);
}

function buildGroundRibbonGeometry(pts, halfWidth) {
  const positions = [];
  const indices = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    let dx = b.x - a.x;
    let dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.08) continue;
    dx /= len;
    dz /= len;
    const px = -dz * halfWidth;
    const pz = dx * halfWidth;
    const base = positions.length / 3;
    positions.push(
      a.x + px, a.y, a.z + pz,
      a.x - px, a.y, a.z - pz,
      b.x + px, b.y, b.z + pz,
      b.x - px, b.y, b.z - pz,
    );
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
  if (indices.length < 3) return null;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export function rebuildRouteLine(shell) {
  disposeRoute(shell);
  if (!shell.scene || !shell.nav?.route?.points?.length) return;
  let pts = sampleRouteOnGround(shell, shell.nav.route.points);
  pts = trimRouteNearPlayer(shell, pts);
  if (pts.length < 2) return;
  const onNet = shell.nav.route.onNetwork;
  const geom = buildGroundRibbonGeometry(pts, ROUTE_HALF_WIDTH_M);
  if (!geom) return;
  const mat = new THREE.MeshBasicMaterial({
    color: onNet ? 0x4aada4 : 0xff8c42,
    transparent: true,
    opacity: onNet ? 0.72 : 0.55,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.renderOrder = 12;
  mesh.raycast = () => {};
  mesh.userData.routeLine = true;
  if (!onNet) mesh.userData.fallback = true;
  shell.scene.add(mesh);
  shell.navLine = mesh;
}

export function maybeReplanWalkRoute(shell) {
  if (!shell?.walk?.active || !shell.nav?.dest) return false;
  const graph = ensureWalkGraph(shell);
  if (!graph?.nodes?.length) return false;
  const key = graphSnapKey(graph, shell.walk.x, shell.walk.z);
  if (key === shell.nav.routeSnapKey) return false;
  shell.nav.routeSnapKey = key;
  shell.nav.route = planWalkRoute(graph, shell.walk.x, shell.walk.z, shell.nav.dest.x, shell.nav.dest.z);
  rebuildRouteLine(shell);
  return true;
}

export function updateWalkNavigation(shell) {
  if (!shell?.walk?.active || !shell.nav?.dest) return;
  const route = shell.nav.route;
  if (!route) return;
  const remain = remainingRouteM(route.points, shell.walk.x, shell.walk.z);
  shell.nav.distanceM = remain;
  shell.nav.arrived = remain <= ARRIVE_RADIUS_M;
  const now = performance.now();
  if (now - (shell.nav.hudPaintAt || 0) >= HUD_PAINT_MS) {
    shell.nav.hudPaintAt = now;
    paintNavHud(shell);
  }
}

export function maybeDrawMinimap(shell) {
  if (!shell?.walk?.active || !shell.minimap) return;
  const now = performance.now();
  if (now - (shell.nav.minimapAt || 0) < MINIMAP_PAINT_MS) return;
  shell.nav.minimapAt = now;
  drawMinimap(shell);
}

/** Immediate HUD + minimap refresh (walk mode entered or destination changed). */
export function refreshWalkNavChrome(shell) {
  if (!shell?.walk?.active) return;
  shell.nav = shell.nav || {};
  const now = performance.now();
  shell.nav.hudPaintAt = now;
  shell.nav.minimapAt = now;
  paintNavHud(shell);
  drawMinimap(shell);
}

export function paintNavHud(shell) {
  if (!shell.navHud) return;
  const walk = shell.walk;
  if (!walk?.active || !shell.nav?.dest) {
    shell.navHud.hidden = true;
    return;
  }
  shell.navHud.hidden = false;
  const dist = shell.nav.distanceM ?? remainingRouteM(
    shell.nav.route?.points || [[shell.walk.x, shell.walk.z]],
    shell.walk.x,
    shell.walk.z,
  );
  let text = navLabel(dist, shell.lang);
  const fallback = shell.nav.route && !shell.nav.route.onNetwork;
  if (fallback && shell.navFallbackLabel) text += ` · ${shell.navFallbackLabel}`;
  shell.navHud.textContent = text;
  shell.navHud.dataset.arrived = dist <= ARRIVE_RADIUS_M ? "true" : "false";
  shell.navHud.dataset.fallback = fallback ? "true" : "false";
}

export function drawMinimap(shell) {
  const canvas = shell.minimap;
  if (!canvas || !shell.walk?.active) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "rgba(12,16,22,0.72)";
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 10);
  ctx.fill();
  ctx.stroke();
  const cx = shell.walk.x;
  const cz = shell.walk.z;
  const span = 95;
  const toX = (x) => ((x - cx) / span) * (w * 0.42) + w / 2;
  const toY = (z) => ((z - cz) / span) * (h * 0.42) + h / 2;
  if (shell.nav?.route?.points?.length > 1) {
    ctx.strokeStyle = shell.nav.route.onNetwork ? "#4aada4" : "#ff8c42";
    ctx.setLineDash(shell.nav.route.onNetwork ? [] : [4, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < shell.nav.route.points.length; i++) {
      const [x, z] = shell.nav.route.points[i];
      const px = toX(x);
      const py = toY(z);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (shell.nav?.dest) {
    ctx.fillStyle = "#ffb703";
    ctx.beginPath();
    ctx.arc(toX(shell.nav.dest.x), toY(shell.nav.dest.z), 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#48cae4";
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 4.5, 0, Math.PI * 2);
  ctx.fill();
  const yaw = shell.walk.yaw || 0;
  ctx.strokeStyle = "#48cae4";
  ctx.beginPath();
  ctx.moveTo(w / 2, h / 2);
  ctx.lineTo(w / 2 + Math.sin(yaw) * 10, h / 2 - Math.cos(yaw) * 10);
  ctx.stroke();
}

export function startFlyTo(shell, record) {
  if (!shell?.camera || !shell.controls || !record) return;
  shell.highlightUntil = performance.now() + 1800;
  shell.selectedId = record.osmId;
  const targetY = record.seat.baseY + 8;
  const dist = Math.max(55, Math.min(120, Math.hypot(record.centroid.x, record.centroid.z) * 0.08 + 60));
  const endT = new THREE.Vector3(record.centroid.x, targetY, record.centroid.z);
  const endP = new THREE.Vector3(record.centroid.x + dist * 0.55, targetY + dist * 0.35, record.centroid.z + dist * 0.72);
  shell.tween = {
    t0: performance.now(),
    dur: 720,
    sT: shell.controls.target.clone(),
    eT: endT,
    sP: shell.camera.position.clone(),
    eP: endP,
  };
}

export function applyDayPhase(shell, phase) {
  if (!shell?.sun || !shell?.hemi) return;
  const p = Math.max(0, Math.min(1, Number(phase) || 0));
  shell.dayPhase = p;
  const day = 1 - p * 0.55;
  shell.sun.intensity = (shell._baseSunIntensity ?? shell.sun.intensity) * day;
  shell.hemi.intensity = (shell._baseHemiIntensity ?? shell.hemi.intensity) * (0.85 + day * 0.15);
  if (shell.renderer) shell.renderer.toneMappingExposure = (shell.theme === "dark" ? 1.12 : 1.0) * (0.9 + day * 0.1);
}