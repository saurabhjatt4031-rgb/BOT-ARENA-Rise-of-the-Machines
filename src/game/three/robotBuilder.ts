import * as THREE from 'three';
import { PAINT_FINISHES, ROBOT_CLASSES, WEAPON_SKINS } from '../constants';
import { DestructiblePartsState, RobotClassId, RobotCustomization } from '../types';
import {
  createContactShadowTexture,
  getFaceScreenTexture,
  getRobotArmorTextures,
  getTurbineEyeTexture,
} from './textures';

export type FaceExpression =
  | 'neutral'
  | 'fierce'
  | 'happy'
  | 'hurt'
  | 'overdrive'
  | 'defeated';

export interface RobotRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheelBaseGroup: THREE.Group;
  wheelRollGroups: THREE.Group[];
  frontSteerGroups: THREE.Group[];
  wheelRollAngle: number;
  wheelRadius: number;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  faceScreenMesh: THREE.Mesh;
  faceScreenMat: THREE.MeshStandardMaterial;
  faceEyeColor: string;
  lastFaceKey: string;
  visorMesh: THREE.Mesh;
  lowerJawVisor: THREE.Mesh;
  shieldDome: THREE.Mesh;
  healingRingMesh: THREE.Group;
  gliderGroup: THREE.Group;
  thrusterRing: THREE.Mesh;
  contactShadow: THREE.Mesh;
  armorMaterials: THREE.MeshStandardMaterial[];
  allFadeMaterials: THREE.Material[];
  leftMuzzlePos: THREE.Object3D;
  rightMuzzlePos: THREE.Object3D;
  isBoss?: boolean;
  lightweight?: boolean;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
function getShadowTexture(): THREE.CanvasTexture {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  return sharedShadowTex;
}

let sharedSphereHullGeo: THREE.SphereGeometry | null = null;
let sharedSeamRingGeo: THREE.TorusGeometry | null = null;
let sharedFaceScreenGeo: THREE.SphereGeometry | null = null;
let sharedVisorGeo: THREE.SphereGeometry | null = null;
let sharedShadowPlaneGeo: THREE.PlaneGeometry | null = null;
let sharedHealOuterGeo: THREE.RingGeometry | null = null;
let sharedHealInnerGeo: THREE.CircleGeometry | null = null;
let sharedShieldSphereGeo: THREE.SphereGeometry | null = null;
let sharedShieldWireGeo: THREE.IcosahedronGeometry | null = null;

function ensureSharedGeometries() {
  if (!sharedSphereHullGeo) {
    sharedSphereHullGeo = new THREE.SphereGeometry(
      0.62,
      28,
      22,
      0,
      Math.PI * 2,
      Math.PI * 0.24,
      Math.PI * 0.76
    );
  }
  if (!sharedSeamRingGeo) sharedSeamRingGeo = new THREE.TorusGeometry(0.618, 0.022, 10, 32);
  if (!sharedFaceScreenGeo) {
    sharedFaceScreenGeo = new THREE.SphereGeometry(0.655, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.215);
    sharedFaceScreenGeo.rotateX(Math.PI / 2);
    const posAttr = sharedFaceScreenGeo.attributes.position;
    const uvAttr = sharedFaceScreenGeo.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      uvAttr.setXY(i, 0.5 + vx / 0.64, 0.5 + (vy + 0.01) / 0.39);
    }
    uvAttr.needsUpdate = true;
  }
  if (!sharedVisorGeo) sharedVisorGeo = new THREE.SphereGeometry(0.663, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.11);
  if (!sharedShadowPlaneGeo) sharedShadowPlaneGeo = new THREE.PlaneGeometry(2.3, 2.3);
  if (!sharedHealOuterGeo) sharedHealOuterGeo = new THREE.RingGeometry(4.78, 5.0, 48);
  if (!sharedHealInnerGeo) sharedHealInnerGeo = new THREE.CircleGeometry(4.78, 40);
  if (!sharedShieldSphereGeo) sharedShieldSphereGeo = new THREE.SphereGeometry(1.3, 22, 16);
  if (!sharedShieldWireGeo) sharedShieldWireGeo = new THREE.IcosahedronGeometry(1.32, 1);
}

/**
 * Sculpted aerodynamic floating arm pod using LatheGeometry & ExtrudeGeometry bevels
 * customized uniquely per character: Shadow, Titan, Blaze, and Medic.
 */
