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

const HUD_PAINT_MS = 250;
const MINIMAP_PAINT_MS = 200;

function graphSnapKey(graph, x, z) {
  const snap = snapPoint(graph, x, z);
  if (snap.nodeId != null) return `n:${snap.nodeId}`;
  return `xz:${Math.round(x / 2)}:${Math.round(z / 2)}`;
}
import { sampleTerrainY } from "./placement.mjs";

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
  if (shell.navLine) {
    shell.scene?.remove(shell.navLine);
    shell.navLine.geometry?.dispose();
    shell.navLine.material?.dispose();
    shell.navLine = null;
  }
}

export function rebuildRouteLine(shell) {
  disposeRoute(shell);
  if (!shell.scene || !shell.nav?.route?.points?.length) return;
  const sample = (x, z) => (shell.sampleHeight ? shell.sampleHeight(x, z) : sampleTerrainY(shell.terrain, x, z));
  const pts = [];
  for (const [x, z] of shell.nav.route.points) {
    pts.push(new THREE.Vector3(x, sample(x, z) + 0.42, z));
  }
  if (pts.length < 2) return;
  if (shell.walk?.active) {
    while (pts.length > 2) {
      const head = pts[0];
      const d = Math.hypot(head.x - shell.walk.x, head.z - shell.walk.z);
      if (d >= 2.8) break;
      pts.shift();
    }
  }
  if (pts.length < 2) return;
  const onNet = shell.nav.route.onNetwork;
  const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.15);
  const tubularSegments = Math.max(12, pts.length * 6);
  const geom = new THREE.TubeGeometry(curve, tubularSegments, onNet ? 0.34 : 0.3, 6, false);
  const mat = new THREE.MeshBasicMaterial({
    color: onNet ? 0x3d9e96 : 0xff8c42,
    transparent: true,
    opacity: onNet ? 0.58 : 0.52,
    depthTest: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.renderOrder = 14;
  mesh.raycast = () => {};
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
    ctx.strokeStyle = shell.nav.route.onNetwork ? "#2ec4b6" : "#ff8c42";
    ctx.setLineDash(shell.nav.route.onNetwork ? [] : [4, 4]);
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