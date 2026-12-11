import * as THREE from 'three';
import { ARENA_MAPS, POWERUP_INFO } from '../constants';
import { MapId, PowerUpType } from '../types';
import {
  createArenaFloorTexture,
  createAsphaltTexture,
  createKeycapTexture,
  createSkyDomeTexture,
} from './textures';
import {
  ArenaBoxCollider,
  addWalkableStairs,
  buildArmoredVehicle,
  buildOverheadCatwalkBridge,
  buildSandbagBunker,
  buildShippingContainer,
  buildTwoStoryHouse,
  buildWatchtower,
  createTacticalMaterialKit,
} from './tacticalStructures';

export type { ArenaBoxCollider };

export interface MovingPlatform {
  mesh: THREE.Object3D;
  baseX: number;
  baseY: number;
  baseZ: number;
  axis: 'x' | 'y' | 'z';
  amplitude: number;
  speed: number;
  halfW: number;
  halfD: number;
  topOffset: number;
}

export interface HazardZone {
  x: number;
  z: number;
  radius: number;
  kind: 'damage' | 'slippery' | 'conveyor' | 'jump';
  dirX?: number;
  dirZ?: number;
}

export interface PowerUpNode {
  id: string;
  x: number;
  y: number;
  z: number;
  type: PowerUpType;
  mesh: THREE.Group;
  cooldown: number;
}

export interface BuiltArena {
  group: THREE.Group;
  colliders: ArenaBoxCollider[];
  movingPlatforms: MovingPlatform[];
  hazards: HazardZone[];
  powerUps: PowerUpNode[];
  repairStations: THREE.Vector3[];
  capturePoint: THREE.Vector3;
  captureRingMesh: THREE.Mesh;
  safeZoneRingMesh: THREE.Mesh;
  blueSpawns: THREE.Vector3[];
  redSpawns: THREE.Vector3[];
  rushCheckpoints: THREE.Vector3[];
  checkpointMeshes: THREE.Mesh[];
  interactiveSwitch: { pos: THREE.Vector3; mesh: THREE.Object3D; activeTimer: number };
  groundHeightAt: (x: number, z: number) => number;
  update: (time: number, dt: number, focusPos?: THREE.Vector3) => void;
}

export function skyIslandHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r > 136) {
    return Math.max(-1.6, -((r - 136) / 14) * 1.4);
  }
  const dCenter = Math.hypot(x, z);
  const dNorth = Math.hypot(x, z + 78);
  const dEast = Math.hypot(x - 82, z + 10);
  const dSouth = Math.hypot(x + 10, z - 84);
  const dWest = Math.hypot(x + 82, z + 8);
  const dCr1 = Math.hypot(x - 44, z - 44);
  const dCr2 = Math.hypot(x + 44, z - 44);
  const dCr3 = Math.hypot(x - 44, z + 44);
  const dCr4 = Math.hypot(x + 44, z + 44);

  const poiMin = Math.min(
    dCenter - 22,
    dNorth - 25,
    dEast - 22,
    dSouth - 24,
    dWest - 25,
    dCr1 - 9,
    dCr2 - 9,
    dCr3 - 9,
    dCr4 - 9
  );
  const poiMask = THREE.MathUtils.clamp(poiMin / 14, 0, 1);
  const coastMask = THREE.MathUtils.clamp((132 - r) / 16, 0, 1);
  const roadDist = Math.min(Math.abs(x), Math.abs(z));
  const roadMask = THREE.MathUtils.clamp((roadDist - 5.4) / 8, 0, 1);
  const mask = poiMask * coastMask * roadMask;
  if (mask <= 0.001) return 0;

  const wave =
    Math.sin(x * 0.044) * Math.cos(z * 0.044) * 2.1 +
    Math.sin((x + z) * 0.072) * 1.15 +
    1.55;
  return Math.max(0, wave) * mask;
}

const POWERUP_POOL: PowerUpType[] = [
  'health_restore',
  'shield_bubble',
  'speed_boost',
  'double_damage',
  'mega_laser',
  'freeze_bomb',
  'emp_charge',
  'ult_battery',
];

function createEnergyCrate(accentHex: string): THREE.Group {
  const crate = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.72,
    roughness: 0.34,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    metalness: 0.85,
    roughness: 0.22,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  // Recessed glowing power core
  const core = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.35, 1.55), coreMat);
  core.position.y = 0.9;
  crate.add(core);

  // Top & bottom armored caps
  const bottomCap = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.26, 2.05), steelMat);
  bottomCap.position.y = 0.13;
  bottomCap.castShadow = true;
  bottomCap.receiveShadow = true;
  crate.add(bottomCap);

  const topCap = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.26, 2.08), steelMat);
  topCap.position.y = 1.67;
  topCap.castShadow = true;
  crate.add(topCap);

  const lidLatch = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.95), trimMat);
  lidLatch.position.y = 1.84;
  crate.add(lidLatch);

  // Four corner structural pillars
  for (const sx of [-0.88, 0.88]) {
    for (const sz of [-0.88, 0.88]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.5, 0.28), trimMat);
      pillar.position.set(sx, 0.9, sz);
      pillar.castShadow = true;
      crate.add(pillar);
    }
  }

  // Side protective ribs
  for (const ry of [0.6, 1.2]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.12, 1.98), steelMat);
    band.position.y = ry;
    crate.add(band);
  }

  return crate;
}

function createPlasmaBarrel(): THREE.Group {
  const barrel = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.28,
  });
  const drumMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    metalness: 0.52,
    roughness: 0.34,
  });
  const plasmaMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xef4444,
    emissiveIntensity: 1.7,
    roughness: 0.18,
  });

  // Lathe ribbed drum profile
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.68, 0),
    new THREE.Vector2(0.72, 0.25),
    new THREE.Vector2(0.64, 0.55),
    new THREE.Vector2(0.73, 0.72),
    new THREE.Vector2(0.73, 1.38),
    new THREE.Vector2(0.64, 1.55),
    new THREE.Vector2(0.72, 1.85),
    new THREE.Vector2(0.66, 2.08),
    new THREE.Vector2(0.01, 2.08),
  ];
  const bodyMesh = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), drumMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  barrel.add(bodyMesh);

  // Steel top & bottom bands + central glowing plasma containment ring
  for (const ry of [0.16, 1.94]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.71, 0.055, 8, 22), steelMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = ry;
    barrel.add(rim);
  }

  const plasmaCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.28, 20), plasmaMat);
  plasmaCollar.position.y = 1.05;
  barrel.add(plasmaCollar);

  const valveCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.14, 12), steelMat);
  valveCap.position.set(0.28, 2.13, 0);
  barrel.add(valveCap);

  return barrel;
}

function createShieldBarrier(accentHex: string): THREE.Group {
  const barrier = new THREE.Group();
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.8,
    roughness: 0.28,
  });
  const emitterMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.5,
  });
  const paneMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.55,
    roughness: 0.12,
    metalness: 0.15,
    transparent: true,
    opacity: 0.52,
  });

  // Base beam
  const baseBeam = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.26, 0.72), pylonMat);
  baseBeam.position.y = 0.13;
  baseBeam.castShadow = true;
  barrier.add(baseBeam);

  // Two side emitter stanchions
  for (const sx of [-1.75, 1.75]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.95, 0.62), pylonMat);
    pylon.position.set(sx, 1.0, 0);
    pylon.castShadow = true;
    barrier.add(pylon);

    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.44), emitterMat);
    tip.position.set(sx, 2.04, 0);
    barrier.add(tip);
  }

  // Translucent energy barrier screen + top rail
  const pane = new THREE.Mesh(new THREE.BoxGeometry(3.18, 1.55, 0.14), paneMat);
  pane.position.y = 1.08;
  barrier.add(pane);

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.14, 0.28), emitterMat);
  topRail.position.y = 1.92;
  barrier.add(topRail);

  return barrier;
}

function createReactorPillar(accentHex: string): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.28,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 1.9,
    roughness: 0.15,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.05, 0.45, 14), baseMat);
  base.position.y = 0.22;
  base.castShadow = true;
  g.add(base);

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.35, 16), glowMat);
  core.position.y = 1.62;
  g.add(core);

  for (const ry of [0.9, 1.62, 2.34]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.075, 8, 18), baseMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    g.add(ring);
  }

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.9, 0.38, 14), baseMat);
  cap.position.y = 2.95;
  cap.castShadow = true;
  g.add(cap);

  return g;
}

function createBreakablePillar(accentHex: string): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.45,
    roughness: 0.52,
  });
  const seamMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 1.2,
  });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.45, 1.75), stoneMat);
  plinth.position.y = 0.22;
  plinth.castShadow = true;
  g.add(plinth);

  for (const sy of [0.85, 1.75, 2.65]) {
    const block = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.72, 1.32), stoneMat);
    block.position.y = sy;
    block.castShadow = true;
    g.add(block);

    const seam = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.12, 1.38), seamMat);
    seam.position.y = sy + 0.41;
    g.add(seam);
  }

  return g;
}

function createSteppedKeycap(label: string, accentHex: string): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.78,
    roughness: 0.3,
  });
  const switchGlow = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 1.4,
  });
  const kTex = createKeycapTexture(label, accentHex);
  const keyMat = new THREE.MeshStandardMaterial({
    map: kTex,
    roughness: 0.28,
    metalness: 0.35,
  });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.36, 4.5), baseMat);
  plinth.position.y = 0.18;
  plinth.receiveShadow = true;
  g.add(plinth);

  const ledHalo = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 4.2), switchGlow);
  ledHalo.position.y = 0.42;
  g.add(ledHalo);

  const capLower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.95, 0.55, 4), keyMat);
  capLower.rotation.y = Math.PI / 4;
  capLower.position.y = 0.75;
  capLower.castShadow = true;
  capLower.receiveShadow = true;
  g.add(capLower);

  const topPlate = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.38, 3.6), keyMat);
  topPlate.position.y = 1.18;
  topPlate.castShadow = true;
  topPlate.receiveShadow = true;
  g.add(topPlate);

  return g;
}

function createCeramicPlate(): THREE.Group {
  const plate = new THREE.Group();
  const porcelainMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.12,
    metalness: 0.05,
    clearcoat: 0.9,
  });
  const rimStripeMat = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    roughness: 0.25,
    metalness: 0.2,
  });

  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(3.8, 0),
    new THREE.Vector2(4.4, 0.25),
    new THREE.Vector2(5.1, 0.9),
    new THREE.Vector2(4.9, 0.98),
    new THREE.Vector2(3.9, 0.65),
    new THREE.Vector2(0.01, 0.62),
  ];
  const dish = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), porcelainMat);
  dish.castShadow = true;
  dish.receiveShadow = true;
  plate.add(dish);

  const rimBand = new THREE.Mesh(new THREE.TorusGeometry(4.92, 0.08, 8, 32), rimStripeMat);
  rimBand.rotation.x = Math.PI / 2;
  rimBand.position.y = 0.92;
  plate.add(rimBand);

  return plate;
}

