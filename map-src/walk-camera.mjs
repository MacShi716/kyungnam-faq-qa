/** Third-person camera line-of-sight and near-occluder fade. */

import * as THREE from "three";

const FADE_OPACITY = 0.22;

function fadeTargets(shell) {
  const roots = [];
  for (const child of shell.scene.children) {
    if (child === shell.sky || child === shell.avatar?.group) continue;
    roots.push(child);
  }
  return roots;
}

function isAvatarPart(object) {
  let node = object;
  while (node) {
    if (node.userData && node.userData.avatar) return true;
    node = node.parent;
  }
  return false;
}

function isRouteMesh(object, shell) {
  if (!shell.navLine) return false;
  let node = object;
  while (node) {
    if (node === shell.navLine) return true;
    node = node.parent;
  }
  return false;
}

function destinationOsmId(shell) {
  const dest = shell.nav?.dest;
  if (!dest) return null;
  if (dest.record?.osmId != null) return dest.record.osmId;
  if (dest.record?.building?.osmId != null) return dest.record.building.osmId;
  return null;
}

function isDestinationBuilding(shell, object) {
  const destId = destinationOsmId(shell);
  if (destId == null) return false;
  let node = object;
  while (node) {
    if (node.userData?.osmId === destId) return true;
    node = node.parent;
  }
  return false;
}

export function walkCameraClear(shell, ax, ay, az, bx, by, bz) {
  if (!shell?.scene) return true;
  const origin = new THREE.Vector3(ax, ay, az);
  const target = new THREE.Vector3(bx, by, bz);
  const dir = target.clone().sub(origin);
  const dist = dir.length();
  if (dist < 0.6) return true;
  dir.multiplyScalar(1 / dist);
  const ray = new THREE.Raycaster(origin, dir, 0.12, dist - 0.35);
  const hits = ray.intersectObjects(fadeTargets(shell), true);
  for (const hit of hits) {
    if (isAvatarPart(hit.object)) continue;
    if (isRouteMesh(hit.object, shell)) continue;
    if (hit.object === shell.terrainMesh) continue;
    if (hit.distance < dist - 0.5) return false;
  }
  return true;
}

function rememberMaterial(shell, material) {
  if (!material || shell._camFadeSave?.has(material)) return;
  shell._camFadeSave = shell._camFadeSave || new WeakMap();
  shell._camFadeActive = shell._camFadeActive || new Set();
  shell._camFadeSave.set(material, {
    transparent: material.transparent,
    opacity: material.opacity,
    depthWrite: material.depthWrite,
  });
}

function fadeMaterial(shell, material) {
  if (!material) return;
  rememberMaterial(shell, material);
  material.transparent = true;
  material.opacity = FADE_OPACITY;
  material.depthWrite = false;
  shell._camFadeActive.add(material);
}

function fadeObject(shell, object) {
  if (!object) return;
  if (object.isInstancedMesh || object.isMesh) {
    const mats = Array.isArray(object.material) ? object.material : [object.material];
    for (const mat of mats) fadeMaterial(shell, mat);
    return;
  }
  object.traverse?.((child) => {
    if (child.isMesh) fadeObject(shell, child);
  });
}

export function resetWalkCameraFade(shell) {
  if (!shell?._camFadeActive) return;
  for (const material of shell._camFadeActive) {
    const saved = shell._camFadeSave?.get(material);
    if (!saved) continue;
    material.transparent = saved.transparent;
    material.opacity = saved.opacity;
    material.depthWrite = saved.depthWrite;
    material.needsUpdate = true;
  }
  shell._camFadeActive.clear();
}

export function applyWalkCameraFade(shell) {
  resetWalkCameraFade(shell);
  if (!shell?.walk?.active || !shell.camera) return;
  const walk = shell.walk;
  const target = new THREE.Vector3(walk.x, walk.y + (walk.eyeY != null ? walk.eyeY - walk.y : 1.62), walk.z);
  const origin = shell.camera.position.clone();
  const dir = target.clone().sub(origin);
  const dist = dir.length();
  if (dist < 0.8) return;
  dir.multiplyScalar(1 / dist);
  const ray = new THREE.Raycaster(origin, dir, 0.1, dist - 0.3);
  const hits = ray.intersectObjects(fadeTargets(shell), true);
  for (const hit of hits) {
    if (hit.distance >= dist - 0.45) break;
    if (isAvatarPart(hit.object)) continue;
    if (isRouteMesh(hit.object, shell)) continue;
    if (isDestinationBuilding(shell, hit.object)) continue;
    if (hit.object === shell.terrainMesh) continue;
    fadeObject(shell, hit.object);
    if (shell.trees && shell.trees.includes(hit.object)) {
      for (const tree of shell.trees) fadeObject(shell, tree);
    }
    let node = hit.object;
    while (node && node !== shell.scene) {
      if (node.userData && node.userData.osmId && node.isGroup) {
        if (!isDestinationBuilding(shell, node)) fadeObject(shell, node);
        break;
      }
      node = node.parent;
    }
  }
}