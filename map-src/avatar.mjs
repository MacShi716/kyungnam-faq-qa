/** Rounded low-poly campus walker. Front faces -Z; feet on y = 0. */

import * as THREE from "three";

const SKIN = 0xf0c6a0;

const LOOKS = {
  guest: {
    hair: 0x3a3a3a, coat: 0x6e6e6e, coatDark: 0x5e5e5e, pants: 0x3d3d3d, shoe: 0x3d3d3d, pack: 0x5a5a5a, strap: 0x4e4e4e, style: "guest",
  },
  male: {
    hair: 0x241d1a, coat: 0x2f4f6f, coatDark: 0x243c55, pants: 0x3a4048, shoe: 0x212327, pack: 0x8a5a3a, strap: 0x6b432a, style: "male",
  },
  female: {
    hair: 0x241d1a, coat: 0x8a6a4a, coatDark: 0x6e5438, pants: 0x2a2a32, shoe: 0x212327, pack: 0x2c3a4a, strap: 0x243140, style: "female",
  },
};

export const AVATAR_HEIGHT_M = 1.86;

function part(geometry, color) {
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.04, flatShading: false }),
  );
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.avatar = true;
  return mesh;
}

function capsule(radius, height, color) {
  const group = new THREE.Group();
  const cyl = part(new THREE.CylinderGeometry(radius, radius * 0.96, height, 10, 1), color);
  const capT = part(new THREE.SphereGeometry(radius, 10, 8), color);
  capT.position.y = height / 2;
  const capB = capT.clone();
  capB.position.y = -height / 2;
  group.add(cyl, capT, capB);
  return group;
}

/** Low-poly student with smooth idle/walk limb motion. */
export function buildAvatar() {
  const group = new THREE.Group();
  group.name = "campus-avatar";
  const body = new THREE.Group();
  body.name = "campus-avatar-body";

  const torso = capsule(0.24, 0.52, LOOKS.guest.coat);
  torso.position.y = 1.08;
  const pelvis = part(new THREE.SphereGeometry(0.22, 10, 8), LOOKS.guest.coatDark);
  pelvis.position.y = 0.82;
  const pack = part(new THREE.BoxGeometry(0.34, 0.4, 0.14, 1, 1, 1), LOOKS.guest.pack);
  pack.position.set(0, 1.1, 0.18);
  pack.geometry.translate(0, 0, 0);
  const strapL = part(new THREE.CylinderGeometry(0.03, 0.03, 0.46, 6), LOOKS.guest.strap);
  strapL.position.set(-0.12, 1.12, -0.12);
  const strapR = strapL.clone();
  strapR.position.x = 0.12;

  const head = new THREE.Group();
  head.name = "campus-avatar-head";
  head.position.y = 1.56;
  const skull = part(new THREE.SphereGeometry(0.21, 12, 10), SKIN);
  const hairTop = part(new THREE.SphereGeometry(0.205, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), LOOKS.guest.hair);
  hairTop.position.y = 0.06;
  const fringe = part(new THREE.BoxGeometry(0.36, 0.08, 0.06, 1, 1, 1), LOOKS.guest.hair);
  fringe.position.set(0, 0.04, -0.18);
  const hairBack = fringe.clone();
  hairBack.position.set(0, 0.02, 0.17);
  hairBack.scale.set(0.85, 1.2, 1);
  const bob = part(new THREE.SphereGeometry(0.18, 8, 8), LOOKS.guest.hair);
  bob.position.set(0, -0.12, 0.16);
  bob.scale.set(1.1, 1.35, 0.75);
  const eyeL = part(new THREE.SphereGeometry(0.035, 6, 6), 0x1b1b1f);
  eyeL.position.set(-0.08, 0.02, -0.19);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.08;
  head.add(skull, hairTop, fringe, hairBack, bob, eyeL, eyeR);

  const armL = new THREE.Group();
  armL.name = "campus-avatar-arm-left";
  armL.position.set(-0.28, 1.32, 0);
  const armLMesh = capsule(0.075, 0.5, LOOKS.guest.coat);
  armLMesh.position.y = -0.22;
  const handL = part(new THREE.SphereGeometry(0.08, 8, 8), SKIN);
  handL.position.y = -0.5;
  armL.add(armLMesh, handL);
  const armR = armL.clone();
  armR.name = "campus-avatar-arm-right";
  armR.position.x = 0.28;

  const legL = new THREE.Group();
  legL.name = "campus-avatar-leg-left";
  legL.position.set(-0.1, 0.76, 0);
  const legLMesh = capsule(0.09, 0.62, LOOKS.guest.pants);
  legLMesh.position.y = -0.28;
  const shoeL = part(new THREE.BoxGeometry(0.18, 0.1, 0.28, 1, 1, 1), LOOKS.guest.shoe);
  shoeL.position.set(0, -0.62, -0.04);
  legL.add(legLMesh, shoeL);
  const legR = legL.clone();
  legR.name = "campus-avatar-leg-right";
  legR.position.x = 0.1;

  body.add(torso, pelvis, pack, strapL, strapR, head, armL, armR, legL, legR);
  const parts = {
    torso: torso.children[0],
    pelvis,
    pack,
    strapL,
    strapR,
    hair: hairTop,
    fringe,
    hairBack,
    bob,
    armL: armLMesh.children[0],
    armR: armR.children[0].children[0],
    legL: legLMesh.children[0],
    legR: legR.children[0].children[0],
    shoeL,
    shoeR: legR.children[1],
  };
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 18),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  shadow.name = "campus-avatar-shadow";
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  shadow.userData.avatar = true;
  group.add(body, shadow);
  group.visible = false;
  const avatar = { group, body, head, armL, armR, legL, legR, parts, kind: "guest", breathe: 0 };
  applyAvatarLook(avatar, "guest");
  return avatar;
}