function createGearMesh(radius: number, teeth: number, thickness: number, mat: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  const inner = radius * 0.76;
  const outer = radius;
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const a1 = ((i + 0.35) / teeth) * Math.PI * 2;
    const a2 = ((i + 0.5) / teeth) * Math.PI * 2;
    const a3 = ((i + 0.85) / teeth) * Math.PI * 2;
    if (i === 0) shape.moveTo(Math.cos(a0) * inner, Math.sin(a0) * inner);
    else shape.lineTo(Math.cos(a0) * inner, Math.sin(a0) * inner);
    shape.lineTo(Math.cos(a1) * outer, Math.sin(a1) * outer);
    shape.lineTo(Math.cos(a2) * outer, Math.sin(a2) * outer);
    shape.lineTo(Math.cos(a3) * inner, Math.sin(a3) * inner);
  }
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, radius * 0.32, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildArena(mapId: MapId, maxAnisotropy = 4): BuiltArena {
  const cfg = ARENA_MAPS[mapId];
  const group = new THREE.Group();
  const colliders: ArenaBoxCollider[] = [];
  const movingPlatforms: MovingPlatform[] = [];
  const hazards: HazardZone[] = [];
  const powerUps: PowerUpNode[] = [];
  const animatedProps: ((t: number) => void)[] = [];

  const R = cfg.arenaRadius;

  const isLargeRoyaleMap = mapId === 'sky_island';
  const groundHeightAt = isLargeRoyaleMap
    ? (x: number, z: number) => skyIslandHeight(x, z)
    : () => 0;

  const tacticalKit = createTacticalMaterialKit(
    cfg.wallPrimary,
    cfg.wallSecondary,
    cfg.accentColor,
    maxAnisotropy
  );

  // Floor texture & main arena deck
  const floorTex = createArenaFloorTexture(
    cfg.floorColor,
    cfg.accentColor,
    cfg.floorStyle,
    maxAnisotropy
  );
  if (isLargeRoyaleMap) {
    floorTex.repeat.set(36, 36);
    const terrainSize = R * 2 + 12;
    const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, 96, 96);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    const sandCol = new THREE.Color(0xe6c78f);
    const grassCol = new THREE.Color(0x3a6b47);
    const ridgeCol = new THREE.Color(0x5d6e4c);
    const gravelCol = new THREE.Color(0x525e6b);
    const cTmp = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const dist = Math.hypot(vx, vz);
      const vy = dist > R + 2.5 ? -3.4 : skyIslandHeight(vx, vz);
      posAttr.setY(i, vy);

      if (dist > R - 11) {
        cTmp.copy(sandCol);
      } else if (vy > 1.35) {
        cTmp.copy(grassCol).lerp(ridgeCol, Math.min(1, (vy - 1.35) / 2.2));
      } else if (Math.min(Math.abs(vx), Math.abs(vz)) < 6.5 && dist < 110) {
        cTmp.copy(gravelCol);
      } else {
        cTmp.copy(grassCol);
      }
      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.05,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    group.add(terrainMesh);
  } else {
    const floorMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R + 1.5, 1.2, 48),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: cfg.floorStyle === 'marble' ? 0.25 : 0.45,
        metalness: cfg.floorStyle === 'marble' ? 0.15 : 0.35,
      })
    );
    floorMesh.position.y = -0.6;
    floorMesh.receiveShadow = true;
    group.add(floorMesh);
  }

  // Atmospheric gradient / starfield sky dome unique to each place
  const showStars =
    mapId === 'space_station' ||
    mapId === 'neon_city' ||
    mapId === 'varanasi_ghats' ||
    mapId === 'cyber_lab';
  const skyRadius = isLargeRoyaleMap ? 440 : 132;
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(skyRadius, 32, 20),
    new THREE.MeshBasicMaterial({
      map: createSkyDomeTexture(cfg.skyTopColor, cfg.ambientSky, showStars),
      side: THREE.BackSide,
      fog: false,
    })
  );
  group.add(skyDome);

  // Realistic Sun / Moon celestial disc + atmospheric halo & drifting high-altitude clouds
  const celestialGroup = new THREE.Group();
  const sunDiscMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(cfg.sunColor),
    transparent: true,
    opacity: showStars ? 0.88 : 0.96,
    fog: false,
    depthWrite: false,
  });
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(isLargeRoyaleMap ? 18 : 6.5, 24),
    sunDiscMat
  );
  sunDisc.position.set(skyRadius * 0.56, skyRadius * 0.48, skyRadius * 0.42);
  sunDisc.lookAt(0, 0, 0);
  const sunHalo = new THREE.Mesh(
    new THREE.RingGeometry(
      isLargeRoyaleMap ? 18 : 6.5,
      isLargeRoyaleMap ? 40 : 14,
      24
    ),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(cfg.sunColor),
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      fog: false,
      depthWrite: false,
    })
  );
  sunHalo.position.copy(sunDisc.position);
  sunHalo.lookAt(0, 0, 0);
  celestialGroup.add(sunDisc, sunHalo);
  group.add(celestialGroup);

  const cloudGroup = new THREE.Group();
  if (mapId !== 'space_station') {
    const cloudMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(cfg.ambientSky).lerp(new THREE.Color(0xffffff), showStars ? 0.25 : 0.65),
      transparent: true,
      opacity: showStars ? 0.14 : 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    const cloudCount = isLargeRoyaleMap ? 18 : 10;
    const cloudSpread = isLargeRoyaleMap ? 260 : 88;
    const cloudAlt = isLargeRoyaleMap ? 115 : 44;
    for (let i = 0; i < cloudCount; i++) {
      const w = (isLargeRoyaleMap ? 38 : 16) + (i % 4) * (isLargeRoyaleMap ? 14 : 5);
      const h = w * 0.48;
      const cloud = new THREE.Mesh(new THREE.PlaneGeometry(w, h), cloudMat);
      const ang = (i / cloudCount) * Math.PI * 2 + (i % 3) * 0.35;
      const rad = cloudSpread * (0.35 + ((i * 37) % 100) / 150);
      cloud.position.set(
        Math.cos(ang) * rad,
        cloudAlt + (i % 3) * (isLargeRoyaleMap ? 12 : 4.5),
        Math.sin(ang) * rad
      );
      cloud.rotation.x = Math.PI / 2;
      cloud.rotation.z = ang * 0.5;
      cloudGroup.add(cloud);
    }
    group.add(cloudGroup);
  }

  // Extended surrounding backdrop ring (deep animated ocean around Skyfall Island)
  const outerBackdropMat = new THREE.MeshStandardMaterial({
    color: isLargeRoyaleMap ? 0x0284c7 : new THREE.Color(cfg.ambientSky).multiplyScalar(0.9),
    roughness: isLargeRoyaleMap ? 0.22 : 0.85,
    metalness: isLargeRoyaleMap ? 0.25 : 0.1,
  });
  const outerBackdrop = new THREE.Mesh(
    new THREE.RingGeometry(
      isLargeRoyaleMap ? R - 2 : R + 4,
      isLargeRoyaleMap ? R + 270 : R + 110,
      isLargeRoyaleMap ? 64 : 48
    ),
    outerBackdropMat
  );
  outerBackdrop.rotation.x = -Math.PI / 2;
  outerBackdrop.position.y = isLargeRoyaleMap ? -2.2 : -6;
  group.add(outerBackdrop);

  // Map-matched Dynamic Weather Particle Field (rain / dust / embers / cyber-mist / zero-G stardust)
  const weatherCount = 340;
  const weatherBoxHalf = isLargeRoyaleMap ? 44 : 34;
  const weatherHeight = 24;
  const weatherPositions = new Float32Array(weatherCount * 3);
  const weatherSeeds = new Float32Array(weatherCount);
  for (let i = 0; i < weatherCount; i++) {
    weatherPositions[i * 3] = (Math.random() - 0.5) * weatherBoxHalf * 2;
    weatherPositions[i * 3 + 1] = Math.random() * weatherHeight;
    weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * weatherBoxHalf * 2;
    weatherSeeds[i] = 0.65 + Math.random() * 0.7;
  }
  const weatherGeo = new THREE.BufferGeometry();
  const weatherPosAttr = new THREE.BufferAttribute(weatherPositions, 3);
  weatherGeo.setAttribute('position', weatherPosAttr);

  const weatherProfile = (() => {
    switch (mapId) {
      case 'mumbai_skyline':
        return { color: 0x93c5fd, size: 0.22, opacity: 0.58, vx: 3.4, vy: -19.5, vz: 1.6 };
      case 'toxic_jungle':
        return { color: 0x84cc16, size: 0.22, opacity: 0.56, vx: 1.8, vy: -13.5, vz: 1.1 };
      case 'jaipur_fort':
      case 'taj_courtyard':
        return { color: 0xfde68a, size: 0.24, opacity: 0.45, vx: 4.2, vy: -1.4, vz: 2.1 };
      case 'varanasi_ghats':
        return { color: 0xfbbf24, size: 0.26, opacity: 0.62, vx: 0.9, vy: 2.4, vz: 0.6 };
      case 'cyber_lab':
      case 'neon_city':
        return { color: 0x38bdf8, size: 0.2, opacity: 0.52, vx: 0.8, vy: -12.0, vz: 0.5 };
      case 'space_station':
        return { color: 0xe0f2fe, size: 0.22, opacity: 0.6, vx: 0.7, vy: -0.5, vz: 0.4 };
      case 'kitchen_chaos':
      case 'toy_factory':
        return { color: 0xfef08a, size: 0.22, opacity: 0.45, vx: 1.4, vy: 1.3, vz: 0.8 };
      default:
        // sky_island
        return { color: 0xf1f5f9, size: 0.24, opacity: 0.44, vx: 5.5, vy: -2.2, vz: 2.0 };
    }
  })();

  const weatherPoints = new THREE.Points(
    weatherGeo,
    new THREE.PointsMaterial({
      color: weatherProfile.color,
      size: weatherProfile.size,
      transparent: true,
      opacity: weatherProfile.opacity,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  weatherPoints.frustumCulled = false;
  group.add(weatherPoints);

  // Place-themed perimeter rail / balustrade (skipped on open-coast Skyfall Island)
  const railCount = isLargeRoyaleMap ? 0 : 24;
  const isHeritagePlace =
    mapId === 'taj_courtyard' || mapId === 'jaipur_fort' || mapId === 'varanasi_ghats';
  const railMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.wallPrimary),
    emissive: new THREE.Color(cfg.accentColor),
    emissiveIntensity: isHeritagePlace ? 0.18 : 0.55,
    metalness: isHeritagePlace ? 0.2 : 0.65,
    roughness: isHeritagePlace ? 0.55 : 0.25,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.wallSecondary),
    metalness: isHeritagePlace ? 0.18 : 0.78,
    roughness: isHeritagePlace ? 0.5 : 0.28,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.accentColor),
    emissive: new THREE.Color(cfg.accentColor),
    emissiveIntensity: isHeritagePlace ? 0.35 : 0.2,
    metalness: 0.75,
    roughness: 0.22,
  });

  for (let i = 0; i < railCount; i++) {
    const a = (i / railCount) * Math.PI * 2;
    const px = Math.cos(a) * (R - 0.35);
    const pz = Math.sin(a) * (R - 0.35);

    const postGroup = new THREE.Group();
    postGroup.position.set(px, 0, pz);
    postGroup.rotation.y = -a;
    const postBody = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.65, 0.92), postMat);
    postBody.position.y = 0.82;
    postBody.castShadow = true;
    const postCap = isHeritagePlace
      ? new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), capMat)
      : new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.24, 1.06), capMat);
    postCap.position.y = isHeritagePlace ? 1.82 : 1.72;
    postGroup.add(postBody, postCap);
    group.add(postGroup);

    const segAngle = a + Math.PI / railCount;
    const segLen = (2 * Math.PI * R) / railCount;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, segLen * 0.92), railMat);
    bar.position.set(Math.cos(segAngle) * (R - 0.25), 0.72, Math.sin(segAngle) * (R - 0.25));
    bar.rotation.y = -segAngle;
    group.add(bar);
  }

  // Helper to add static box platform / obstacle
  const addBlock = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      topY: y + h,
      mesh,
    });
    return mesh;
  };

  // Map-specific composite 3D miniature landmarks
  if (mapId === 'sky_island') {
    const steelMat = tacticalKit.darkSteel;
    const concreteMat = tacticalKit.concreteWall;
    const fortStoneMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.84, metalness: 0.06 });
    const beaconCyanMat = tacticalKit.accentGlow;

    // Paved Asphalt Cross-Island Road Network (N-S, E-W, and Citadel Ring)
    const roadTexNS = createAsphaltTexture(maxAnisotropy);
    roadTexNS.repeat.set(1, 24);
    const roadMatNS = new THREE.MeshStandardMaterial({
      map: roadTexNS,
      roughness: 0.88,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 206), roadMatNS);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.set(0, 0.04, 2);
    roadNS.receiveShadow = true;
    group.add(roadNS);

    const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 206), roadMatNS);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.rotation.z = Math.PI / 2;
    roadEW.position.set(0, 0.045, 0);
    roadEW.receiveShadow = true;
    group.add(roadEW);

    const ringRoad = new THREE.Mesh(
      new THREE.RingGeometry(21, 27, 48),
      new THREE.MeshStandardMaterial({ color: 0x2b313c, roughness: 0.9, metalness: 0.05 })
    );
    ringRoad.rotation.x = -Math.PI / 2;
    ringRoad.position.y = 0.05;
    ringRoad.receiveShadow = true;
    group.add(ringRoad);

    // 1. CENTRAL REACTOR CITADEL (0, 0) — Enterable Multi-Level Fortress ("Clock Tower / School")
    // Four perimeter compound wings with wide 5m courtyard entry arches
    for (const [wx, wz, ww, wd] of [
      [-8.5, -10.5, 6.2, 2.2],
      [8.5, -10.5, 6.2, 2.2],
      [-8.5, 10.5, 6.2, 2.2],
      [8.5, 10.5, 6.2, 2.2],
      [-10.5, -8.5, 2.2, 4.4],
      [-10.5, 8.5, 2.2, 4.4],
      [10.5, -8.5, 2.2, 4.4],
      [10.5, 8.5, 2.2, 4.4],
    ]) {
      addBlock(wx, 0, wz, ww, 3.3, wd, concreteMat);
    }
    // 2nd-story Elevated Perimeter Sniper Balcony Deck (walk underneath courtyard arches & climb stairs up!)
    for (const [dx, dz, dw, dd] of [
      [0, -10.5, 23.2, 3.6],
      [0, 10.5, 23.2, 3.6],
      [-10.5, 0, 3.6, 17.4],
      [10.5, 0, 3.6, 17.4],
    ]) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(dw, 0.36, dd), steelMat);
      mesh.position.set(dx, 3.48, dz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      colliders.push({
        minX: dx - dw / 2,
        maxX: dx + dw / 2,
        minZ: dz - dd / 2,
        maxZ: dz + dd / 2,
        bottomY: 3.3,
        topY: 3.66,
        mesh,
      });
    }
    // Exterior walkable staircases climbing to Citadel 2nd-floor balcony on West & East sides
    addWalkableStairs(group, colliders, {
      x: -14.8,
      baseY: 0,
      z: 0,
      quarterTurns: 3,
      lx: 0,
      lzStart: -3.2,
      runLength: 5.6,
      width: 2.8,
      yStart: 0,
      yEnd: 3.66,
      stepMat: steelMat,
      railMat: tacticalKit.concreteTrim,
      accentMat: beaconCyanMat,
    });
    addWalkableStairs(group, colliders, {
      x: 14.8,
      baseY: 0,
      z: 0,
      quarterTurns: 1,
      lx: 0,
      lzStart: -3.2,
      runLength: 5.6,
      width: 2.8,
      yStart: 0,
      yEnd: 3.66,
      stepMat: steelMat,
      railMat: tacticalKit.concreteTrim,
      accentMat: beaconCyanMat,
    });
    // Waist-high sniper parapets on outer balcony edge
    for (const [px, pz, pw, pd] of [
      [-6.5, -12.1, 9.2, 0.34],
      [6.5, -12.1, 9.2, 0.34],
      [-6.5, 12.1, 9.2, 0.34],
      [6.5, 12.1, 9.2, 0.34],
      [-12.1, -6.2, 0.34, 8.2],
      [-12.1, 6.2, 0.34, 8.2],
      [12.1, -6.2, 0.34, 8.2],
      [12.1, 6.2, 0.34, 8.2],
    ]) {
      const para = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.95, pd), tacticalKit.concreteTrim);
      para.position.set(px, 4.12, pz);
      group.add(para);
      colliders.push({
        minX: px - pw / 2,
        maxX: px + pw / 2,
        minZ: pz - pd / 2,
        maxZ: pz + pd / 2,
        bottomY: 3.66,
        topY: 4.6,
        mesh: para,
      });
    }
    // Central Reactor Beacon Arch over capture center (leaves capture center walkable!)
    const citadelCore = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 12, 12), beaconCyanMat);
    citadelCore.position.set(0, 10.5, 0);
    group.add(citadelCore);
    const citadelHalo = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.38, 10, 28), beaconCyanMat);
    citadelHalo.rotation.x = Math.PI / 2;
    citadelHalo.position.set(0, 6.4, 0);
    group.add(citadelHalo);

    // 2. NORTH MILITARY AIRFIELD & HANGARS (0, -78)
    for (const hx of [-18, 18]) {
      addBlock(hx, 0, -83, 13, 5.2, 2.2, steelMat);
      addBlock(hx, 0, -67, 13, 5.2, 2.2, steelMat);
      // Side doorway gaps into hangar bay
      addBlock(hx - 6.8, 0, -80, 1.8, 5.2, 5.5, concreteMat);
      addBlock(hx - 6.8, 0, -70, 1.8, 5.2, 5.5, concreteMat);
      // Hangar arched roof
      const roof = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.75, 18.6), tacticalKit.roofMetal);
      roof.position.set(hx, 5.55, -75);
      roof.castShadow = true;
      group.add(roof);
      // Interior hangar bunker cover
      buildSandbagBunker(group, colliders, tacticalKit, { x: hx, z: -75, quarterTurns: 0, length: 4.6 });
    }
    buildWatchtower(group, colliders, tacticalKit, { x: 0, z: -63, quarterTurns: 2, deckY: 3.8 });
    buildArmoredVehicle(group, colliders, tacticalKit, { x: -7.5, z: -86, quarterTurns: 1, variant: 'truck', bodyColor: 0x3f4e3a });
    buildArmoredVehicle(group, colliders, tacticalKit, { x: 7.5, z: -72, quarterTurns: 0, variant: 'jeep', bodyColor: 0x4b5563 });
    buildSandbagBunker(group, colliders, tacticalKit, { x: 0, z: -56, quarterTurns: 0, length: 6.4, lShaped: true });

    const hangarRadar = new THREE.Group();
    hangarRadar.position.set(0, 0, -96);
    const towerShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.2, 11, 10), steelMat);
    towerShaft.position.y = 5.5;
    const dish = new THREE.Mesh(new THREE.ConeGeometry(3.4, 2.2, 14, 1, true), beaconCyanMat);
    dish.position.y = 11.6;
    dish.rotation.x = Math.PI / 3;
    hangarRadar.add(towerShaft, dish);
    group.add(hangarRadar);
    animatedProps.push((t) => {
      hangarRadar.rotation.y = t * 0.7;
    });

    // 3. EAST RADAR & POWER SUBSTATION (82, -10)
    addBlock(82, 0, -10, 12, 2.6, 12, concreteMat);
    addWalkableStairs(group, colliders, {
      x: 73.2,
      baseY: 0,
      z: -10,
      quarterTurns: 1,
      lx: 0,
      lzStart: -2.8,
      runLength: 5.4,
      width: 2.8,
      yStart: 0,
      yEnd: 2.6,
      stepMat: steelMat,
      railMat: tacticalKit.concreteTrim,
      accentMat: beaconCyanMat,
    });
    buildWatchtower(group, colliders, tacticalKit, { x: 93, z: -24, quarterTurns: 0, deckY: 3.7 });
    buildWatchtower(group, colliders, tacticalKit, { x: 93, z: 6, quarterTurns: 2, deckY: 3.7 });
    buildSandbagBunker(group, colliders, tacticalKit, { x: 66, z: -10, quarterTurns: 1, length: 5.2, lShaped: true });
    buildArmoredVehicle(group, colliders, tacticalKit, { x: 82, z: 8, quarterTurns: 1, variant: 'jeep', bodyColor: 0x334155 });

    // 4. SOUTH HARBOR SHIPPING YARD (-10, 84) — Georgopol / Shipyard Maze
    buildShippingContainer(group, colliders, tacticalKit, { x: -24, z: 76, quarterTurns: 1, colorIndex: 0, openTunnel: true });
    buildShippingContainer(group, colliders, tacticalKit, { x: -12, z: 84, quarterTurns: 1, colorIndex: 1, withRamp: true });
    buildShippingContainer(group, colliders, tacticalKit, { x: 2, z: 76, quarterTurns: 0, colorIndex: 2, openTunnel: true });
    buildShippingContainer(group, colliders, tacticalKit, { x: 14, z: 88, quarterTurns: 1, colorIndex: 3, withRamp: true });
    buildShippingContainer(group, colliders, tacticalKit, { x: -22, z: 96, quarterTurns: 1, colorIndex: 4, openTunnel: true });
    buildShippingContainer(group, colliders, tacticalKit, { x: -6, z: 98, quarterTurns: 0, colorIndex: 0 });
    buildShippingContainer(group, colliders, tacticalKit, { x: 10, z: 100, quarterTurns: 0, colorIndex: 2, openTunnel: true });
    // Stacked upper-tier sniper container!
    buildShippingContainer(group, colliders, tacticalKit, { x: -12, baseY: 2.75, z: 84, quarterTurns: 1, colorIndex: 3 });
    buildArmoredVehicle(group, colliders, tacticalKit, { x: -32, z: 88, quarterTurns: 0, variant: 'truck', bodyColor: 0x475569 });
    buildSandbagBunker(group, colliders, tacticalKit, { x: 2, z: 66, quarterTurns: 0, length: 5.8 });

    // Wooden harbor pier jutting south into ocean with pier cover crates
    const pier = new THREE.Mesh(new THREE.BoxGeometry(10, 0.8, 34), tacticalKit.woodDeck);
    pier.position.set(-10, -0.35, R + 8);
    group.add(pier);

    // 5. WEST POCHINKI COMPOUND VILLAGE (-82, -8) — 3 Enterable Two-Story Tactical Houses!
    buildTwoStoryHouse(group, colliders, tacticalKit, {
      x: -91,
      z: -21,
      quarterTurns: 0,
      width: 9.6,
      depth: 8.4,
      wallMat: fortStoneMat,
    });
    buildTwoStoryHouse(group, colliders, tacticalKit, {
      x: -71,
      z: -18,
      quarterTurns: 3,
      width: 9.2,
      depth: 8.0,
      wallMat: fortStoneMat,
    });
    buildTwoStoryHouse(group, colliders, tacticalKit, {
      x: -83,
      z: 11,
      quarterTurns: 2,
      width: 9.6,
      depth: 8.4,
      wallMat: fortStoneMat,
    });
    // Breached compound stone walls + roadblock jeep
    addBlock(-103, 0, -8, 2.2, 3.2, 18, fortStoneMat);
    addBlock(-82, 0, -34, 18, 3.2, 2.2, fortStoneMat);
    buildSandbagBunker(group, colliders, tacticalKit, { x: -64, z: -4, quarterTurns: 1, length: 5.4, lShaped: true });
    buildArmoredVehicle(group, colliders, tacticalKit, { x: -78, z: -4, quarterTurns: 1, variant: 'jeep', bodyColor: 0x57534e });

    // 6. ROADSIDE MILITARY CHECKPOINTS & HIGHWAY COVER ((±44, ±44) + N/S/E/W Roadblocks)
    for (const [cx, cz, qt] of [
      [44, 44, 0],
      [-44, 44, 1],
      [44, -44, 2],
      [-44, -44, 3],
      [0, -40, 0],
      [0, 42, 2],
      [-42, 0, 1],
      [42, 0, 3],
    ] as [number, number, 0 | 1 | 2 | 3][]) {
      buildSandbagBunker(group, colliders, tacticalKit, { x: cx - 3.2, z: cz, quarterTurns: qt, length: 4.8, lShaped: true });
      buildArmoredVehicle(group, colliders, tacticalKit, {
        x: cx + 3.4,
        z: cz + 1.5,
        quarterTurns: ((qt + 1) % 4) as 0 | 1 | 2 | 3,
        variant: qt % 2 === 0 ? 'jeep' : 'truck',
      });
    }

    // 7. INSTANCED MULTI-TIER PINE FOREST & ROCK RIDGES (grounded cleanly on terrain height!)
    const treeCount = 136;
    const trunkGeo = new THREE.CylinderGeometry(0.3, 0.48, 3.6, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 });
    const canopyGeo = new THREE.ConeGeometry(2.45, 4.4, 7);
    const canopyTopGeo = new THREE.ConeGeometry(1.75, 3.6, 7);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
    const canopyTopInst = new THREE.InstancedMesh(canopyTopGeo, canopyMat, treeCount);
    trunkInst.receiveShadow = true;
    canopyInst.castShadow = true;

    const dummy = new THREE.Object3D();
    const treeColor = new THREE.Color();
    const treePalette = [0x15803d, 0x166534, 0x1e7a3a, 0x2a7a3e];
    let placedTrees = 0;
    for (let i = 0; i < 300 && placedTrees < treeCount; i++) {
      const ang = i * 2.399963;
      const rad = 28 + ((i * 19.7) % (R - 38));
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      // Avoid POIs, crossroads & main asphalt roads
      if (
        Math.hypot(tx, tz) < 26 ||
        Math.hypot(tx, tz + 78) < 27 ||
        Math.hypot(tx - 82, tz + 10) < 23 ||
        Math.hypot(tx + 10, tz - 84) < 26 ||
        Math.hypot(tx + 82, tz + 8) < 27 ||
        Math.min(Math.abs(tx), Math.abs(tz)) < 7.5 ||
        Math.hypot(Math.abs(tx) - 44, Math.abs(tz) - 44) < 11
      ) {
        continue;
      }
      const ty = skyIslandHeight(tx, tz);
      const scale = 0.85 + (placedTrees % 5) * 0.15;
      dummy.position.set(tx, ty + 1.8 * scale, tz);
      dummy.rotation.set(0, ang, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(placedTrees, dummy.matrix);

      dummy.position.set(tx, ty + 4.5 * scale, tz);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(placedTrees, dummy.matrix);

      dummy.position.set(tx, ty + 6.4 * scale, tz);
      dummy.updateMatrix();
      canopyTopInst.setMatrixAt(placedTrees, dummy.matrix);

      treeColor.setHex(treePalette[placedTrees % treePalette.length]);
      canopyInst.setColorAt(placedTrees, treeColor);
      canopyTopInst.setColorAt(placedTrees, treeColor.clone().multiplyScalar(1.08));

      colliders.push({
        minX: tx - 0.55 * scale,
        maxX: tx + 0.55 * scale,
        minZ: tz - 0.55 * scale,
        maxZ: tz + 0.55 * scale,
        bottomY: ty,
        topY: ty + 4.5 * scale,
      });
      placedTrees++;
    }
    trunkInst.count = placedTrees;
    canopyInst.count = placedTrees;
    canopyTopInst.count = placedTrees;
    trunkInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    canopyTopInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    if (canopyTopInst.instanceColor) canopyTopInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    canopyTopInst.computeBoundingSphere();
    group.add(trunkInst, canopyInst, canopyTopInst);

    // Instanced rock boulders for natural cover grounded on hills
    const rockCount = 76;
    const rockGeo = new THREE.DodecahedronGeometry(2.1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.08 });
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rockInst.receiveShadow = true;
    const rockPalette = [0x475569, 0x64748b, 0x57534e, 0x52525b];
    let placedRocks = 0;
    for (let i = 0; i < 200 && placedRocks < rockCount; i++) {
      const ang = i * 1.91 + 0.7;
      const rad = 29 + ((i * 29.3) % (R - 36));
      const rx = Math.cos(ang) * rad;
      const rz = Math.sin(ang) * rad;
      if (
        Math.hypot(rx, rz) < 26 ||
        Math.hypot(rx, rz + 78) < 25 ||
        Math.hypot(rx - 82, rz + 10) < 22 ||
        Math.hypot(rx + 10, rz - 84) < 25 ||
        Math.hypot(rx + 82, rz + 8) < 25 ||
        Math.min(Math.abs(rx), Math.abs(rz)) < 7.5
      ) {
        continue;
      }
      const ry = skyIslandHeight(rx, rz);
      const sc = 0.75 + (placedRocks % 4) * 0.35;
      dummy.position.set(rx, ry + sc * 0.9, rz);
      dummy.rotation.set((i % 3) * 0.3, ang, (i % 2) * 0.25);
      dummy.scale.set(sc * 1.25, sc * 0.9, sc * 1.1);
      dummy.updateMatrix();
      rockInst.setMatrixAt(placedRocks, dummy.matrix);
      rockInst.setColorAt(placedRocks, treeColor.setHex(rockPalette[placedRocks % rockPalette.length]));
      colliders.push({
        minX: rx - 1.9 * sc,
        maxX: rx + 1.9 * sc,
        minZ: rz - 1.8 * sc,
        maxZ: rz + 1.8 * sc,
        bottomY: ry,
        topY: ry + 2.1 * sc,
      });
      placedRocks++;
    }
    rockInst.count = placedRocks;
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();
    group.add(rockInst);

    // Extra jump pads connecting outer ridges back toward POIs
    const islandJumpMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.4,
    });
    for (const [jx, jz] of [
      [-44, -44],
      [44, -44],
      [-44, 44],
      [44, 44],
      [0, -52],
      [52, -4],
      [-4, 52],
      [-52, -4],
    ]) {
      const jy = skyIslandHeight(jx, jz);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.24, 18), islandJumpMat);
      pad.position.set(jx, jy + 0.12, jz);
      group.add(pad);
      hazards.push({ x: jx, z: jz, radius: 2.4, kind: 'jump' });
    }
  } else if (mapId === 'cyber_lab') {
    const keys = ['W', 'A', 'S', 'D', 'SHIFT', 'ESC'];
    const keyCoords = [
      [-10, -8],
      [-14, 0],
      [-10, 8],
      [10, 8],
      [14, -1],
      [10, -9],
    ];
    keyCoords.forEach(([kx, kz], idx) => {
      const capGroup = createSteppedKeycap(keys[idx], '#06B6D4');
      capGroup.position.set(kx, 0, kz);
      group.add(capGroup);
      colliders.push({
        minX: kx - 2.25,
        maxX: kx + 2.25,
        minZ: kz - 2.25,
        maxZ: kz + 2.25,
        topY: 1.38,
        mesh: capGroup,
      });
    });

    // Multi-part framed giant lab monitors around perimeter
    const bezelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 });
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      roughness: 0.15,
    });
    for (const sx of [-19, 0, 19]) {
      const monGroup = new THREE.Group();
      monGroup.position.set(sx, 0, -R - 4.5);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.4, 5.5, 14), bezelMat);
      stand.position.y = 2.75;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(14.8, 8.6, 0.9), bezelMat);
      frame.position.y = 8.0;
      const screen = new THREE.Mesh(new THREE.BoxGeometry(13.6, 7.4, 0.2), screenMat);
      screen.position.set(0, 8.0, 0.45);
      monGroup.add(stand, frame, screen);
      monGroup.lookAt(0, 0, 0);
      group.add(monGroup);
    }

    // Articulated multi-jointed robotic assembly arms with glowing claw pincers
    const armMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.65, roughness: 0.3 });
    const jointMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 });
    for (const side of [-1, 1]) {
      const labArm = new THREE.Group();
      labArm.position.set(side * (R - 1.5), 0, -14);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.0, 2.8, 16), jointMat);
      base.position.y = 1.4;
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(1.2, 16, 12), armMat);
      shoulder.position.y = 3.0;
      const boom = new THREE.Mesh(new THREE.BoxGeometry(1.05, 7.2, 1.05), armMat);
      boom.position.set(-side * 1.9, 5.8, 1.8);
      boom.rotation.z = side * 0.45;
      const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.2, 12), jointMat);
      wrist.position.set(-side * 3.5, 8.8, 3.2);
      labArm.add(base, shoulder, boom, wrist);
      group.add(labArm);
      animatedProps.push((t) => {
        labArm.rotation.y = Math.sin(t * 0.9 + side) * 0.45;
      });
    }

    hazards.push({ x: -5, z: -15, radius: 2.6, kind: 'damage' });
    hazards.push({ x: 5, z: 15, radius: 2.6, kind: 'damage' });
  } else if (mapId === 'kitchen_chaos') {
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.92,
      roughness: 0.14,
    });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.72 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.75, roughness: 0.25 });

    // Sculpted Lathe ceramic plates
    for (const [px, pz] of [
      [-23.5, 11.5],
      [23.5, -11.5],
    ]) {
      const plate = createCeramicPlate();
      plate.scale.setScalar(0.84);
      plate.position.set(px, 0, pz);
      group.add(plate);
      colliders.push({ minX: px - 3.9, maxX: px + 3.9, minZ: pz - 3.9, maxZ: pz + 3.9, topY: 0.78, mesh: plate });
    }

    // Wooden cutting boards with recessed handle cutout accents
    for (const [wx, wz] of [
      [-7.0, -24.0],
      [7.0, 24.0],
    ]) {
      const board = new THREE.Group();
      board.position.set(wx, 0, wz);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.35, 4.1), woodMat);
      slab.position.y = 0.68;
      slab.castShadow = true;
      slab.receiveShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.2, 4.2), copperMat);
      trim.position.y = 0.2;
      board.add(slab, trim);
      group.add(board);
      colliders.push({ minX: wx - 2.8, maxX: wx + 2.8, minZ: wz - 2.05, maxZ: wz + 2.05, topY: 1.38, mesh: board });
    }

    // Multi-part sculpted stainless steel spoon bridge behind north catwalk
    const spoonGroup = new THREE.Group();
    spoonGroup.position.set(0, 1.55, -13.8);
    spoonGroup.rotation.y = Math.PI / 2;
    const spoonHandle = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.26, 9.5), steelMat);
    spoonHandle.position.z = -1.6;
    spoonHandle.castShadow = true;
    const spoonBowl = new THREE.Mesh(new THREE.SphereGeometry(2.0, 20, 14, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), steelMat);
    spoonBowl.scale.set(0.95, 0.45, 1.35);
    spoonBowl.position.set(0, 0.25, 4.2);
    spoonGroup.add(spoonHandle, spoonBowl);
    group.add(spoonGroup);
    colliders.push({ minX: -6.4, maxX: 6.4, minZ: -15.1, maxZ: -12.5, bottomY: 1.35, topY: 1.75, mesh: spoonGroup });

    // Slippery water spills
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.06,
      metalness: 0.3,
      transparent: true,
      opacity: 0.62,
    });
    for (const [wx, wz] of [
      [-6, 0],
      [6, 0],
    ]) {
      const spill = new THREE.Mesh(new THREE.CircleGeometry(3.8, 24), waterMat);
      spill.rotation.x = -Math.PI / 2;
      spill.position.set(wx, 0.04, wz);
      group.add(spill);
      hazards.push({ x: wx, z: wz, radius: 3.8, kind: 'slippery' });
    }
  } else if (mapId === 'neon_city') {
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.28 });
    const ventMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.22 });
    const neonMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.7,
    });

    // Multi-part rooftop HVAC/heli-pad platforms
    for (const [rx, rz, h] of [
      [-13, -11, 2.2],
      [13, 11, 2.2],
      [-13, 11, 1.35],
      [13, -11, 1.35],
    ]) {
      const block = new THREE.Group();
      block.position.set(rx, 0, rz);
      const base = new THREE.Mesh(new THREE.BoxGeometry(5.8, h, 5.8), towerMat);
      base.position.y = h / 2;
      base.castShadow = true;
      base.receiveShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.16, 6.0), neonMat);
      trim.position.y = h - 0.15;
      const fanRing = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.14, 8, 24), ventMat);
      fanRing.rotation.x = Math.PI / 2;
      fanRing.position.y = h + 0.06;
      block.add(base, trim, fanRing);
      group.add(block);
      colliders.push({ minX: rx - 2.9, maxX: rx + 2.9, minZ: rz - 2.9, maxZ: rz + 2.9, topY: h, mesh: block });
    }

    // Skyline towers with rooftop antennas & glowing billboards
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const h = 14 + (i % 4) * 7;
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(7, h, 7), towerMat);
      bldg.position.set(Math.cos(a) * (R + 18), h / 2 - 5, Math.sin(a) * (R + 18));
      group.add(bldg);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.6, 7.2), neonMat);
      stripe.position.set(bldg.position.x, h - 7, bldg.position.z);
      group.add(stripe);
      if (i % 2 === 0) {
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, 6, 8), ventMat);
        spire.position.set(bldg.position.x, h - 2, bldg.position.z);
        group.add(spire);
      }
    }

    // Moving elevator platforms with glowing edge trim
    const elevMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.7 });
    for (const sx of [-8, 8]) {
      const elevGroup = new THREE.Group();
      elevGroup.position.set(sx, 1.5, 0);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.55, 4.2), towerMat);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.18, 4.35), elevMat);
      elevGroup.add(deck, rail);
      group.add(elevGroup);
      movingPlatforms.push({
        mesh: elevGroup,
        baseX: sx,
        baseY: 1.8,
        baseZ: 0,
        axis: 'y',
        amplitude: 1.5,
        speed: 1.3,
        halfW: 2.1,
        halfD: 2.1,
        topOffset: 0.28,
      });
    }
  } else if (mapId === 'toxic_jungle') {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.85, flatShading: true });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.45 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.7 });
    const acidMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 1.25,
      transparent: true,
      opacity: 0.8,
    });

    // Multi-layered rocky outcrops
    for (const [rx, rz] of [
      [-12, -9],
      [12, 9],
    ]) {
      const rockGroup = new THREE.Group();
      rockGroup.position.set(rx, 0, rz);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(5, 1.65, 5), rockMat);
      slab.position.y = 0.82;
      slab.castShadow = true;
      slab.receiveShadow = true;
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), acidMat);
      crystal.position.set(1.6, 1.9, -1.6);
      rockGroup.add(slab, crystal);
      group.add(rockGroup);
      colliders.push({ minX: rx - 2.5, maxX: rx + 2.5, minZ: rz - 2.5, maxZ: rz + 2.5, topY: 1.68, mesh: rockGroup });
    }

    // Multi-frond alien flora palms around rim
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const flora = new THREE.Group();
      flora.position.set(Math.cos(a) * (R + 4), 0, Math.sin(a) * (R + 4));
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 6.5, 8), stemMat);
      trunk.position.y = 3.25;
      flora.add(trunk);
      for (let f = 0; f < 4; f++) {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(1.1, 4.8, 5), leafMat);
        const fa = (f / 4) * Math.PI * 2;
        leaf.position.set(Math.cos(fa) * 1.6, 6.4, Math.sin(fa) * 1.6);
        leaf.rotation.z = -Math.cos(fa) * 1.05;
        leaf.rotation.x = Math.sin(fa) * 1.05;
        flora.add(leaf);
      }
      group.add(flora);
    }

    // Corrosive toxic puddles + glowing spore pods
    for (const [ax, az] of [
      [-10, 10],
      [10, -10],
    ]) {
      const pool = new THREE.Mesh(new THREE.CircleGeometry(3.6, 22), acidMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(ax, 0.04, az);
      group.add(pool);
      hazards.push({ x: ax, z: az, radius: 3.6, kind: 'damage' });
    }
  } else if (mapId === 'space_station') {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.82, roughness: 0.24 });
    const plasmaMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, emissive: 0x2563eb, emissiveIntensity: 1.5 });

    // Multi-part thrustered hexagonal orbital platforms
    for (const [fx, fz] of [
      [-11, -10],
      [11, 10],
      [-11, 10],
      [11, -10],
    ]) {
      const platGroup = new THREE.Group();
      platGroup.position.set(fx, 1.6, fz);
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 2.8, 0.65, 6), hullMat);
      const glowTrim = new THREE.Mesh(new THREE.CylinderGeometry(3.56, 3.56, 0.14, 6), plasmaMat);
      glowTrim.position.y = 0.22;
      const thrusterUnder = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.1, 6), plasmaMat);
      thrusterUnder.rotation.x = Math.PI;
      thrusterUnder.position.y = -0.7;
      platGroup.add(deck, glowTrim, thrusterUnder);
      group.add(platGroup);
      movingPlatforms.push({
        mesh: platGroup,
        baseX: fx,
        baseY: 1.7,
        baseZ: fz,
        axis: 'y',
        amplitude: 0.9,
        speed: 1.1,
        halfW: 3.2,
        halfD: 3.2,
        topOffset: 0.35,
      });
    }

    // Concentric rotating orbital rings overhead
    const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(R + 8, 1.1, 12, 48), plasmaMat);
    ringOuter.rotation.x = Math.PI / 2.4;
    ringOuter.position.y = 14;
    const ringInner = new THREE.Mesh(new THREE.TorusGeometry(R + 2, 0.55, 10, 48), hullMat);
    ringInner.rotation.x = -Math.PI / 2.6;
    ringInner.position.y = 16;
    group.add(ringOuter, ringInner);
    animatedProps.push((t) => {
      ringOuter.rotation.z = t * 0.2;
      ringInner.rotation.z = -t * 0.28;
    });
  } else if (mapId === 'toy_factory') {
    // Toy Factory: studded toy bricks + spinning toothed gears + conveyor belts
    const blockColors = [0xef4444, 0xf59e0b, 0x3b82f6, 0x10b981];
    const coords = [
      [-12, -9],
      [12, 9],
      [-12, 9],
      [12, -9],
    ];
    coords.forEach(([bx, bz], i) => {
      const brick = new THREE.Group();
      brick.position.set(bx, 0, bz);
      const mat = new THREE.MeshStandardMaterial({ color: blockColors[i], roughness: 0.28, metalness: 0.1 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.9, 4.4), mat);
      body.position.y = 0.95;
      body.castShadow = true;
      body.receiveShadow = true;
      brick.add(body);
      for (const sx of [-1.1, 1.1]) {
        for (const sz of [-1.1, 1.1]) {
          const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.28, 16), mat);
          stud.position.set(sx, 2.04, sz);
          stud.castShadow = true;
          brick.add(stud);
        }
      }
      group.add(brick);
      colliders.push({ minX: bx - 2.2, maxX: bx + 2.2, minZ: bz - 2.2, maxZ: bz + 2.2, topY: 2.1, mesh: brick });
    });

    // Giant spinning toothed factory gears
    const gearMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.72, roughness: 0.28 });
    for (const [gx, gz, dir] of [
      [-18, 0, 1],
      [18, 0, -1],
    ]) {
      const gear = createGearMesh(2.6, 12, 0.38, gearMat);
      gear.position.set(gx, 0.42, gz);
      group.add(gear);
      animatedProps.push((t) => {
        gear.rotation.y = t * 0.9 * dir;
      });
    }

    // Conveyor belt strips pushing bots
    const convMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.5 });
    const rollerMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.25 });
    for (const [cx, cz, dir] of [
      [0, -14.3, 1],
      [0, 14.3, -1],
    ]) {
      const convGroup = new THREE.Group();
      convGroup.position.set(cx, 0, cz);
      const belt = new THREE.Mesh(new THREE.BoxGeometry(14, 0.16, 3.5), convMat);
      belt.position.y = 0.08;
      convGroup.add(belt);
      for (const rx of [-7, 7]) {
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.7, 12), rollerMat);
        roller.rotation.x = Math.PI / 2;
        roller.position.set(rx, 0.14, 0);
        convGroup.add(roller);
      }
      group.add(convGroup);
      hazards.push({ x: cx, z: cz, radius: 4.5, kind: 'conveyor', dirX: dir * 10, dirZ: 0 });
    }
  } else if (mapId === 'taj_courtyard') {
    const marbleMat = new THREE.MeshPhysicalMaterial({
      color: 0xf5f2eb,
      roughness: 0.22,
      metalness: 0.08,
      clearcoat: 0.55,
    });
    const sandstoneMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.72 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.35,
      metalness: 0.88,
      roughness: 0.2,
    });

    // Four domed marble Chhatri pavilions as tactical platform cover
    for (const [cx, cz] of [
      [-12, -10],
      [12, 10],
      [-12, 10],
      [12, -10],
    ]) {
      const chhatri = new THREE.Group();
      chhatri.position.set(cx, 0, cz);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.45, 5.2), marbleMat);
      plinth.position.y = 0.72;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.2, 5.4), sandstoneMat);
      trim.position.y = 0.12;
      chhatri.add(plinth, trim);

      for (const px of [-2.0, 2.0]) {
        for (const pz of [-2.0, 2.0]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 2.6, 12), marbleMat);
          col.position.set(px, 2.7, pz);
          col.castShadow = true;
          chhatri.add(col);
        }
      }
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(2.1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.65),
        marbleMat
      );
      dome.position.y = 4.0;
      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.0, 10), goldMat);
      finial.position.y = 6.2;
      chhatri.add(dome, finial);
      group.add(chhatri);
      colliders.push({
        minX: cx - 2.6,
        maxX: cx + 2.6,
        minZ: cz - 2.6,
        maxZ: cz + 2.6,
        topY: 1.46,
        mesh: chhatri,
      });
    }

    // Reflecting Mughal garden water pools
    const poolMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.08,
      metalness: 0.4,
      transparent: true,
      opacity: 0.72,
    });
    for (const [wx, wz] of [
      [0, -11],
      [0, 11],
    ]) {
      const border = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.14, 4.2), marbleMat);
      border.position.set(wx, 0.07, wz);
      const water = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 3.4), poolMat);
      water.rotation.x = -Math.PI / 2;
      water.position.set(wx, 0.15, wz);
      group.add(border, water);
      hazards.push({ x: wx, z: wz, radius: 3.4, kind: 'slippery' });
    }

    // Grand Taj Mahal marble monument overlooking the north courtyard
    const tajGroup = new THREE.Group();
    tajGroup.position.set(0, 0, -R - 14);
    const tajBase = new THREE.Mesh(new THREE.BoxGeometry(28, 3.5, 16), marbleMat);
    tajBase.position.y = 1.75;
    const tajMain = new THREE.Mesh(new THREE.BoxGeometry(16, 10, 12), marbleMat);
    tajMain.position.y = 8.5;
    const mainArch = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 7.2, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x1e1b2e, roughness: 0.8 })
    );
    mainArch.position.set(0, 7.5, 5.6);
    const mainDome = new THREE.Mesh(new THREE.SphereGeometry(5.2, 24, 18), marbleMat);
    mainDome.scale.set(1, 1.22, 1);
    mainDome.position.y = 16.2;
    const tajSpire = new THREE.Mesh(new THREE.ConeGeometry(0.45, 3.2, 10), goldMat);
    tajSpire.position.y = 23.2;
    tajGroup.add(tajBase, tajMain, mainArch, mainDome, tajSpire);

    for (const mx of [-12, 12]) {
      for (const mz of [-6, 6]) {
        const minaret = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.15, 16, 14), marbleMat);
        minaret.position.set(mx, 10.5, mz);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), goldMat);
        cap.position.set(mx, 19.0, mz);
        tajGroup.add(minaret, cap);
      }
    }
    group.add(tajGroup);
  } else if (mapId === 'jaipur_fort') {
    const pinkStoneMat = new THREE.MeshStandardMaterial({ color: 0xd97757, roughness: 0.72 });
    const terracottaMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.65 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      metalness: 0.82,
      roughness: 0.25,
    });

    // Stepped Baori sandstone terraces inside arena
    for (const [bx, bz] of [
      [-12, -9],
      [12, 9],
      [-12, 9],
      [12, -9],
    ]) {
      const baori = new THREE.Group();
      baori.position.set(bx, 0, bz);
      const step1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.85, 6.2), terracottaMat);
      step1.position.y = 0.42;
      step1.receiveShadow = true;
      const step2 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.95, 4.4), pinkStoneMat);
      step2.position.y = 1.32;
      step2.castShadow = true;
      step2.receiveShadow = true;
      const urn = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 1.0, 12), brassMat);
      urn.position.set(1.5, 2.3, -1.5);
      baori.add(step1, step2, urn);
      group.add(baori);
      colliders.push({
        minX: bx - 2.3,
        maxX: bx + 2.3,
        minZ: bz - 2.3,
        maxZ: bz + 2.3,
        topY: 1.82,
        mesh: baori,
      });
    }

    // Iconic Hawa Mahal multi-tier pink Jharokha facade overlooking the north edge
    const palace = new THREE.Group();
    palace.position.set(0, 0, -R - 11);
    for (let tier = 0; tier < 4; tier++) {
      const w = 28 - tier * 5.2;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 4.4, 3.2), pinkStoneMat);
      wall.position.y = 2.2 + tier * 4.4;
      palace.add(wall);
      const cols = Math.max(3, 7 - tier);
      for (let c = 0; c < cols; c++) {
        const wx = ((c - (cols - 1) / 2) * w) / cols;
        const jharokha = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.5, 1.4), terracottaMat);
        jharokha.position.set(wx, 2.2 + tier * 4.4, 1.6);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.0, 6), brassMat);
        cap.position.set(wx, 3.8 + tier * 4.4, 1.6);
        palace.add(jharokha, cap);
      }
    }
    group.add(palace);

    // Desert thermal updraft jump zones
    const windMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xea580c,
      emissiveIntensity: 1.4,
      transparent: true,
      opacity: 0.72,
    });
    for (const [ux, uz] of [
      [-15, 0],
      [15, 0],
    ]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.22, 8, 24), windMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(ux, 0.16, uz);
      group.add(ring);
      hazards.push({ x: ux, z: uz, radius: 2.3, kind: 'jump' });
    }
  } else if (mapId === 'varanasi_ghats') {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.8 });
    const ghatWarmMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.65 });
    const diyaMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.0,
    });

    // Stepped riverside ghat terraces
    for (const [gx, gz] of [
      [-13, -8],
      [-13, 8],
      [13, -8],
      [13, 8],
    ]) {
      const ghat = new THREE.Group();
      ghat.position.set(gx, 0, gz);
      const t1 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.75, 5.2), stoneMat);
      t1.position.y = 0.37;
      t1.receiveShadow = true;
      const t2 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.85, 3.8), ghatWarmMat);
      t2.position.y = 1.18;
      t2.castShadow = true;
      const diyaBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.25, 0.35, 12), ghatWarmMat);
      diyaBowl.position.set(0, 1.78, 0);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 8), diyaMat);
      flame.position.set(0, 2.22, 0);
      ghat.add(t1, t2, diyaBowl, flame);
      group.add(ghat);
      colliders.push({
        minX: gx - 2.0,
        maxX: gx + 2.0,
        minZ: gz - 2.0,
        maxZ: gz + 2.0,
        topY: 1.62,
        mesh: ghat,
      });
    }

    // Shimmering Ganga river expanse flanking the north-east ghats with moored wooden boats
    const river = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 64),
      new THREE.MeshStandardMaterial({
        color: 0x0c4a6e,
        emissive: 0x0369a1,
        emissiveIntensity: 0.3,
        roughness: 0.12,
        metalness: 0.6,
      })
    );
    river.rotation.x = -Math.PI / 2;
    river.position.set(0, -1.6, -R - 24);
    group.add(river);

    const woodBoatMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 });
    for (const [bx, bz] of [
      [-10, -R - 8],
      [11, -R - 11],
    ]) {
      const boat = new THREE.Group();
      boat.position.set(bx, -1.2, bz);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.9, 2.1), woodBoatMat);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 10), diyaMat);
      lantern.position.set(2.6, 0.9, 0);
      boat.add(hull, lantern);
      group.add(boat);
      animatedProps.push((t) => {
        boat.position.y = -1.2 + Math.sin(t * 1.6 + bx) * 0.18;
        boat.rotation.z = Math.sin(t * 1.3 + bx) * 0.04;
      });
    }

    // Tall carved Temple Shikhara spires along the western skyline
    for (const [sx, sz] of [
      [-R - 9, -12],
      [-R - 9, 12],
    ]) {
      const temple = new THREE.Group();
      temple.position.set(sx, 0, sz);
      const sanctum = new THREE.Mesh(new THREE.BoxGeometry(6.5, 6.5, 6.5), stoneMat);
      sanctum.position.y = 3.25;
      const shikhara = new THREE.Mesh(new THREE.ConeGeometry(4.1, 11, 8), ghatWarmMat);
      shikhara.position.y = 11.8;
      const kalash = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 10), diyaMat);
      kalash.position.y = 17.6;
      temple.add(sanctum, shikhara, kalash);
      group.add(temple);
    }
  } else {
    // Mumbai Sea Link: iconic cable-stayed pylons, Gateway of India arch & yellow-black hover cabs
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 });
    const cableMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.3,
    });
    const cabYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.3 });
    const cabBlackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.4 });
    const stoneArchMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.65 });

    // Yellow-black Kaali-Peeli hover cabs as tactical cover blocks
    for (const [cx, cz] of [
      [-11, -9],
      [11, 9],
      [-11, 9],
      [11, -9],
    ]) {
      const cab = new THREE.Group();
      cab.position.set(cx, 0, cz);
      const lower = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.0, 2.8), cabBlackMat);
      lower.position.y = 0.5;
      lower.castShadow = true;
      lower.receiveShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.72, 2.4), cabYellowMat);
      roof.position.y = 1.36;
      roof.castShadow = true;
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, 0.45), cableMat);
      sign.position.y = 1.84;
      cab.add(lower, roof, sign);
      group.add(cab);
      colliders.push({
        minX: cx - 2.3,
        maxX: cx + 2.3,
        minZ: cz - 1.4,
        maxZ: cz + 1.4,
        topY: 1.72,
        mesh: cab,
      });
    }

    // Bandra-Worli Sea Link Cable-Stayed Pylons overlooking the harbor
    for (const px of [-18, 18]) {
      const pylon = new THREE.Group();
      pylon.position.set(px, 0, -R - 10);
      const legL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 24, 1.6), concreteMat);
      legL.position.set(-2.0, 12, 0);
      legL.rotation.z = -0.07;
      const legR = new THREE.Mesh(new THREE.BoxGeometry(1.4, 24, 1.6), concreteMat);
      legR.position.set(2.0, 12, 0);
      legR.rotation.z = 0.07;
      const cross = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.4, 1.5), concreteMat);
      cross.position.y = 15;
      pylon.add(legL, legR, cross);

      for (let c = 1; c <= 4; c++) {
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 16 + c * 2.5, 6), cableMat);
        cable.position.set(c * 2.4, 14, 0);
        cable.rotation.z = 0.45;
        const cableL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 16 + c * 2.5, 6), cableMat);
        cableL.position.set(-c * 2.4, 14, 0);
        cableL.rotation.z = -0.45;
        pylon.add(cable, cableL);
      }
      group.add(pylon);
    }

    // Gateway of India Monument Arch overlooking the south-west waterfront
    const gateway = new THREE.Group();
    gateway.position.set(0, 0, R + 12);
    const pierL = new THREE.Mesh(new THREE.BoxGeometry(4.2, 11, 4.2), stoneArchMat);
    pierL.position.set(-5.2, 5.5, 0);
    const pierR = new THREE.Mesh(new THREE.BoxGeometry(4.2, 11, 4.2), stoneArchMat);
    pierR.position.set(5.2, 5.5, 0);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(15.2, 3.6, 4.4), stoneArchMat);
    lintel.position.y = 12.2;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.8, 16, 12), stoneArchMat);
    dome.position.y = 14.5;
    gateway.add(pierL, pierR, lintel, dome);
    group.add(gateway);

    // Coastal monsoon wind conveyor strips
    for (const [cx, cz, dir] of [
      [0, -14.5, 1],
      [0, 14.5, -1],
    ]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(13, 0.14, 3.2), cableMat);
      strip.position.set(cx, 0.07, cz);
      group.add(strip);
      hazards.push({ x: cx, z: cz, radius: 4.2, kind: 'conveyor', dirX: dir * 9.5, dirZ: 0 });
    }
  }

  // FREE FIRE / PUBG TACTICAL COMPLEX LAYER FOR ALL STANDARD ARENAS:
  // Multi-story enterable compounds, overhead sniper bridges with stairs, sandbag bunkers, watchtowers & armored vehicles
  if (!isLargeRoyaleMap) {
    // 1. Two Elevated Mid-Lane Sniper Catwalk Bridges (walk/shoot underneath OR climb stairs for high ground!)
    buildOverheadCatwalkBridge(group, colliders, tacticalKit, {
      x: 0,
      z: -10.5,
      quarterTurns: 1,
      length: 9.8,
      width: 3.3,
      deckY: 3.05,
    });
    buildOverheadCatwalkBridge(group, colliders, tacticalKit, {
      x: 0,
      z: 10.5,
      quarterTurns: 1,
      length: 9.8,
      width: 3.3,
      deckY: 3.05,
    });

    // 2. North & South Enterable Two-Story Tactical Compounds (doorways, peek windows, exterior stairs & roof cover)
    buildTwoStoryHouse(group, colliders, tacticalKit, {
      x: 0,
      z: -22.5,
      quarterTurns: 0,
      width: 7.8,
      depth: 6.4,
    });
    buildTwoStoryHouse(group, colliders, tacticalKit, {
      x: 0,
      z: 22.5,
      quarterTurns: 2,
      width: 7.8,
      depth: 6.4,
    });

    // 3. Four Waist-High Sandbag & Jersey-Barrier L-Bunkers framing Mid & Flank peek angles
    buildSandbagBunker(group, colliders, tacticalKit, { x: -11.5, z: -5.2, quarterTurns: 0, length: 4.4, lShaped: true });
    buildSandbagBunker(group, colliders, tacticalKit, { x: 11.5, z: 5.2, quarterTurns: 2, length: 4.4, lShaped: true });
    buildSandbagBunker(group, colliders, tacticalKit, { x: -11.5, z: 5.2, quarterTurns: 1, length: 4.2 });
    buildSandbagBunker(group, colliders, tacticalKit, { x: 11.5, z: -5.2, quarterTurns: 3, length: 4.2 });

    // 4. Outer Flank Tactical Shipping Containers (walk-through tunnels) & Parked Armored Jeeps
    buildShippingContainer(group, colliders, tacticalKit, {
      x: -18.5,
      z: -16.5,
      quarterTurns: 1,
      colorIndex: 0,
      openTunnel: true,
    });
    buildShippingContainer(group, colliders, tacticalKit, {
      x: 18.5,
      z: 16.5,
      quarterTurns: 1,
      colorIndex: 1,
      openTunnel: true,
    });
    buildArmoredVehicle(group, colliders, tacticalKit, {
      x: -18.2,
      z: 16.2,
      quarterTurns: 0,
      variant: 'jeep',
    });
    buildArmoredVehicle(group, colliders, tacticalKit, {
      x: 18.2,
      z: -16.2,
      quarterTurns: 2,
      variant: 'jeep',
    });
  }

  // DESTRUCTIBLE PROPS (Crates, Explosive Barrels, Shield Barriers, Volatile Reactors, Breakable Pillars)
  for (const [cx, cz] of [
    [-5.5, -5.5],
    [5.5, 5.5],
    [-16, -5],
    [16, 5],
    [-14.5, 11],
    [14.5, -11],
    [-5.5, 15.5],
    [5.5, -15.5],
    [-9.5, -17.5],
    [9.5, 17.5],
  ]) {
    const cy = groundHeightAt(cx, cz);
    const crate = createEnergyCrate(cfg.accentColor);
    crate.position.set(cx, cy, cz);
    group.add(crate);
    colliders.push({
      minX: cx - 1.05,
      maxX: cx + 1.05,
      minZ: cz - 1.05,
      maxZ: cz + 1.05,
      bottomY: cy,
      topY: cy + 1.86,
      destructible: true,
      hp: 65,
      maxHp: 65,
      debrisColor: 0x38bdf8,
      mesh: crate,
    });
  }

  for (const [bx, bz] of [
    [-6, 6],
    [6, -6],
    [-4.2, -14.8],
    [4.2, 14.8],
    [-11.5, -1.5],
    [11.5, 1.5],
    [-17, -11],
    [17, 11],
    [-19.5, 6.5],
    [19.5, -6.5],
  ]) {
    const by = groundHeightAt(bx, bz);
    const barrel = createPlasmaBarrel();
    barrel.position.set(bx, by, bz);
    group.add(barrel);
    colliders.push({
      minX: bx - 0.78,
      maxX: bx + 0.78,
      minZ: bz - 0.78,
      maxZ: bz + 0.78,
      bottomY: by,
      topY: by + 2.15,
      destructible: true,
      explosive: true,
      hp: 36,
      maxHp: 36,
      debrisColor: 0xef4444,
      mesh: barrel,
    });
  }

  for (const [sx, sz, rotated] of [
    [-7.5, 0, true],
    [7.5, 0, true],
    [0, -6.4, false],
    [0, 6.4, false],
    [-15.5, 0, true],
    [15.5, 0, true],
  ] as [number, number, boolean][]) {
    const sy = groundHeightAt(sx, sz);
    const barrier = createShieldBarrier(cfg.accentColor);
    barrier.position.set(sx, sy, sz);
    if (rotated) barrier.rotation.y = Math.PI / 2;
    group.add(barrier);
    colliders.push({
      minX: sx - (rotated ? 0.48 : 1.95),
      maxX: sx + (rotated ? 0.48 : 1.95),
      minZ: sz - (rotated ? 1.95 : 0.48),
      maxZ: sz + (rotated ? 1.95 : 0.48),
      bottomY: sy,
      topY: sy + 2.05,
      destructible: true,
      isBarrier: true,
      hp: 105,
      maxHp: 105,
      debrisColor: 0x22d3ee,
      mesh: barrier,
    });
  }

  for (const [rx, rz] of [
    [-13.5, 13.5],
    [13.5, -13.5],
    [-13.5, -13.5],
    [13.5, 13.5],
    [-10.5, -21],
    [10.5, 21],
  ]) {
    const ry = groundHeightAt(rx, rz);
    const reactor = createReactorPillar(cfg.accentColor);
    reactor.position.set(rx, ry, rz);
    group.add(reactor);
    colliders.push({
      minX: rx - 0.95,
      maxX: rx + 0.95,
      minZ: rz - 0.95,
      maxZ: rz + 0.95,
      bottomY: ry,
      topY: ry + 3.15,
      destructible: true,
      explosive: true,
      isReactor: true,
      hp: 80,
      maxHp: 80,
      debrisColor: 0xa855f7,
      mesh: reactor,
    });
  }

  for (const [px, pz] of [
    [-9.5, 9.5],
    [9.5, -9.5],
    [-9.5, -9.5],
    [9.5, 9.5],
    [-22, -8],
    [22, 8],
  ]) {
    const py = groundHeightAt(px, pz);
    const pillar = createBreakablePillar(cfg.accentColor);
    pillar.position.set(px, py, pz);
    group.add(pillar);
    colliders.push({
      minX: px - 0.85,
      maxX: px + 0.85,
      minZ: pz - 0.85,
      maxZ: pz + 0.85,
      bottomY: py,
      topY: py + 3.1,
      destructible: true,
      isBarrier: true,
      hp: 95,
      maxHp: 95,
      debrisColor: 0xf59e0b,
      mesh: pillar,
    });
  }

  if (isLargeRoyaleMap) {
    for (const [cx, cz] of [
      [-10, -76],
      [10, -76],
      [0, -68],
      [76, -16],
      [88, -4],
      [-14, 78],
      [6, 92],
      [-80, -14],
      [-76, 4],
      [42, 42],
      [-42, -42],
      [42, -42],
      [-42, 42],
      [0, -40],
      [0, 40],
      [-42, 0],
      [42, 0],
      [-72, -26],
      [-92, 12],
    ]) {
      const cy = groundHeightAt(cx, cz);
      const crate = createEnergyCrate(cfg.accentColor);
      crate.position.set(cx, cy, cz);
      group.add(crate);
      colliders.push({
        minX: cx - 1.05,
        maxX: cx + 1.05,
        minZ: cz - 1.05,
        maxZ: cz + 1.05,
        bottomY: cy,
        topY: cy + 1.86,
        destructible: true,
        hp: 65,
        maxHp: 65,
        debrisColor: 0x38bdf8,
        mesh: crate,
      });
    }

    for (const [bx, bz] of [
      [-16, -72],
      [16, -78],
      [84, -18],
      [-8, 82],
      [-86, -4],
      [34, 0],
      [-34, 0],
      [0, 38],
      [0, -38],
      [-46, -42],
      [46, 42],
      [46, -42],
      [-46, 42],
    ]) {
      const by = groundHeightAt(bx, bz);
      const barrel = createPlasmaBarrel();
      barrel.position.set(bx, by, bz);
      group.add(barrel);
      colliders.push({
        minX: bx - 0.78,
        maxX: bx + 0.78,
        minZ: bz - 0.78,
        maxZ: bz + 0.78,
        bottomY: by,
        topY: by + 2.15,
        destructible: true,
        explosive: true,
        hp: 36,
        maxHp: 36,
        debrisColor: 0xef4444,
        mesh: barrel,
      });
    }
  }

  // Multi-part Interactive Jump Boost Pads
  const jumpMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xeab308,
    emissiveIntensity: 1.5,
  });
  const jumpRimMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 });
  for (const [jx, jz] of [
    [0, -16.8],
    [0, 16.8],
  ]) {
    const jy = groundHeightAt(jx, jz);
    const padGroup = new THREE.Group();
    padGroup.position.set(jx, jy, jz);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.22, 22), jumpRimMat);
    rim.position.y = 0.11;
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.26, 22), jumpMat);
    glow.position.y = 0.14;
    padGroup.add(rim, glow);
    group.add(padGroup);
    hazards.push({ x: jx, z: jz, radius: 2.2, kind: 'jump' });
  }

  // Multi-part Repair Stations (2 standard, or 8 across Skyfall Island)
  const repairStations = isLargeRoyaleMap
    ? [
        new THREE.Vector3(-21, 0, 0),
        new THREE.Vector3(21, 0, 0),
        new THREE.Vector3(0, 0, -64),
        new THREE.Vector3(70, 0, -10),
        new THREE.Vector3(-12, 0, 74),
        new THREE.Vector3(-70, 0, -8),
        new THREE.Vector3(52, 0, 52),
        new THREE.Vector3(-52, 0, -52),
      ]
    : [new THREE.Vector3(-21, 0, 0), new THREE.Vector3(21, 0, 0)];
  const repairMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x16a34a,
    emissiveIntensity: 1.5,
  });
  for (const rs of repairStations) {
    rs.y = groundHeightAt(rs.x, rs.z);
    const rsGroup = new THREE.Group();
    rsGroup.position.set(rs.x, rs.y, rs.z);
    const pad = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.18, 10, 26), repairMat);
    pad.rotation.x = Math.PI / 2;
    pad.position.y = 0.16;
    const crossA = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.42), repairMat);
    crossA.position.y = 0.06;
    const crossB = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 1.5), repairMat);
    crossB.position.y = 0.06;
    rsGroup.add(pad, crossA, crossB);
    group.add(rsGroup);
  }

  // Interactive Energy Overcharge Switch Pedestal
  const switchPos = new THREE.Vector3(0, 0, -29.2);
  const switchGroup = new THREE.Group();
  switchGroup.position.set(switchPos.x, 0, switchPos.z);
  const switchBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.6, 0.35, 16),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 })
  );
  switchBase.position.y = 0.18;
  const switchCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.62, 0),
    new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 1.7 })
  );
  switchCrystal.position.y = 1.15;
  switchGroup.add(switchBase, switchCrystal);
  group.add(switchGroup);
  animatedProps.push((t) => {
    switchCrystal.rotation.y = t * 1.8;
    switchCrystal.position.y = 1.15 + Math.sin(t * 3) * 0.12;
  });

  // Energy Capture Ring (center of arena)
  const capturePoint = new THREE.Vector3(0, 0, 0);
  const captureRingMesh = new THREE.Mesh(
    new THREE.RingGeometry(4.4, 5.2, 40),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.7,
    })
  );
  captureRingMesh.rotation.x = -Math.PI / 2;
  captureRingMesh.position.y = 0.05;
  group.add(captureRingMesh);

  // Shrinking safe zone ring + storm energy curtain
  const safeZoneRingMesh = new THREE.Mesh(
    new THREE.TorusGeometry(R - 1, isLargeRoyaleMap ? 0.65 : 0.25, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  safeZoneRingMesh.rotation.x = Math.PI / 2;
  safeZoneRingMesh.position.y = 0.4;
  if (isLargeRoyaleMap) {
    const stormWall = new THREE.Mesh(
      new THREE.CylinderGeometry(R - 1, R - 1, 80, 64, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    stormWall.rotation.x = -Math.PI / 2;
    stormWall.position.z = -38;
    safeZoneRingMesh.add(stormWall);
  }
  safeZoneRingMesh.visible = false;
  group.add(safeZoneRingMesh);

  // Power-Up Nodes (6 standard, or 26 scattered across POIs & ridges on Skyfall Island)
  const puCoords = isLargeRoyaleMap
    ? [
        [-16, 0],
        [16, 0],
        [0, -14],
        [0, 14],
        [-17, -17],
        [17, 17],
        [-18, -75],
        [18, -75],
        [0, -82],
        [82, -10],
        [92, -14],
        [68, -22],
        [-22, 82],
        [-6, 86],
        [8, 82],
        [-82, -8],
        [-88, -18],
        [-74, 6],
        [45, 50],
        [-45, 50],
        [45, -50],
        [-45, -50],
        [0, -112],
        [108, 12],
        [-108, -12],
        [12, 110],
      ]
    : [
        [-16, 0],
        [16, 0],
        [0, -10],
        [0, 10],
        [-17, -17],
        [17, 17],
      ];
  puCoords.forEach(([px, pz], idx) => {
    const type = POWERUP_POOL[idx % POWERUP_POOL.length];
    const info = POWERUP_INFO[type];
    const py = groundHeightAt(px, pz) + 1.25;
    const puGroup = new THREE.Group();
    puGroup.position.set(px, py, pz);

    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(info.color),
        emissive: new THREE.Color(info.color),
        emissiveIntensity: 1.8,
        metalness: 0.3,
        roughness: 0.2,
      })
    );
    puGroup.add(orb);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.05, 8, 20),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(info.color) })
    );
    ring.rotation.x = Math.PI / 2;
    puGroup.add(ring);

    group.add(puGroup);
    powerUps.push({
      id: `pu_${idx}`,
      x: px,
      y: py,
      z: pz,
      type,
      mesh: puGroup,
      cooldown: 0,
    });
  });

  // Robot Rush Checkpoints
  const rushCheckpoints: THREE.Vector3[] = [];
  const checkpointMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rad = i % 2 === 0 ? 22 : 16;
    const pos = new THREE.Vector3(Math.cos(a) * rad, 1.8, Math.sin(a) * rad);
    rushCheckpoints.push(pos);
    const gate = new THREE.Mesh(
      new THREE.TorusGeometry(2.4, 0.22, 10, 28),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 1.4 })
    );
    gate.position.copy(pos);
    gate.lookAt(0, 1.8, 0);
    gate.visible = false;
    group.add(gate);
    checkpointMeshes.push(gate);
  }

  const blueSpawns = [
    new THREE.Vector3(-24, 0, -5),
    new THREE.Vector3(-24, 0, 5),
    new THREE.Vector3(-24, 0, -11),
    new THREE.Vector3(-24, 0, 11),
  ];
  const redSpawns = [
    new THREE.Vector3(24, 0, 5),
    new THREE.Vector3(24, 0, -5),
    new THREE.Vector3(24, 0, 11),
    new THREE.Vector3(24, 0, -11),
  ];

  const interactiveSwitch = { pos: switchPos, mesh: switchGroup, activeTimer: 0 };

  return {
    group,
    colliders,
    movingPlatforms,
    hazards,
    powerUps,
    repairStations,
    capturePoint,
    captureRingMesh,
    safeZoneRingMesh,
    blueSpawns,
    redSpawns,
    rushCheckpoints,
    checkpointMeshes,
    interactiveSwitch,
    groundHeightAt,
    update(time: number, dt: number, focusPos?: THREE.Vector3) {
      for (const fn of animatedProps) fn(time);

      // Drift sky clouds & gently animate ocean surface
      if (cloudGroup.children.length > 0) {
        cloudGroup.rotation.y += dt * 0.008;
      }
      if (isLargeRoyaleMap) {
        outerBackdrop.position.y = -2.2 + Math.sin(time * 1.1) * 0.14;
      }

      // Advance weather particles & wrap around focusPos (player) so atmosphere surrounds them everywhere
      const cx = focusPos ? focusPos.x : 0;
      const cy = focusPos ? focusPos.y : 0;
      const cz = focusPos ? focusPos.z : 0;
      const gust = Math.sin(time * 0.65) * 1.6;
      for (let i = 0; i < weatherCount; i++) {
        const s = weatherSeeds[i];
        const idx = i * 3;
        let px = weatherPositions[idx] + (weatherProfile.vx + gust) * s * dt;
        let py = weatherPositions[idx + 1] + weatherProfile.vy * s * dt;
        let pz = weatherPositions[idx + 2] + (weatherProfile.vz + gust * 0.4) * s * dt;

        if (px < cx - weatherBoxHalf) px += weatherBoxHalf * 2;
        else if (px > cx + weatherBoxHalf) px -= weatherBoxHalf * 2;
        if (pz < cz - weatherBoxHalf) pz += weatherBoxHalf * 2;
        else if (pz > cz + weatherBoxHalf) pz -= weatherBoxHalf * 2;
        if (py < cy - 3) py += weatherHeight;
        else if (py > cy + weatherHeight - 3) py -= weatherHeight;

        weatherPositions[idx] = px;
        weatherPositions[idx + 1] = py;
        weatherPositions[idx + 2] = pz;
      }
      weatherPosAttr.needsUpdate = true;

      for (const mp of movingPlatforms) {
        const offset = Math.sin(time * mp.speed) * mp.amplitude;
        if (mp.axis === 'y') mp.mesh.position.y = mp.baseY + offset;
        if (mp.axis === 'x') mp.mesh.position.x = mp.baseX + offset;
        if (mp.axis === 'z') mp.mesh.position.z = mp.baseZ + offset;
      }
      for (const pu of powerUps) {
        if (pu.cooldown > 0) {
          pu.cooldown = Math.max(0, pu.cooldown - dt);
          pu.mesh.visible = false;
        } else {
          pu.mesh.visible = true;
          pu.mesh.rotation.y += dt * 2.2;
          pu.mesh.position.y = pu.y + Math.sin(time * 3 + pu.x) * 0.2;
        }
      }
      if (interactiveSwitch.activeTimer > 0) {
        interactiveSwitch.activeTimer = Math.max(0, interactiveSwitch.activeTimer - dt);
      }
    },
  };
}
