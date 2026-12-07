/**
 * Procedural Q-version (chibi) campus walker. Front faces -Z; feet on y = 0.
 * Geometry and materials only — no external mesh assets.
 */

import * as THREE from "three";

const SKIN = 0xf5c8a8;
const OUTLINE = 0x252530;
const EYE_WHITE = 0xf8f8ff;
const PUPIL = 0x15151f;
const CHEEK = 0xff9a9a;

const LOOKS = {
  guest: {
    hair: 0x4a4a52,
    coat: 0x7a848e,
    coatDark: 0x626a72,
    pants: 0x4a4e54,
    shoe: 0x3a3a40,
    pack: 0x6a6258,
    strap: 0x5a544c,
    style: "guest",
  },
  male: {
    hair: 0x241d1a,
    coat: 0x3d6a8a,
    coatDark: 0x2f5570,
    pants: 0x3a4450,
    shoe: 0x22262c,
    pack: 0x9a6a45,
    strap: 0x7a5235,
    style: "male",
  },
  female: {
    hair: 0x241d1a,
    coat: 0xa07850,
    coatDark: 0x7d6140,
    pants: 0x343440,
    shoe: 0x22262c,
    pack: 0x3a4a58,
    strap: 0x2e3e4c,
    style: "female",
  },
};

/** Visual height of the chibi figure (collision/eye heights use walk.mjs EYE_M). */
export const AVATAR_HEIGHT_M = 1.38;
/** Raise the rig so shoe soles meet the walked surface (local feet sit slightly below y=0). */
export const AVATAR_GROUND_LIFT_M = 0.16;

function toonMat(color) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.94,
    metalness: 0,
    flatShading: true,
  });
}

function chibiPart(geometry, color, outline = false) {
  const mesh = new THREE.Mesh(geometry, toonMat(color));
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.avatar = true;
  const root = new THREE.Group();
  root.add(mesh);
  if (outline) {
    const line = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ color: OUTLINE, side: THREE.BackSide }),
    );
    line.scale.setScalar(1.04);
    line.userData.avatar = true;
    line.userData.avatarOutline = true;
    root.add(line);
  }
  return { root, mesh };
}

function shortLimb(radius, length, color) {
  const geo = new THREE.CapsuleGeometry(radius, Math.max(0.08, length - radius * 2), 6, 10);
  return chibiPart(geo, color);
}