function buildWeaponArm(
  side: -1 | 1,
  classId: RobotClassId,
  armorMat: THREE.MeshStandardMaterial,
  weaponMat: THREE.MeshStandardMaterial,
  darkSteelMat: THREE.MeshStandardMaterial,
  orangeMetalMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  chromeTrimMat: THREE.MeshStandardMaterial,
  eyeColor: string,
  castShadows = true
): { arm: THREE.Group; muzzle: THREE.Object3D; extraMats: THREE.Material[] } {
  const arm = new THREE.Group();
  const extraMats: THREE.Material[] = [];

  // 1. Multi-stepped circular mechanical shoulder bearing & rotor core
  const outerCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.19, 0.09, 24),
    darkSteelMat
  );
  outerCollar.rotation.z = Math.PI / 2;
  arm.add(outerCollar);

  const orangeBearing = new THREE.Mesh(
    new THREE.TorusGeometry(0.12, 0.028, 12, 24),
    orangeMetalMat
  );
  orangeBearing.rotation.y = Math.PI / 2;
  orangeBearing.position.x = side * 0.04;
  arm.add(orangeBearing);

  // 2. Telescopic hydraulic strut with 4 machined compression rings
  const innerRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.36, 14),
    darkSteelMat
  );
  innerRod.rotation.z = Math.PI / 2;
  innerRod.position.x = side * 0.21;
  arm.add(innerRod);

  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, 0.025, 16),
      i === 1 ? orangeMetalMat : weaponMat
    );
    ring.rotation.z = Math.PI / 2;
    ring.position.x = side * (0.11 + i * 0.065);
    arm.add(ring);
  }

  // 3. Sculpted aerodynamic floating outer weapon pod
  const podGroup = new THREE.Group();
  podGroup.position.x = side * 0.48;

  const podProfile = [
    new THREE.Vector2(0.001, -0.44),
    new THREE.Vector2(0.09, -0.36),
    new THREE.Vector2(0.18, -0.18),
    new THREE.Vector2(0.24, 0.05),
    new THREE.Vector2(0.255, 0.24),
    new THREE.Vector2(0.23, 0.34),
    new THREE.Vector2(0.17, 0.36),
  ];
  const podGeo = new THREE.LatheGeometry(podProfile, 26);
  podGeo.rotateX(Math.PI / 2);
  const podShell = new THREE.Mesh(podGeo, armorMat);
  podShell.scale.set(0.88, 1.18, 1.0);
  podShell.castShadow = castShadows;
  podShell.receiveShadow = castShadows;
  podGroup.add(podShell);

  const innerPlate = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 20, 16),
    orangeMetalMat
  );
  innerPlate.scale.set(0.32, 0.96, 1.25);
  innerPlate.position.x = -side * 0.14;
  podGroup.add(innerPlate);

  const stripeColor =
    classId === 'shadow'
      ? 0xa855f7
      : classId === 'titan'
      ? 0x38bdf8
      : classId === 'blaze'
      ? 0xf97316
      : 0x10b981;
  const stripeMat = new THREE.MeshStandardMaterial({
    color: stripeColor,
    emissive: stripeColor,
    emissiveIntensity: 0.45,
    metalness: 0.5,
    roughness: 0.25,
  });
  extraMats.push(stripeMat);
  const trimBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.235, 0.016, 8, 24),
    stripeMat
  );
  trimBand.position.z = 0.22;
  trimBand.scale.set(0.9, 1.18, 1);
  podGroup.add(trimBand);

  // Front recessed mechanical muzzle turbine port
  const muzzleHousing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.19, 0.14, 22),
    darkSteelMat
  );
  muzzleHousing.rotation.x = Math.PI / 2;
  muzzleHousing.position.z = 0.31;
  podGroup.add(muzzleHousing);

  const muzzleCoreMat = new THREE.MeshStandardMaterial({
    map: getTurbineEyeTexture(eyeColor),
    emissiveMap: getTurbineEyeTexture(eyeColor),
    emissive: new THREE.Color(eyeColor),
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  extraMats.push(muzzleCoreMat);
  const muzzleCore = new THREE.Mesh(new THREE.CircleGeometry(0.135, 22), muzzleCoreMat);
  muzzleCore.position.z = 0.382;
  podGroup.add(muzzleCore);

  // Dorsal stabilizer vane
  const vaneShape = new THREE.Shape();
  vaneShape.moveTo(-0.22, 0);
  vaneShape.lineTo(0.16, 0);
  vaneShape.lineTo(0.06, 0.1);
  vaneShape.lineTo(-0.18, 0.08);
  vaneShape.closePath();
  const vaneGeo = new THREE.ExtrudeGeometry(vaneShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  vaneGeo.rotateY(Math.PI / 2);
  const dorsalVane = new THREE.Mesh(vaneGeo, darkSteelMat);
  dorsalVane.position.set(-0.016, 0.26, -0.04);
  podGroup.add(dorsalVane);

  const podCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.13, 0.08, 16),
    orangeMetalMat
  );
  podCap.rotation.x = Math.PI / 2;
  podCap.position.z = -0.39;
  podGroup.add(podCap);

  // Distinct character hardware per the 4 playable classes
  if (classId === 'shadow') {
    // Sleek stealth profile + curved violet phase blades + swept stealth winglet
    podShell.scale.set(0.76, 1.04, 1.08);
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.lineTo(0.075, 0.16);
    bladeShape.lineTo(0.015, 0.72);
    bladeShape.lineTo(-0.025, 0.56);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    bladeGeo.rotateX(Math.PI / 2);
    const blade = new THREE.Mesh(bladeGeo, accentMat);
    blade.position.set(0, -0.08, 0.24);
    podGroup.add(blade);

    const winglet = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.028, 0.36),
      darkSteelMat
    );
    winglet.position.set(side * 0.18, 0.12, -0.14);
    winglet.rotation.z = side * -0.45;
    winglet.rotation.y = side * -0.22;
    podGroup.add(winglet);
  } else if (classId === 'titan') {
    // Bulky armored pauldrons + twin heavy siege cannon barrels + barrier emitter projector
    podShell.scale.set(1.14, 1.32, 1.15);
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(-0.24, -0.34);
    shieldShape.lineTo(0.24, -0.28);
    shieldShape.lineTo(0.28, 0.28);
    shieldShape.lineTo(-0.24, 0.34);
    shieldShape.closePath();
    const pauldronGeo = new THREE.ExtrudeGeometry(shieldShape, {
      depth: 0.085,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 3,
    });
    const pauldron = new THREE.Mesh(pauldronGeo, armorMat);
    pauldron.rotation.y = (side * Math.PI) / 2;
    pauldron.position.set(side * 0.24, 0.14, -0.02);
    pauldron.castShadow = true;
    podGroup.add(pauldron);

    for (const bx of [-0.075, 0.075]) {
      const cannon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.058, 0.5, 14),
        darkSteelMat
      );
      cannon.rotation.x = Math.PI / 2;
      cannon.position.set(bx, -0.02, 0.45);
      podGroup.add(cannon);
    }

    const shieldNode = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), accentMat);
    shieldNode.position.set(side * 0.28, 0.16, 0.14);
    podGroup.add(shieldNode);
  } else if (classId === 'blaze') {
    // High-speed turbo-jet side afterburner pod + elongated striker barrel + flame splitter fins
    podShell.scale.set(0.84, 1.12, 1.14);
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.06, 0.54, 16),
      darkSteelMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, 0.44);
    podGroup.add(barrel);

    const turboPod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.115, 0.44, 18),
      chromeTrimMat
    );
    turboPod.rotation.x = Math.PI / 2;
    turboPod.position.set(side * 0.18, 0.12, -0.14);
    podGroup.add(turboPod);

    const turboCore = new THREE.Mesh(new THREE.CircleGeometry(0.08, 16), accentMat);
    turboCore.rotation.y = Math.PI;
    turboCore.position.set(side * 0.18, 0.12, -0.365);
    podGroup.add(turboCore);
  } else {
    // Medic: Bio-cryo restorative canister on left pod + precision tri-barrel applicator on right pod
    if (side === -1) {
      const cryoGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.095, 0.095, 0.34, 18),
        accentMat
      );
      cryoGlass.rotation.x = Math.PI / 2;
      cryoGlass.position.set(-0.08, 0.14, 0.04);
      podGroup.add(cryoGlass);

      const nozzle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.095, 0.055, 0.4, 16),
        orangeMetalMat
      );
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(0, 0, 0.42);
      podGroup.add(nozzle);
    } else {
      for (const offset of [
        [-0.045, 0.045],
        [0.045, 0.045],
        [0, -0.045],
      ]) {
        const miniBarrel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.026, 0.026, 0.44, 10),
          darkSteelMat
        );
        miniBarrel.rotation.x = Math.PI / 2;
        miniBarrel.position.set(offset[0], offset[1], 0.42);
        podGroup.add(miniBarrel);
      }
    }
  }

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, classId === 'blaze' ? 0.72 : 0.58);
  podGroup.add(muzzle);

  arm.add(podGroup);
  return { arm, muzzle, extraMats };
}