function paint(mesh, hex) {
  if (mesh && mesh.material && mesh.material.color) mesh.material.color.setHex(hex);
  if (mesh && mesh.children) {
    for (const child of mesh.children) paint(child, hex);
  }
}

export function applyAvatarLook(avatar, kind) {
  const look = LOOKS[kind] || LOOKS.guest;
  const parts = avatar.parts;
  if (!parts) return;
  avatar.kind = look.style;
  paint(parts.torso, look.coat);
  paint(parts.pelvis, look.coatDark);
  paint(parts.armL, look.coat);
  paint(parts.armR, look.coat);
  paint(parts.pack, look.pack);
  paint(parts.strapL, look.strap);
  paint(parts.strapR, look.strap);
  paint(parts.legL, look.pants);
  paint(parts.legR, look.pants);
  paint(parts.shoeL, look.shoe);
  paint(parts.shoeR, look.shoe);
  paint(parts.hair, look.hair);
  paint(parts.fringe, look.hair);
  paint(parts.hairBack, look.hair);
  paint(parts.bob, look.hair);
  parts.fringe.visible = look.style === "male";
  parts.hairBack.visible = look.style === "male";
  parts.bob.visible = look.style === "female";
}

export function poseAvatar(avatar, state) {
  if (!avatar || !avatar.group) return;
  const on = !!state.visible;
  avatar.group.visible = on;
  if (!on) return;
  const x = state.x || 0;
  const y = state.y || 0;
  const z = state.z || 0;
  avatar.group.position.set(x, y, z);
  avatar.group.rotation.y = -(state.yaw || 0);
  const speed = Math.max(0, Math.min(1, (state.speed || 0) / 4.2));
  const phase = state.phase || 0;
  const swing = Math.sin(phase) * 0.65 * speed;
  const idle = Math.sin((state.time || 0) * 0.0022) * 0.04 * (1 - speed * 0.7);
  avatar.body.position.y = idle;
  if (state.grounded === false) {
    avatar.legL.rotation.x = 0.42;
    avatar.legR.rotation.x = -0.24;
    avatar.armL.rotation.x = -0.55;
    avatar.armR.rotation.x = -0.55;
  } else {
    avatar.legL.rotation.x = swing;
    avatar.legR.rotation.x = -swing;
    avatar.armL.rotation.x = -swing * 0.85;
    avatar.armR.rotation.x = swing * 0.85;
  }
  avatar.head.rotation.x = Math.max(-0.45, Math.min(0.45, -(state.pitch || 0) * 0.4));
}