/** Q-style student: large head, stub limbs, toon flat color. */
export function buildAvatar() {
  const group = new THREE.Group();
  group.name = "campus-avatar";
  const body = new THREE.Group();
  body.name = "campus-avatar-body";

  const torso = chibiPart(new THREE.SphereGeometry(0.27, 10, 8), LOOKS.guest.coat, true);
  torso.root.position.y = 0.42;
  const pelvis = chibiPart(new THREE.SphereGeometry(0.22, 8, 6), LOOKS.guest.coatDark, false);
  pelvis.root.position.y = 0.28;
  const pack = chibiPart(new THREE.SphereGeometry(0.16, 8, 8), LOOKS.guest.pack, false);
  pack.root.position.set(0, 0.5, 0.14);
  const strapL = chibiPart(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 6), LOOKS.guest.strap, false);
  strapL.root.position.set(-0.1, 0.52, -0.04);
  const strapR = chibiPart(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 6), LOOKS.guest.strap, false);
  strapR.root.position.set(0.1, 0.52, -0.04);

  const head = new THREE.Group();
  head.name = "campus-avatar-head";
  head.position.y = 0.82;
  const skull = chibiPart(new THREE.SphereGeometry(0.34, 10, 8), SKIN, true);
  const hairCap = chibiPart(
    new THREE.SphereGeometry(0.355, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    LOOKS.guest.hair,
    false,
  );
  hairCap.root.position.y = 0.08;
  const fringe = chibiPart(new THREE.BoxGeometry(0.48, 0.1, 0.08), LOOKS.guest.hair, false);
  fringe.root.position.set(0, 0.02, -0.33);
  const hairBack = chibiPart(new THREE.BoxGeometry(0.42, 0.12, 0.08), LOOKS.guest.hair, false);
  hairBack.root.position.set(0, 0.02, 0.3);
  const bob = chibiPart(new THREE.SphereGeometry(0.2, 8, 8), LOOKS.guest.hair, false);
  bob.root.position.set(0, -0.08, 0.28);
  bob.root.scale.set(1.15, 1.25, 0.8);

  const eyeWL = chibiPart(new THREE.SphereGeometry(0.1, 10, 10), EYE_WHITE, false);
  eyeWL.root.position.set(-0.13, 0.04, -0.31);
  const eyeWR = eyeWL.root.clone();
  eyeWR.position.x = 0.13;
  const pupilL = chibiPart(new THREE.SphereGeometry(0.052, 8, 8), PUPIL, false);
  pupilL.root.position.set(-0.13, 0.02, -0.39);
  const pupilR = pupilL.root.clone();
  pupilR.position.x = 0.13;
  const cheekL = chibiPart(new THREE.SphereGeometry(0.05, 6, 6), CHEEK, false);
  cheekL.root.position.set(-0.2, -0.08, -0.28);
  cheekL.root.scale.set(1.2, 0.7, 0.6);
  const cheekR = cheekL.root.clone();
  cheekR.position.x = 0.2;

  head.add(
    skull.root,
    hairCap.root,
    fringe.root,
    hairBack.root,
    bob.root,
    eyeWL.root,
    eyeWR,
    pupilL.root,
    pupilR,
    cheekL.root,
    cheekR,
  );

  const armL = new THREE.Group();
  armL.name = "campus-avatar-arm-left";
  armL.position.set(-0.34, 0.52, 0);
  const armLMesh = shortLimb(0.07, 0.24, LOOKS.guest.coat);
  armLMesh.root.position.y = -0.1;
  armLMesh.root.rotation.z = 0.12;
  const handL = chibiPart(new THREE.SphereGeometry(0.09, 8, 8), SKIN, false);
  handL.root.position.y = -0.22;
  armL.add(armLMesh.root, handL.root);

  const armR = new THREE.Group();
  armR.name = "campus-avatar-arm-right";
  armR.position.set(0.34, 0.52, 0);
  const armRMesh = shortLimb(0.07, 0.24, LOOKS.guest.coat);
  armRMesh.root.position.y = -0.1;
  armRMesh.root.rotation.z = -0.12;
  const handR = chibiPart(new THREE.SphereGeometry(0.09, 8, 8), SKIN, false);
  handR.root.position.y = -0.22;
  armR.add(armRMesh.root, handR.root);

  const legL = new THREE.Group();
  legL.name = "campus-avatar-leg-left";
  legL.position.set(-0.11, 0.3, 0);
  const legLMesh = shortLimb(0.085, 0.26, LOOKS.guest.pants);
  legLMesh.root.position.y = -0.1;
  const shoeL = chibiPart(new THREE.SphereGeometry(0.11, 8, 8), LOOKS.guest.shoe, false);
  shoeL.root.position.set(0, -0.24, -0.03);
  shoeL.root.scale.set(1.35, 0.65, 1.55);
  legL.add(legLMesh.root, shoeL.root);

  const legR = new THREE.Group();
  legR.name = "campus-avatar-leg-right";
  legR.position.set(0.11, 0.3, 0);
  const legRMesh = shortLimb(0.085, 0.26, LOOKS.guest.pants);
  legRMesh.root.position.y = -0.1;
  const shoeR = chibiPart(new THREE.SphereGeometry(0.11, 8, 8), LOOKS.guest.shoe, false);
  shoeR.root.position.set(0, -0.24, -0.03);
  shoeR.root.scale.set(1.35, 0.65, 1.55);
  legR.add(legRMesh.root, shoeR.root);

  body.add(torso.root, pelvis.root, pack.root, strapL.root, strapR.root, head, armL, armR, legL, legR);
  const parts = {
    torso: torso.mesh,
    pelvis: pelvis.mesh,
    pack: pack.mesh,
    strapL: strapL.mesh,
    strapR: strapR.mesh,
    hair: hairCap.mesh,
    fringe: fringe.mesh,
    hairBack: hairBack.mesh,
    bob: bob.mesh,
    armL: armLMesh.mesh,
    armR: armRMesh.mesh,
    legL: legLMesh.mesh,
    legR: legRMesh.mesh,
    shoeL: shoeL.mesh,
    shoeR: shoeR.mesh,
  };
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.34, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false }),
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
  if (!mesh) return;
  if (mesh.material && mesh.material.color) mesh.material.color.setHex(hex);
  if (mesh.children) {
    for (const child of mesh.children) {
      if (child.userData && child.userData.avatarOutline) continue;
      paint(child, hex);
    }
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
  avatar.group.position.set(
    state.x || 0,
    (state.y || 0) + AVATAR_GROUND_LIFT_M,
    state.z || 0,
  );
  avatar.group.rotation.y = -(state.yaw || 0);
  const speed = Math.max(0, Math.min(1, (state.speed || 0) / 4.2));
  const phase = state.phase || 0;
  const swing = Math.sin(phase) * 0.72 * speed;
  const idle = Math.sin((state.time || 0) * 0.0024) * 0.05 * (1 - speed * 0.65);
  avatar.body.position.y = idle;
  if (state.grounded === false) {
    avatar.legL.rotation.x = 0.48;
    avatar.legR.rotation.x = -0.28;
    avatar.armL.rotation.x = -0.62;
    avatar.armR.rotation.x = -0.62;
    avatar.head.position.y = 0.82 + idle;
  } else {
    avatar.legL.rotation.x = swing;
    avatar.legR.rotation.x = -swing;
    avatar.armL.rotation.x = -swing * 0.9;
    avatar.armR.rotation.x = swing * 0.9;
    avatar.head.position.y = 0.82 + Math.sin(phase * 2) * 0.02 * speed;
  }
  avatar.head.rotation.x = Math.max(-0.4, Math.min(0.35, -(state.pitch || 0) * 0.35));
  avatar.head.rotation.z = Math.sin((state.time || 0) * 0.0016) * 0.04 * (1 - speed);
}