export function buildRobotRig(
  classId: RobotClassId,
  customization: RobotCustomization,
  teamColorOverride?: string,
  isSoftwareGl = false,
  lightweight = false
): RobotRig {
  ensureSharedGeometries();
  const cfg = ROBOT_CLASSES[classId];
  const paint = PAINT_FINISHES[customization.paint];
  const weaponSkin = WEAPON_SKINS[customization.weaponSkin];
  const castShadows = !lightweight && !isSoftwareGl;

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = cfg.hoverHeight;
  bodyGroup.scale.setScalar(cfg.bodyScale);
  root.add(bodyGroup);

  const primaryHex = teamColorOverride
    ? '#' +
      new THREE.Color(paint.primary)
        .lerp(new THREE.Color(teamColorOverride), 0.14)
        .getHexString()
    : paint.primary;

  const armorTex = getRobotArmorTextures(primaryHex, cfg.accentColor);

  const armorMat: THREE.MeshStandardMaterial = lightweight
    ? new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: armorTex.map,
        metalness: 0.65,
        roughness: 0.36,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: armorTex.map,
        roughnessMap: armorTex.roughnessMap,
        bumpMap: armorTex.bumpMap,
        bumpScale: 0.018,
        metalness: 0.72,
        roughness: 0.32,
        clearcoat: isSoftwareGl ? 0.25 : 0.88,
        clearcoatRoughness: 0.14,
      });

  const chromeTrimMat: THREE.MeshStandardMaterial = lightweight
    ? new THREE.MeshStandardMaterial({
        color: new THREE.Color(paint.secondary),
        metalness: 0.85,
        roughness: 0.24,
      })
    : new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(paint.secondary),
        metalness: 0.92,
        roughness: 0.18,
        clearcoat: isSoftwareGl ? 0.1 : 0.6,
      });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.82,
    roughness: 0.34,
  });

  const weaponMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(weaponSkin.color),
    metalness: weaponSkin.metalness,
    roughness: 0.28,
  });

  const orangeMetalMat = new THREE.MeshStandardMaterial({
    color: classId === 'blaze' ? 0xf97316 : classId === 'medic' ? 0x10b981 : classId === 'titan' ? 0x0284c7 : 0x7c3aed,
    emissive: classId === 'blaze' ? 0x9a3412 : classId === 'medic' ? 0x065f46 : classId === 'titan' ? 0x075985 : 0x4c1d95,
    emissiveIntensity: 0.28,
    metalness: 0.65,
    roughness: 0.24,
  });

  const crestGoldMat: THREE.MeshStandardMaterial = lightweight
    ? new THREE.MeshStandardMaterial({
        color: classId === 'shadow' ? 0xc084fc : classId === 'medic' ? 0x34d399 : 0xf59e0b,
        emissive: classId === 'shadow' ? 0x6b21a8 : classId === 'medic' ? 0x059669 : 0xb45309,
        emissiveIntensity: 0.22,
        metalness: 0.72,
        roughness: 0.24,
      })
    : new THREE.MeshPhysicalMaterial({
        color: classId === 'shadow' ? 0xc084fc : classId === 'medic' ? 0x34d399 : 0xf59e0b,
        emissive: classId === 'shadow' ? 0x6b21a8 : classId === 'medic' ? 0x059669 : 0xb45309,
        emissiveIntensity: 0.22,
        metalness: 0.78,
        roughness: 0.2,
        clearcoat: 0.7,
      });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.accentColor),
    emissive: new THREE.Color(cfg.accentColor),
    emissiveIntensity: 1.6,
    roughness: 0.18,
    metalness: 0.2,
  });

  // 1. Primary spherical armor hull with open front face cavity (+Z opening)
  const sphereHull = new THREE.Mesh(sharedSphereHullGeo!, armorMat);
  sphereHull.rotation.x = Math.PI / 2;
  sphereHull.castShadow = castShadows;
  sphereHull.receiveShadow = castShadows;
  bodyGroup.add(sphereHull);

  // Equatorial machined seam ring
  const seamRing = new THREE.Mesh(sharedSeamRingGeo!, chromeTrimMat);
  seamRing.rotation.x = Math.PI / 2;
  bodyGroup.add(seamRing);

  // Rear exhaust manifold, twin angled booster bells & character silhouette pack
  const rearHousing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.32, 0.16, 24),
    darkSteelMat
  );
  rearHousing.rotation.x = Math.PI / 2;
  rearHousing.position.z = -0.54;
  bodyGroup.add(rearHousing);

  const rearCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.18, 20),
    orangeMetalMat
  );
  rearCore.rotation.x = Math.PI / 2;
  rearCore.position.z = -0.56;
  bodyGroup.add(rearCore);

  const boosterGlowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(customization.boosterColor),
    emissive: new THREE.Color(customization.boosterColor),
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });

  for (const s of [-1, 1]) {
    const nozzleGroup = new THREE.Group();
    nozzleGroup.position.set(s * 0.27, -0.1, -0.52);
    nozzleGroup.rotation.y = s * 0.22;
    nozzleGroup.rotation.x = 0.12;

    const bell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.125, 0.16, 18),
      chromeTrimMat
    );
    bell.rotation.x = Math.PI / 2;
    nozzleGroup.add(bell);

    const flameCore = new THREE.Mesh(new THREE.CircleGeometry(0.082, 16), boosterGlowMat);
    flameCore.rotation.y = Math.PI;
    flameCore.position.z = -0.082;
    nozzleGroup.add(flameCore);
    bodyGroup.add(nozzleGroup);

    const fin = new THREE.Mesh(
      new THREE.BoxGeometry(
        classId === 'shadow' ? 0.035 : 0.048,
        classId === 'blaze' ? 0.34 : 0.24,
        classId === 'shadow' ? 0.34 : 0.22
      ),
      classId === 'blaze' ? orangeMetalMat : darkSteelMat
    );
    fin.position.set(s * 0.28, 0.34, -0.36);
    fin.rotation.z = -s * (classId === 'shadow' ? 0.62 : 0.42);
    fin.rotation.x = -0.35;
    bodyGroup.add(fin);
  }

  // Unique back silhouette module per character
  if (classId === 'medic') {
    // Glowing emerald bio-cross pack on Medic's back
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 0.06), accentMat);
    crossV.position.set(0, 0.12, -0.64);
    bodyGroup.add(crossV);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.06), accentMat);
    crossH.position.set(0, 0.12, -0.64);
    bodyGroup.add(crossH);
  } else if (classId === 'titan') {
    // Heavy dorsal reactor collar & armor plates
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.24), armorMat);
    collar.position.set(0, 0.38, -0.44);
    bodyGroup.add(collar);
  } else if (classId === 'blaze') {
    // Dual high-thrust turbo spine thrusters
    for (const sx of [-0.16, 0.16]) {
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.28, 16), darkSteelMat);
      jet.rotation.x = Math.PI / 2 - 0.22;
      jet.position.set(sx, 0.22, -0.6);
      bodyGroup.add(jet);
    }
  } else if (classId === 'shadow') {
    // Stealth cloak dorsal spine cowl
    const shroud = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.56, 6), darkSteelMat);
    shroud.rotation.x = -Math.PI / 2 - 0.18;
    shroud.position.set(0, 0.22, -0.52);
    bodyGroup.add(shroud);
  }

  // 2. Curved OLED Face Screen + Chrome Frame Bezel + Upper/Lower Visor Cowlings
  const visorBezel = new THREE.Mesh(
    new THREE.TorusGeometry(0.43, 0.042, 16, 40),
    chromeTrimMat
  );
  visorBezel.position.z = 0.452;
  bodyGroup.add(visorBezel);

  const initialFaceKey = `${customization.eyeColor}_neutral_o`;
  const initialFaceTex = getFaceScreenTexture(customization.eyeColor, 'neutral', false);
  const faceScreenMat = new THREE.MeshStandardMaterial({
    map: initialFaceTex,
    emissiveMap: initialFaceTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.95,
    roughness: 0.42,
    metalness: 0.08,
  });
  const faceScreenMesh = new THREE.Mesh(sharedFaceScreenGeo!, faceScreenMat);
  faceScreenMesh.position.set(0, 0, -0.06);
  bodyGroup.add(faceScreenMesh);

  const blueVisorMat: THREE.MeshStandardMaterial = lightweight
    ? new THREE.MeshStandardMaterial({
        color: new THREE.Color(cfg.visorColor),
        metalness: 0.45,
        roughness: 0.28,
        emissive: new THREE.Color(cfg.visorColor),
        emissiveIntensity: 0.05,
      })
    : new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(cfg.visorColor),
        metalness: 0.5,
        roughness: 0.24,
        clearcoat: 0.35,
        clearcoatRoughness: 0.22,
        emissive: new THREE.Color(cfg.visorColor),
        emissiveIntensity: 0.03,
      });

  const visorMesh = new THREE.Mesh(sharedVisorGeo!, blueVisorMat);
  visorMesh.rotation.x = Math.PI / 2 - 0.61;
  visorMesh.position.set(0, 0, -0.06);
  bodyGroup.add(visorMesh);

  const lowerJawVisor = new THREE.Mesh(sharedVisorGeo!, blueVisorMat);
  lowerJawVisor.rotation.x = Math.PI / 2 + 0.64;
  lowerJawVisor.position.set(0, 0, -0.06);
  bodyGroup.add(lowerJawVisor);

  // 4. Side Circular Shoulder Socket Rings on Sphere Body
  for (const s of [-1, 1]) {
    const flankRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.036, 12, 28),
      chromeTrimMat
    );
    flankRing.rotation.y = Math.PI / 2;
    flankRing.position.set(s * 0.57, -0.02, 0.02);
    bodyGroup.add(flankRing);

    const flankWell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.06, 24),
      darkSteelMat
    );
    flankWell.rotation.z = Math.PI / 2;
    flankWell.position.set(s * 0.56, -0.02, 0.02);
    bodyGroup.add(flankWell);
  }

  // 5. Sculpted Character Head Crest
  const crestGroup = new THREE.Group();
  crestGroup.position.set(0, 0.59, 0.02);
  const crestBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.44), chromeTrimMat);
  crestGroup.add(crestBase);

  const effectiveCrest = customization.crest;
  if (effectiveCrest === 'crest_titan' || (classId === 'titan' && effectiveCrest === 'crest_blaze')) {
    const hornShape = new THREE.Shape();
    hornShape.moveTo(0, 0);
    hornShape.lineTo(0.08, 0.02);
    hornShape.lineTo(0.14, 0.34);
    hornShape.lineTo(0.04, 0.38);
    hornShape.lineTo(-0.02, 0.14);
    hornShape.closePath();
    const hornGeo = new THREE.ExtrudeGeometry(hornShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(hornGeo, crestGoldMat);
      horn.position.set(s * 0.14, 0.02, -0.02);
      horn.rotation.z = -s * 0.2;
      crestGroup.add(horn);
    }
  } else if (effectiveCrest === 'crest_shadow') {
    const finShape = new THREE.Shape();
    finShape.moveTo(-0.26, 0);
    finShape.lineTo(0.2, 0);
    finShape.lineTo(-0.02, 0.3);
    finShape.lineTo(-0.24, 0.22);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    finGeo.rotateY(Math.PI / 2);
    const fin = new THREE.Mesh(finGeo, crestGoldMat);
    fin.position.set(-0.035, 0.02, 0);
    crestGroup.add(fin);
  } else if (effectiveCrest === 'crest_medic') {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.026, 10, 28), accentMat);
    halo.rotation.x = Math.PI / 2 - 0.2;
    halo.position.set(0, 0.16, -0.02);
    crestGroup.add(halo);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.14, 14), crestGoldMat);
    beacon.position.set(0, 0.08, 0);
    crestGroup.add(beacon);
  } else {
    // Triple-rib beveled aero crest (Blaze default)
    const ribShape = new THREE.Shape();
    ribShape.moveTo(-0.22, 0);
    ribShape.lineTo(0.22, 0);
    ribShape.lineTo(0.18, 0.085);
    ribShape.lineTo(-0.18, 0.085);
    ribShape.closePath();
    const ribGeo = new THREE.ExtrudeGeometry(ribShape, {
      depth: 0.085,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    ribGeo.rotateY(Math.PI / 2);
    for (let i = -1; i <= 1; i++) {
      const rib = new THREE.Mesh(ribGeo, crestGoldMat);
      rib.position.set(i * 0.125 - 0.042, 0.015, 0);
      crestGroup.add(rib);
    }
  }
  bodyGroup.add(crestGroup);

  // 6. Detached Articulated Arms & Weapon Pods
  const left = buildWeaponArm(
    -1,
    classId,
    armorMat,
    weaponMat,
    darkSteelMat,
    orangeMetalMat,
    accentMat,
    chromeTrimMat,
    customization.eyeColor,
    castShadows
  );
  left.arm.position.set(-0.62, -0.02, 0.02);
  bodyGroup.add(left.arm);

  const right = buildWeaponArm(
    1,
    classId,
    armorMat,
    weaponMat,
    darkSteelMat,
    orangeMetalMat,
    accentMat,
    chromeTrimMat,
    customization.eyeColor,
    castShadows
  );
  right.arm.position.set(0.62, -0.02, 0.02);
  bodyGroup.add(right.arm);

  // 7. Lower Turret Socket & Sky-Drop Boost Ring (hidden when driving on wheels)
  const turretSocket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.14, 22),
    darkSteelMat
  );
  turretSocket.position.y = -0.58;
  bodyGroup.add(turretSocket);

  const thrusterMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(customization.boosterColor),
    emissive: new THREE.Color(customization.boosterColor),
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const thrusterRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.21, 0.036, 10, 24),
    thrusterMat
  );
  thrusterRing.rotation.x = Math.PI / 2;
  thrusterRing.position.y = -0.64;
  thrusterRing.visible = false;
  bodyGroup.add(thrusterRing);

  // 7b. Grounded 4-Wheel Suspension Chassis (zero hover gap, tires rest flush at y = 0)
  const wheelBaseGroup = new THREE.Group();
  wheelBaseGroup.scale.setScalar(cfg.bodyScale);
  root.add(wheelBaseGroup);

  const wheelR = 0.295;
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.12,
    roughness: 0.88,
  });

  // Armored lower wheelbase skid plate + front bumper + rear diffuser
  const chassisBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.14, 0.92),
    darkSteelMat
  );
  chassisBlock.position.set(0, wheelR + 0.03, 0);
  chassisBlock.castShadow = castShadows;
  chassisBlock.receiveShadow = castShadows;
  wheelBaseGroup.add(chassisBlock);

  const frontBumper = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.1, 0.14),
    chromeTrimMat
  );
  frontBumper.position.set(0, wheelR + 0.02, 0.51);
  wheelBaseGroup.add(frontBumper);

  for (const hx of [-0.18, 0.18]) {
    const headlight = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.05, 0.04),
      accentMat
    );
    headlight.position.set(hx, wheelR + 0.03, 0.575);
    wheelBaseGroup.add(headlight);
  }

  const rearDiffuser = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.11, 0.12),
    darkSteelMat
  );
  rearDiffuser.position.set(0, wheelR + 0.02, -0.49);
  wheelBaseGroup.add(rearDiffuser);

  // Central hydraulic turret column connecting wheelbase up into spherical torso
  const turretColumn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.26, 0.3, 18),
    darkSteelMat
  );
  turretColumn.position.set(0, wheelR + 0.19, 0);
  turretColumn.castShadow = castShadows;
  wheelBaseGroup.add(turretColumn);

  const swivelBearing = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.032, 10, 24),
    orangeMetalMat
  );
  swivelBearing.rotation.x = Math.PI / 2;
  swivelBearing.position.set(0, wheelR + 0.24, 0);
  wheelBaseGroup.add(swivelBearing);

  // Shared geometries for the 4 wheels (high-contrast treads & spokes so rolling is unmistakable)
  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.22, 22);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.6, wheelR * 0.6, 0.232, 16);
  rimGeo.rotateZ(Math.PI / 2);
  const treadGeo = new THREE.BoxGeometry(0.23, 0.032, 0.068);
  const spokeGeoA = new THREE.BoxGeometry(0.242, wheelR * 1.12, 0.048);
  const spokeGeoB = new THREE.BoxGeometry(0.242, 0.048, wheelR * 1.12);
  const hubRingGeo = new THREE.TorusGeometry(wheelR * 0.44, 0.024, 8, 18);
  hubRingGeo.rotateY(Math.PI / 2);
  const axleGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.34, 10);
  axleGeo.rotateZ(Math.PI / 2);
  const shockGeo = new THREE.CylinderGeometry(0.036, 0.044, 0.24, 10);
  const fenderGeo = new THREE.BoxGeometry(0.22, 0.042, 0.24);

  const wheelRollGroups: THREE.Group[] = [];
  const frontSteerGroups: THREE.Group[] = [];

  for (const sz of [0.37, -0.37]) {
    for (const sx of [-1, 1] as const) {
      // Cross axle & angled shock strut
      const axle = new THREE.Mesh(axleGeo, darkSteelMat);
      axle.position.set(sx * 0.38, wheelR, sz);
      wheelBaseGroup.add(axle);

      const shock = new THREE.Mesh(shockGeo, orangeMetalMat);
      shock.position.set(sx * 0.36, wheelR + 0.11, sz);
      shock.rotation.z = sx * 0.72;
      wheelBaseGroup.add(shock);

      // Steering knuckle + compact wheel arch fender (keeps treads visible from rear & side)
      const steerGroup = new THREE.Group();
      steerGroup.position.set(sx * 0.54, wheelR, sz);
      wheelBaseGroup.add(steerGroup);
      if (sz > 0) frontSteerGroups.push(steerGroup);

      const fender = new THREE.Mesh(fenderGeo, armorMat);
      fender.position.set(0, wheelR + 0.055, 0);
      fender.castShadow = castShadows;
      steerGroup.add(fender);

      // Rolling wheel assembly (tire + 8 visible tread cleats + alloy rim + glowing hub + spokes)
      const rollGroup = new THREE.Group();
      steerGroup.add(rollGroup);
      wheelRollGroups.push(rollGroup);

      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = castShadows;
      tire.receiveShadow = castShadows;
      rollGroup.add(tire);

      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4;
        const cleat = new THREE.Mesh(
          treadGeo,
          k % 4 === 0 ? accentMat : chromeTrimMat
        );
        cleat.position.set(0, Math.cos(ang) * (wheelR - 0.002), Math.sin(ang) * (wheelR - 0.002));
        cleat.rotation.x = -ang;
        rollGroup.add(cleat);
      }

      const rim = new THREE.Mesh(rimGeo, darkSteelMat);
      rollGroup.add(rim);

      const hubRing = new THREE.Mesh(hubRingGeo, accentMat);
      hubRing.position.x = sx * 0.114;
      rollGroup.add(hubRing);

      const spokeA = new THREE.Mesh(spokeGeoA, chromeTrimMat);
      const spokeB = new THREE.Mesh(spokeGeoB, chromeTrimMat);
      rollGroup.add(spokeA, spokeB);
    }
  }

  // 8. Titan Blue Energy Barrier Shield Dome
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.95,
    roughness: 0.15,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const shieldScale = classId === 'titan' ? 1.06 : 0.95;
  const shieldDome = new THREE.Mesh(sharedShieldSphereGeo!, shieldMat);
  shieldDome.scale.setScalar(shieldScale);
  const shieldWire = new THREE.Mesh(
    sharedShieldWireGeo!,
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      wireframe: true,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    })
  );
  shieldDome.add(shieldWire);
  shieldDome.visible = false;
  bodyGroup.add(shieldDome);

  // 8b. Sky-Drop Deployable Wing Pack / Canopy
  const gliderGroup = new THREE.Group();
  gliderGroup.position.set(0, 1.05, -0.18);
  const wingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.accentColor),
    emissive: new THREE.Color(cfg.accentColor),
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.35,
  });
  const wingBeam = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.08, 0.65), darkSteelMat);
  const wingCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.05, 0.85), wingMat);
  wingCanopy.position.y = 0.06;
  const leftFin = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.06, 0.5), wingMat);
  leftFin.position.set(-1.35, -0.06, -0.06);
  leftFin.rotation.z = 0.28;
  const rightFin = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.06, 0.5), wingMat);
  rightFin.position.set(1.35, -0.06, -0.06);
  rightFin.rotation.z = -0.28;
  gliderGroup.add(wingBeam, wingCanopy, leftFin, rightFin);
  gliderGroup.visible = false;
  bodyGroup.add(gliderGroup);

  // 9. Medic 5-Meter Healing Aura Zone Ring (exact 5.0m world radius attached to root)
  const healingRingMesh = new THREE.Group();
  const healOuterRing = new THREE.Mesh(
    sharedHealOuterGeo!,
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  healOuterRing.rotation.x = -Math.PI / 2;
  const healInnerFill = new THREE.Mesh(
    sharedHealInnerGeo!,
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  healInnerFill.rotation.x = -Math.PI / 2;
  healingRingMesh.add(healOuterRing, healInnerFill);
  healingRingMesh.position.y = 0.08;
  healingRingMesh.visible = false;
  root.add(healingRingMesh);

  // 10. Grounded Soft Contact Shadow
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.6,
  });
  const contactShadow = new THREE.Mesh(sharedShadowPlaneGeo!, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  const allFadeMaterials: THREE.Material[] = [
    armorMat,
    chromeTrimMat,
    darkSteelMat,
    weaponMat,
    orangeMetalMat,
    crestGoldMat,
    accentMat,
    blueVisorMat,
    faceScreenMat,
    boosterGlowMat,
    thrusterMat,
    tireMat,
    ...left.extraMats,
    ...right.extraMats,
  ];

  return {
    root,
    bodyGroup,
    wheelBaseGroup,
    wheelRollGroups,
    frontSteerGroups,
    wheelRollAngle: 0,
    wheelRadius: wheelR * cfg.bodyScale,
    leftArm: left.arm,
    rightArm: right.arm,
    faceScreenMesh,
    faceScreenMat,
    faceEyeColor: customization.eyeColor,
    lastFaceKey: initialFaceKey,
    visorMesh,
    lowerJawVisor,
    shieldDome,
    healingRingMesh,
    gliderGroup,
    thrusterRing,
    contactShadow,
    armorMaterials: [armorMat],
    allFadeMaterials,
    leftMuzzlePos: left.muzzle,
    rightMuzzlePos: right.muzzle,
    lightweight,
  };
}

export function buildBossRig(isSoftwareGl = false): RobotRig {
  const rig = buildRobotRig(
    'titan',
    {
      crest: 'crest_titan',
      eyeColor: '#EF4444',
      paint: 'crimson_strike',
      boosterColor: '#F97316',
      weaponSkin: 'gold_champion',
      selectedEmote: 'spark_flex',
    },
    '#DC2626',
    isSoftwareGl
  );
  rig.bodyGroup.scale.setScalar(2.65);
  rig.wheelBaseGroup.scale.setScalar(2.65);
  rig.wheelRadius = 0.295 * 2.65;
  rig.bodyGroup.position.y = 2.8;
  rig.contactShadow.scale.setScalar(2.6);
  rig.isBoss = true;
  return rig;
}

export function animateRobotRig(
  rig: RobotRig,
  params: {
    time: number;
    dt: number;
    speedRatio: number;
    turnRate: number;
    hoverBase: number;
    groundY: number;
    recoilLeft: number;
    recoilRight: number;
    hitFlash: number;
    invisible: boolean;
    shieldActive: boolean;
    healingAuraActive?: boolean;
    skyDropping?: boolean;
    ultActive: boolean;
    skillAnimTimer?: number;
    classId?: RobotClassId;
    emoteTime: number;
    parts?: DestructiblePartsState;
    alive: boolean;
    reloading?: boolean;
    crouching?: boolean;
    expression?: FaceExpression;
    suspensionCompress?: number;
    slopePitch?: number;
    slopeRoll?: number;
    velX?: number;
    velZ?: number;
    actorYaw?: number;
    grounded?: boolean;
  }
) {
  const expr: FaceExpression =
    params.expression ??
    (!params.alive
      ? 'defeated'
      : params.hitFlash > 0
      ? 'hurt'
      : params.ultActive || (params.skillAnimTimer ?? 0) > 0
      ? 'overdrive'
      : params.emoteTime > 0
      ? 'happy'
      : params.recoilLeft > 0.1 || params.recoilRight > 0.1 || params.speedRatio > 0.45
      ? 'fierce'
      : 'neutral');

  const blinkPhase = params.time % 3.6;
  const isBlinking = (expr === 'neutral' || expr === 'fierce') && blinkPhase > 3.44;

  const nextFaceKey = `${rig.faceEyeColor}_${expr}_${isBlinking ? 'b' : 'o'}`;
  if (rig.lastFaceKey !== nextFaceKey) {
    rig.lastFaceKey = nextFaceKey;
    const nextTex = getFaceScreenTexture(rig.faceEyeColor, expr, isBlinking);
    rig.faceScreenMat.map = nextTex;
    rig.faceScreenMat.emissiveMap = nextTex;
    rig.faceScreenMat.needsUpdate = true;
  }

  rig.faceScreenMat.emissiveIntensity =
    expr === 'overdrive'
      ? 1.15 + Math.sin(params.time * 12) * 0.12
      : expr === 'defeated'
      ? 0.45
      : expr === 'hurt'
      ? 1.12
      : 0.95;

  if (!params.alive) {
    rig.bodyGroup.position.y = THREE.MathUtils.lerp(rig.bodyGroup.position.y, 0.42, params.dt * 7);
    rig.bodyGroup.rotation.z = THREE.MathUtils.lerp(rig.bodyGroup.rotation.z, 1.38, params.dt * 5.5);
    rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(rig.bodyGroup.rotation.x, 0.35, params.dt * 5);
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, 0.9, params.dt * 6);
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, 0.9, params.dt * 6);
    rig.thrusterRing.visible = false;
    rig.shieldDome.visible = false;
    rig.healingRingMesh.visible = false;
    rig.gliderGroup.visible = false;
    for (const mat of rig.allFadeMaterials) {
      mat.transparent = false;
      mat.opacity = 1.0;
    }
    return;
  }

  rig.thrusterRing.visible = Boolean(params.skyDropping);
  rig.gliderGroup.visible = Boolean(params.skyDropping);
  const skillT = Math.max(0, params.skillAnimTimer ?? 0);
  let skillBobOffset = 0;
  let skillPitchOffset = 0;
  let skillYawSpin = 0;
  let skillArmRaise = 0;

  if (skillT > 0) {
    const p = Math.min(1, skillT / 0.65);
    if (params.classId === 'shadow') {
      skillBobOffset = -Math.sin(p * Math.PI) * 0.08;
      skillYawSpin = Math.sin(p * Math.PI) * 0.55;
    } else if (params.classId === 'titan') {
      skillBobOffset = Math.sin(p * Math.PI) * 0.06;
      skillArmRaise = -Math.sin(p * Math.PI) * 0.45;
    } else if (params.classId === 'blaze') {
      skillPitchOffset = Math.sin(p * Math.PI) * 0.2;
      skillBobOffset = -Math.sin(p * Math.PI) * 0.04;
    } else if (params.classId === 'medic') {
      skillBobOffset = Math.sin(p * Math.PI) * 0.08;
      skillArmRaise = -Math.sin(p * Math.PI) * 0.65;
    }
  }

  // 4-Wheel Steering & Zero-Slip Rolling Physics:
  // Align wheelbase toward travel vector (using reverse gear when backing up) so wheels roll along movement instead of sliding sideways
  const wrapAngle = (a: number) => {
    let x = a;
    while (x > Math.PI) x -= Math.PI * 2;
    while (x < -Math.PI) x += Math.PI * 2;
    return x;
  };

  const vx = params.velX ?? 0;
  const vz = params.velZ ?? 0;
  const horizSpeed = Math.hypot(vx, vz);
  const currWheelYaw = rig.wheelBaseGroup.rotation.y;
  let targetWheelYaw = currWheelYaw;
  let signedRollSpeed = params.speedRatio * 10;
  let steerAngle = THREE.MathUtils.clamp(params.turnRate * 0.42, -0.38, 0.38);

  if (params.velX !== undefined && params.velZ !== undefined) {
    if (horizSpeed > 0.25 && !params.skyDropping) {
      const yaw = params.actorYaw ?? 0;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const lx = -Math.cos(yaw);
      const lz = Math.sin(yaw);
      const localFwd = vx * fx + vz * fz;
      const localLeft = vx * lx + vz * lz;
      const travelYaw = Math.atan2(localLeft, localFwd);

      const dFwd = wrapAngle(travelYaw - currWheelYaw);
      const dRev = wrapAngle(travelYaw + Math.PI - currWheelYaw);
      if (Math.abs(dRev) < Math.abs(dFwd) - 0.18) {
        targetWheelYaw = travelYaw + Math.PI;
        signedRollSpeed = -horizSpeed * Math.cos(dRev);
      } else {
        targetWheelYaw = travelYaw;
        signedRollSpeed = horizSpeed * Math.cos(dFwd);
      }

      const yawStep = wrapAngle(targetWheelYaw - currWheelYaw);
      rig.wheelBaseGroup.rotation.y = wrapAngle(currWheelYaw + yawStep * Math.min(1, params.dt * 13));

      const turnDir = signedRollSpeed >= 0 ? 1 : -1;
      steerAngle = THREE.MathUtils.clamp(
        yawStep * 1.45 * turnDir + params.turnRate * 0.18,
        -0.46,
        0.46
      );
    } else {
      // Stopped or turning in place: return front wheels to straight and settle wheelbase gently
      steerAngle = THREE.MathUtils.clamp(params.turnRate * 0.28, -0.35, 0.35);
      signedRollSpeed = Math.abs(params.turnRate) > 0.35 ? Math.abs(params.turnRate) * 0.65 : 0;
    }

    const effectiveR = Math.max(0.18, rig.wheelRadius || 0.295);
    const groundGrip = params.grounded === false || params.skyDropping ? 0.22 : 1.0;
    rig.wheelRollAngle += (signedRollSpeed / effectiveR) * groundGrip * params.dt;
  } else {
    rig.wheelRollAngle += (params.speedRatio * 18 + Math.abs(params.turnRate) * 2.5) * params.dt;
  }

  for (const wg of rig.wheelRollGroups) {
    wg.rotation.x = rig.wheelRollAngle;
  }
  for (const fg of rig.frontSteerGroups) {
    fg.rotation.y = THREE.MathUtils.lerp(fg.rotation.y, steerAngle, params.dt * 14);
  }

  // Grounded suspension ride with wheel-coupled micro-rumble, crouch compression & landing compression
  const crouchDrop = params.crouching && !params.skyDropping ? 0.34 : 0;
  const rollVibration =
    params.skyDropping
      ? Math.sin(params.time * 5) * 0.05
      : Math.sin(rig.wheelRollAngle * 2) * 0.01 * params.speedRatio;
  const compress = Math.max(0, params.suspensionCompress ?? 0) + crouchDrop;
  const targetY =
    params.hoverBase -
    compress +
    rollVibration +
    skillBobOffset +
    (params.emoteTime > 0 ? Math.abs(Math.sin(params.emoteTime * 8)) * 0.14 : 0);
  rig.bodyGroup.position.y = THREE.MathUtils.lerp(rig.bodyGroup.position.y, targetY, params.dt * 14);

  // Hug terrain slopes with chassis & wheelbase suspension
  const slopeP = params.skyDropping ? 0 : THREE.MathUtils.clamp(params.slopePitch ?? 0, -0.28, 0.28);
  const slopeR = params.skyDropping ? 0 : THREE.MathUtils.clamp(params.slopeRoll ?? 0, -0.28, 0.28);
  rig.wheelBaseGroup.rotation.x = THREE.MathUtils.lerp(rig.wheelBaseGroup.rotation.x, slopeP, params.dt * 10);
  rig.wheelBaseGroup.rotation.z = THREE.MathUtils.lerp(rig.wheelBaseGroup.rotation.z, slopeR, params.dt * 10);

  const driveTilt = params.velX !== undefined ? THREE.MathUtils.clamp(signedRollSpeed * 0.008, -0.1, 0.1) : params.speedRatio * 0.12;
  const targetPitch = (params.skyDropping ? 0.36 : driveTilt) + (params.crouching ? 0.08 : 0) + skillPitchOffset + slopeP * 0.7;
  const targetRoll = THREE.MathUtils.clamp(-params.turnRate * 0.16 + slopeR * 0.7, -0.26, 0.26);
  rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(rig.bodyGroup.rotation.x, targetPitch, params.dt * 10);
  rig.bodyGroup.rotation.z = THREE.MathUtils.lerp(rig.bodyGroup.rotation.z, targetRoll, params.dt * 10);

  if (params.emoteTime > 0) {
    rig.bodyGroup.rotation.y += params.dt * 10;
  } else {
    rig.bodyGroup.rotation.y = THREE.MathUtils.lerp(rig.bodyGroup.rotation.y, skillYawSpin, params.dt * 8);
  }

  const reloadArmTilt = params.reloading ? 0.62 + Math.sin(params.time * 16) * 0.16 : 0;
  rig.leftArm.position.z = 0.02 - params.recoilLeft * 0.26 + (params.reloading ? 0.06 : 0);
  rig.rightArm.position.z = 0.02 - params.recoilRight * 0.26 + (params.reloading ? 0.06 : 0);
  rig.leftArm.position.y =
    -0.02 + Math.sin(params.time * 4.8) * 0.035 - (params.parts?.leftArmDamaged ? 0.24 : 0) - crouchDrop * 0.18;
  rig.rightArm.position.y =
    -0.02 + Math.cos(params.time * 4.8) * 0.035 - (params.parts?.rightArmDamaged ? 0.24 : 0) - crouchDrop * 0.18;
  rig.leftArm.rotation.x = params.parts?.leftArmDamaged ? 0.7 : reloadArmTilt + skillArmRaise;
  rig.rightArm.rotation.x = params.parts?.rightArmDamaged ? 0.7 : reloadArmTilt + skillArmRaise;

  rig.shieldDome.visible = params.shieldActive || params.ultActive;
  if (rig.shieldDome.visible) {
    rig.shieldDome.rotation.y += params.dt * 1.4;
    const mat = rig.shieldDome.material as THREE.MeshStandardMaterial;
    mat.color.setHex(params.ultActive ? 0xf97316 : 0x38bdf8);
    mat.emissive.setHex(params.ultActive ? 0xea580c : 0x0284c7);
  }

  rig.healingRingMesh.visible = Boolean(params.healingAuraActive);
  if (rig.healingRingMesh.visible) {
    rig.healingRingMesh.position.y = Math.max(0.06, params.groundY - rig.root.position.y + 0.08);
    rig.healingRingMesh.rotation.y += params.dt * 0.9;
    const pulse = 0.98 + Math.sin(params.time * 6) * 0.02;
    rig.healingRingMesh.scale.set(pulse, 1, pulse);
  }

  rig.contactShadow.position.y = Math.max(0.03, params.groundY - rig.root.position.y + 0.03);
  (rig.contactShadow.material as THREE.MeshBasicMaterial).opacity = params.skyDropping
    ? 0.18
    : params.invisible
    ? 0.22
    : 0.6;

  for (const mat of rig.allFadeMaterials) {
    mat.transparent = params.invisible;
    mat.opacity = params.invisible ? 0.22 : 1.0;
  }

  for (const mat of rig.armorMaterials) {
    mat.emissive.setHex(params.hitFlash > 0 ? 0xff4500 : params.ultActive ? 0x451a03 : 0x000000);
    mat.emissiveIntensity = params.hitFlash > 0 ? 0.9 : params.ultActive ? 0.45 : 0;
  }
}
