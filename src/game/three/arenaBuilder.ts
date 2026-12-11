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
  buildCornerCommandBuilding,
  buildOverheadCatwalkBridge,
  buildSandbagBunker,
  buildShippingContainer,
  buildTwoStoryHouse,
  buildWarehouseHall,
  buildWatchtower,
  createTacticalMaterialKit,
} from './tacticalStructures';
import { buildDedicatedTdmMap, isDedicatedTdmMap } from './tdmMaps';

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
  blueZoneCenter: THREE.Vector3;
  redZoneCenter: THREE.Vector3;
  rushCheckpoints: THREE.Vector3[];
  checkpointMeshes: THREE.Mesh[];
  interactiveSwitch: { pos: THREE.Vector3; mesh: THREE.Object3D; activeTimer: number };
  groundHeightAt: (x: number, z: number) => number;
  update: (time: number, dt: number, focusPos?: THREE.Vector3) => void;
}

export function skyIslandHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r > 202) {
    return Math.max(-1.8, -((r - 202) / 16) * 1.6);
  }
  const dCenter = Math.hypot(x, z);
  const dNorth = Math.hypot(x, z + 116);
  const dEast = Math.hypot(x - 118, z + 12);
  const dSouth = Math.hypot(x + 12, z - 122);
  const dWest = Math.hypot(x + 118, z + 10);
  const dNW = Math.hypot(x + 86, z + 86);
  const dNE = Math.hypot(x - 86, z + 86);
  const dSW = Math.hypot(x + 86, z - 86);
  const dSE = Math.hypot(x - 86, z - 86);

  const poiMin = Math.min(
    dCenter - 32,
    dNorth - 34,
    dEast - 32,
    dSouth - 34,
    dWest - 36,
    dNW - 26,
    dNE - 26,
    dSW - 26,
    dSE - 26
  );
  const poiMask = THREE.MathUtils.clamp(poiMin / 16, 0, 1);
  const coastMask = THREE.MathUtils.clamp((196 - r) / 18, 0, 1);
  const roadDist = Math.min(Math.abs(x), Math.abs(z));
  const roadMask = THREE.MathUtils.clamp((roadDist - 6.0) / 9, 0, 1);
  const mask = poiMask * coastMask * roadMask;
  if (mask <= 0.001) return 0;

  const wave =
    Math.sin(x * 0.036) * Math.cos(z * 0.036) * 2.4 +
    Math.sin((x + z) * 0.058) * 1.25 +
    1.75;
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
  const isTdmMap = isDedicatedTdmMap(mapId);
  let tdmLayout: { blueSpawns: THREE.Vector3[]; redSpawns: THREE.Vector3[]; spawnX: number } | null = null;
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
    floorTex.repeat.set(52, 52);
    const terrainSize = R * 2 + 16;
    const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, 112, 112);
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

      if (dist > R - 14) {
        cTmp.copy(sandCol);
      } else if (vy > 1.35) {
        cTmp.copy(grassCol).lerp(ridgeCol, Math.min(1, (vy - 1.35) / 2.2));
      } else if (Math.min(Math.abs(vx), Math.abs(vz)) < 7.5 && dist < 165) {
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
    floorTex.repeat.set(16, 16);
    const floorMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R + 1.8, 1.2, 64),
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
  const skyRadius = isLargeRoyaleMap ? 580 : Math.max(210, R * 3.4);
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
    new THREE.CircleGeometry(isLargeRoyaleMap ? 22 : 9.5, 24),
    sunDiscMat
  );
  sunDisc.position.set(skyRadius * 0.56, skyRadius * 0.48, skyRadius * 0.42);
  sunDisc.lookAt(0, 0, 0);
  const sunHalo = new THREE.Mesh(
    new THREE.RingGeometry(
      isLargeRoyaleMap ? 22 : 9.5,
      isLargeRoyaleMap ? 48 : 20,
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
    const cloudCount = isLargeRoyaleMap ? 22 : 12;
    const cloudSpread = isLargeRoyaleMap ? 380 : Math.max(130, R * 2.1);
    const cloudAlt = isLargeRoyaleMap ? 135 : 58;
    for (let i = 0; i < cloudCount; i++) {
      const w = (isLargeRoyaleMap ? 44 : 22) + (i % 4) * (isLargeRoyaleMap ? 16 : 6);
      const h = w * 0.48;
      const cloud = new THREE.Mesh(new THREE.PlaneGeometry(w, h), cloudMat);
      const ang = (i / cloudCount) * Math.PI * 2 + (i % 3) * 0.35;
      const rad = cloudSpread * (0.35 + ((i * 37) % 100) / 150);
      cloud.position.set(
        Math.cos(ang) * rad,
        cloudAlt + (i % 3) * (isLargeRoyaleMap ? 14 : 5.5),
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
      isLargeRoyaleMap ? R + 340 : R + 160,
      isLargeRoyaleMap ? 72 : 56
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
  const railCount = isLargeRoyaleMap ? 0 : 32;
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

  // Map-specific composite 3D landmarks & expanded building districts
  if (mapId === 'sky_island') {
    const steelMat = tacticalKit.darkSteel;
    const concreteMat = tacticalKit.concreteWall;
    const fortStoneMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.84, metalness: 0.06 });
    const beaconCyanMat = tacticalKit.accentGlow;

    // Paved Asphalt Cross-Island Road Network (N-S, E-W, and Citadel Ring)
    const roadTexNS = createAsphaltTexture(maxAnisotropy);
    roadTexNS.repeat.set(1, 36);
    const roadMatNS = new THREE.MeshStandardMaterial({
      map: roadTexNS,
      roughness: 0.88,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 320), roadMatNS);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.set(0, 0.04, 2);
    roadNS.receiveShadow = true;
    group.add(roadNS);

    const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 320), roadMatNS);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.rotation.z = Math.PI / 2;
    roadEW.position.set(0, 0.045, 0);
    roadEW.receiveShadow = true;
    group.add(roadEW);

    const ringRoad = new THREE.Mesh(
      new THREE.RingGeometry(28, 35, 56),
      new THREE.MeshStandardMaterial({ color: 0x2b313c, roughness: 0.9, metalness: 0.05 })
    );
    ringRoad.rotation.x = -Math.PI / 2;
    ringRoad.position.y = 0.05;
    ringRoad.receiveShadow = true;
    group.add(ringRoad);

    // 1. CENTRAL REACTOR CITADEL (0, 0) + Flanking Courtyard Buildings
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
    const citadelCore = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 12, 12), beaconCyanMat);
    citadelCore.position.set(0, 10.5, 0);
    group.add(citadelCore);
    const citadelHalo = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.38, 10, 28), beaconCyanMat);
    citadelHalo.rotation.x = Math.PI / 2;
    citadelHalo.position.set(0, 6.4, 0);
    group.add(citadelHalo);

    buildTwoStoryHouse(group, colliders, tacticalKit, { x: -24, z: -24, quarterTurns: 0, width: 9.4, depth: 8.2 });
    buildTwoStoryHouse(group, colliders, tacticalKit, { x: 24, z: 24, quarterTurns: 2, width: 9.4, depth: 8.2 });

    // 2. NORTH MILITARY AIRFIELD & HANGARS (0, -116)
    for (const hx of [-21, 21]) {
      addBlock(hx, 0, -124, 14, 5.4, 2.2, steelMat);
      addBlock(hx, 0, -106, 14, 5.4, 2.2, steelMat);
      addBlock(hx - 7.2, 0, -121, 1.8, 5.4, 5.8, concreteMat);
      addBlock(hx - 7.2, 0, -109, 1.8, 5.4, 5.8, concreteMat);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.75, 20.6), tacticalKit.roofMetal);
      roof.position.set(hx, 5.75, -115);
      roof.castShadow = true;
      group.add(roof);
      buildSandbagBunker(group, colliders, tacticalKit, { x: hx, z: -115, quarterTurns: 0, length: 4.8 });
    }
    buildWarehouseHall(group, colliders, tacticalKit, { x: 0, z: -136, quarterTurns: 0, width: 12.6, depth: 9.2 });
    buildWatchtower(group, colliders, tacticalKit, { x: 0, z: -96, quarterTurns: 2, deckY: 3.8 });
    buildArmoredVehicle(group, colliders, tacticalKit, { x: -8.5, z: -126, quarterTurns: 1, variant: 'truck', bodyColor: 0x3f4e3a });
    buildArmoredVehicle(group, colliders, tacticalKit, { x: 8.5, z: -108, quarterTurns: 0, variant: 'jeep', bodyColor: 0x4b5563 });
    buildSandbagBunker(group, colliders, tacticalKit, { x: 0, z: -88, quarterTurns: 0, length: 6.4, lShaped: true });

    const hangarRadar = new THREE.Group();
    hangarRadar.position.set(0, 0, -152);
    const towerShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.3, 12, 10), steelMat);
    towerShaft.position.y = 6;
    const dish = new THREE.Mesh(new THREE.ConeGeometry(3.6, 2.4, 14, 1, true), beaconCyanMat);
    dish.position.y = 12.6;
    dish.rotation.x = Math.PI / 3;
    hangarRadar.add(towerShaft, dish);
    group.add(hangarRadar);
    animatedProps.push((t) => {
      hangarRadar.rotation.y = t * 0.7;
    });

    // 3. EAST RADAR & POWER SUBSTATION (118, -12)
    addBlock(118, 0, -12, 12, 2.6, 12, concreteMat);
    addWalkableStairs(group, colliders, {
      x: 109.2,
      baseY: 0,
      z: -12,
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
    buildWarehouseHall(group, colliders, tacticalKit, { x: 124, z: 12, quarterTurns: 1, width: 11.4, depth: 8.8 });
    buildCornerCommandBuilding(group, colliders, tacticalKit, { x: 114, z: -32, quarterTurns: 2, size: 8.8 });
    buildWatchtower(group, colliders, tacticalKit, { x: 134, z: -26, quarterTurns: 0, deckY: 3.7 });
    buildWatchtower(group, colliders, tacticalKit, { x: 134, z: 6, quarterTurns: 2, deckY: 3.7 });
    buildSandbagBunker(group, colliders, tacticalKit, { x: 96, z: -12, quarterTurns: 1, length: 5.2, lShaped: true });
    buildArmoredVehicle(group, colliders, tacticalKit, { x: 106, z: 10, quarterTurns: 1, variant: 'jeep', bodyColor: 0x334155 });

    // 4. SOUTH HARBOR SHIPPING YARD (-12, 122)
    buildWarehouseHall(group, colliders, tacticalKit, { x: -34, z: 122, quarterTurns: 1, width: 11.4, depth: 8.8 });
    buildTwoStoryHouse(group, colliders, tacticalKit, { x: 24, z: 118, quarterTurns: 2, width: 9.6, depth: 8.4 });
    buildShippingContainer(group, colliders, tacticalKit, { x: -18, z: 110, quarterTurns: 1, colorIndex: 0, openTunnel: true });
    buildShippingContainer(group, colliders, tacticalKit, { x: -6, z: 122, quarterTurns: 1, colorIndex: 1, withRamp: true });
    buildShippingContainer(group, colliders, tacticalKit, { x: 8, z: 112, quarterTurns: 0, colorIndex: 2, openTunnel: true });
    buildShippingContainer(group, colliders, tacticalKit, { x: 16, z: 132, quarterTurns: 1, colorIndex: 3, withRamp: true });
    buildShippingContainer(group, colliders, tacticalKit, { x: -16, z: 136, quarterTurns: 1, colorIndex: 4, openTunnel: true });
    buildShippingContainer(group, colliders, tacticalKit, { x: -2, z: 138, quarterTurns: 0, colorIndex: 0 });
    buildShippingContainer(group, colliders, tacticalKit, { x: -6, baseY: 2.75, z: 122, quarterTurns: 1, colorIndex: 3 });
    buildArmoredVehicle(group, colliders, tacticalKit, { x: -24, z: 138, quarterTurns: 0, variant: 'truck', bodyColor: 0x475569 });
    buildSandbagBunker(group, colliders, tacticalKit, { x: 0, z: 98, quarterTurns: 0, length: 5.8 });

    const pier = new THREE.Mesh(new THREE.BoxGeometry(11, 0.8, 42), tacticalKit.woodDeck);
    pier.position.set(-12, -0.35, R + 10);
    group.add(pier);

    // 5. WEST POCHINKI COMPOUND TOWN (-118, -10) — 4 Two-Story Houses + Command Building + Warehouse
    buildTwoStoryHouse(group, colliders, tacticalKit, {
      x: -130,
      z: -24,
      quarterTurns: 0,
      width: 9.8,
      depth: 8.6,
      wallMat: fortStoneMat,
    });
    buildTwoStoryHouse(group, colliders, tacticalKit, {
      x: -106,
      z: -24,
      quarterTurns: 3,
      width: 9.4,
      depth: 8.2,
      wallMat: fortStoneMat,
    });
    buildTwoStoryHouse(group, colliders, tacticalKit, {
      x: -124,
      z: 14,
      quarterTurns: 2,
      width: 9.8,
      depth: 8.6,
      wallMat: fortStoneMat,
    });
    buildTwoStoryHouse(group, colliders, tacticalKit, {
      x: -100,
      z: 14,
      quarterTurns: 1,
      width: 9.2,
      depth: 8.0,
      wallMat: fortStoneMat,
    });
    buildCornerCommandBuilding(group, colliders, tacticalKit, {
      x: -138,
      z: -4,
      quarterTurns: 1,
      size: 8.8,
      wallMat: fortStoneMat,
    });
    buildSandbagBunker(group, colliders, tacticalKit, { x: -88, z: -6, quarterTurns: 1, length: 5.4, lShaped: true });
    buildArmoredVehicle(group, colliders, tacticalKit, { x: -112, z: -4, quarterTurns: 1, variant: 'jeep', bodyColor: 0x57534e });

    // 6. FOUR DIAGONAL OUTER TOWN DISTRICTS ((±86, ±86))
    // NW Observatory Town
    buildTwoStoryHouse(group, colliders, tacticalKit, { x: -96, z: -92, quarterTurns: 0, width: 9.4, depth: 8.2 });
    buildCornerCommandBuilding(group, colliders, tacticalKit, { x: -74, z: -80, quarterTurns: 1, size: 8.6 });
    buildSandbagBunker(group, colliders, tacticalKit, { x: -84, z: -96, quarterTurns: 0, length: 5.0 });

    // NE Industrial Depot
    buildWarehouseHall(group, colliders, tacticalKit, { x: 88, z: -92, quarterTurns: 0, width: 11.4, depth: 8.8 });
    buildTwoStoryHouse(group, colliders, tacticalKit, { x: 74, z: -76, quarterTurns: 3, width: 9.2, depth: 8.0 });
    buildShippingContainer(group, colliders, tacticalKit, { x: 96, z: -74, quarterTurns: 1, colorIndex: 2, openTunnel: true });

    // SE Coastal Barracks
    buildTwoStoryHouse(group, colliders, tacticalKit, { x: 92, z: 92, quarterTurns: 2, width: 9.4, depth: 8.2 });
    buildTwoStoryHouse(group, colliders, tacticalKit, { x: 74, z: 78, quarterTurns: 1, width: 9.2, depth: 8.0 });
    buildWatchtower(group, colliders, tacticalKit, { x: 98, z: 74, quarterTurns: 3, deckY: 3.7 });
    buildArmoredVehicle(group, colliders, tacticalKit, { x: 78, z: 96, quarterTurns: 0, variant: 'jeep' });

    // SW Supply Outpost
    buildWarehouseHall(group, colliders, tacticalKit, { x: -90, z: 92, quarterTurns: 2, width: 11.4, depth: 8.8 });
    buildTwoStoryHouse(group, colliders, tacticalKit, { x: -74, z: 76, quarterTurns: 0, width: 9.2, depth: 8.0 });
    buildSandbagBunker(group, colliders, tacticalKit, { x: -96, z: 74, quarterTurns: 1, length: 5.2, lShaped: true });

    // 7. ROADSIDE MILITARY CHECKPOINTS & HIGHWAY COVER
    for (const [cx, cz, qt] of [
      [54, 54, 0],
      [-54, 54, 1],
      [54, -54, 2],
      [-54, -54, 3],
      [0, -56, 0],
      [0, 56, 2],
      [-56, 0, 1],
      [56, 0, 3],
    ] as [number, number, 0 | 1 | 2 | 3][]) {
      buildSandbagBunker(group, colliders, tacticalKit, { x: cx - 3.2, z: cz, quarterTurns: qt, length: 4.8, lShaped: true });
      buildArmoredVehicle(group, colliders, tacticalKit, {
        x: cx + 3.4,
        z: cz + 1.5,
        quarterTurns: ((qt + 1) % 4) as 0 | 1 | 2 | 3,
        variant: qt % 2 === 0 ? 'jeep' : 'truck',
      });
    }

    // 8. INSTANCED MULTI-TIER PINE FOREST & ROCK RIDGES (grounded cleanly on terrain height!)
    const treeCount = 190;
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
    for (let i = 0; i < 450 && placedTrees < treeCount; i++) {
      const ang = i * 2.399963;
      const rad = 38 + ((i * 23.7) % (R - 50));
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      if (
        Math.hypot(tx, tz) < 36 ||
        Math.hypot(tx, tz + 116) < 36 ||
        Math.hypot(tx - 118, tz + 12) < 34 ||
        Math.hypot(tx + 12, tz - 122) < 36 ||
        Math.hypot(tx + 118, tz + 10) < 38 ||
        Math.hypot(tx + 86, tz + 86) < 28 ||
        Math.hypot(tx - 86, tz + 86) < 28 ||
        Math.hypot(tx + 86, tz - 86) < 28 ||
        Math.hypot(tx - 86, tz - 86) < 28 ||
        Math.min(Math.abs(tx), Math.abs(tz)) < 8.5 ||
        Math.hypot(Math.abs(tx) - 54, Math.abs(tz) - 54) < 12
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

    const rockCount = 110;
    const rockGeo = new THREE.DodecahedronGeometry(2.1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.08 });
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rockInst.receiveShadow = true;
    const rockPalette = [0x475569, 0x64748b, 0x57534e, 0x52525b];
    let placedRocks = 0;
    for (let i = 0; i < 320 && placedRocks < rockCount; i++) {
      const ang = i * 1.91 + 0.7;
      const rad = 38 + ((i * 31.3) % (R - 48));
      const rx = Math.cos(ang) * rad;
      const rz = Math.sin(ang) * rad;
      if (
        Math.hypot(rx, rz) < 36 ||
        Math.hypot(rx, rz + 116) < 35 ||
        Math.hypot(rx - 118, rz + 12) < 32 ||
        Math.hypot(rx + 12, rz - 122) < 35 ||
        Math.hypot(rx + 118, rz + 10) < 36 ||
        Math.hypot(rx + 86, rz + 86) < 26 ||
        Math.hypot(rx - 86, rz + 86) < 26 ||
        Math.hypot(rx + 86, rz - 86) < 26 ||
        Math.hypot(rx - 86, rz - 86) < 26 ||
        Math.min(Math.abs(rx), Math.abs(rz)) < 8.5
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

    const islandJumpMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.4,
    });
    for (const [jx, jz] of [
      [-60, -60],
      [60, -60],
      [-60, 60],
      [60, 60],
      [0, -76],
      [76, -6],
      [-6, 76],
      [-76, -6],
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
      [-8, -22],
      [-14, 0],
      [-8, 22],
      [8, 22],
      [14, 0],
      [8, -22],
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

    const bezelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 });
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      roughness: 0.15,
    });
    for (const sx of [-28, 0, 28]) {
      const monGroup = new THREE.Group();
      monGroup.position.set(sx, 0, -R - 5.5);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 7.5, 14), bezelMat);
      stand.position.y = 3.75;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(19.6, 11.4, 1.1), bezelMat);
      frame.position.y = 10.6;
      const screen = new THREE.Mesh(new THREE.BoxGeometry(18.0, 9.8, 0.25), screenMat);
      screen.position.set(0, 10.6, 0.55);
      monGroup.add(stand, frame, screen);
      monGroup.lookAt(0, 0, 0);
      group.add(monGroup);
    }

    const armMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.65, roughness: 0.3 });
    const jointMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 });
    for (const side of [-1, 1]) {
      const labArm = new THREE.Group();
      labArm.position.set(side * (R - 2.5), 0, -24);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 3.2, 16), jointMat);
      base.position.y = 1.6;
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(1.3, 16, 12), armMat);
      shoulder.position.y = 3.4;
      const boom = new THREE.Mesh(new THREE.BoxGeometry(1.15, 8.6, 1.15), armMat);
      boom.position.set(-side * 2.2, 6.8, 2.1);
      boom.rotation.z = side * 0.45;
      const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.3, 12), jointMat);
      wrist.position.set(-side * 4.0, 10.2, 3.7);
      labArm.add(base, shoulder, boom, wrist);
      group.add(labArm);
      animatedProps.push((t) => {
        labArm.rotation.y = Math.sin(t * 0.9 + side) * 0.45;
      });
    }

    hazards.push({ x: -7, z: -20, radius: 2.6, kind: 'damage' });
    hazards.push({ x: 7, z: 20, radius: 2.6, kind: 'damage' });
  } else if (mapId === 'kitchen_chaos') {
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.92,
      roughness: 0.14,
    });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.72 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.75, roughness: 0.25 });

    for (const [px, pz] of [
      [-32, 0],
      [32, 0],
    ]) {
      const plate = createCeramicPlate();
      plate.scale.setScalar(0.95);
      plate.position.set(px, 0, pz);
      group.add(plate);
      colliders.push({ minX: px - 4.4, maxX: px + 4.4, minZ: pz - 4.4, maxZ: pz + 4.4, topY: 0.88, mesh: plate });
    }

    for (const [wx, wz] of [
      [-10.0, -24.0],
      [10.0, 24.0],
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

    const spoonGroup = new THREE.Group();
    spoonGroup.position.set(0, 1.55, -24.5);
    spoonGroup.rotation.y = Math.PI / 2;
    const spoonHandle = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.26, 9.5), steelMat);
    spoonHandle.position.z = -1.6;
    spoonHandle.castShadow = true;
    const spoonBowl = new THREE.Mesh(new THREE.SphereGeometry(2.0, 20, 14, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), steelMat);
    spoonBowl.scale.set(0.95, 0.45, 1.35);
    spoonBowl.position.set(0, 0.25, 4.2);
    spoonGroup.add(spoonHandle, spoonBowl);
    group.add(spoonGroup);
    colliders.push({ minX: -6.4, maxX: 6.4, minZ: -25.8, maxZ: -23.2, bottomY: 1.35, topY: 1.75, mesh: spoonGroup });

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.06,
      metalness: 0.3,
      transparent: true,
      opacity: 0.62,
    });
    for (const [wx, wz] of [
      [-7, 0],
      [7, 0],
    ]) {
      const spill = new THREE.Mesh(new THREE.CircleGeometry(3.8, 24), waterMat);
      spill.rotation.x = -Math.PI / 2;
      spill.position.set(wx, 0.04, wz);
      group.add(spill);
      hazards.push({ x: wx, z: wz, radius: 3.8, kind: 'slippery' });
    }
  } else if (isDedicatedTdmMap(mapId)) {
    tdmLayout = buildDedicatedTdmMap(mapId, group, colliders, tacticalKit, R, animatedProps);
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

    for (const [rx, rz] of [
      [-13, -21],
      [13, 21],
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

    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const flora = new THREE.Group();
      flora.position.set(Math.cos(a) * (R + 5), 0, Math.sin(a) * (R + 5));
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 7.5, 8), stemMat);
      trunk.position.y = 3.75;
      flora.add(trunk);
      for (let f = 0; f < 4; f++) {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(1.2, 5.2, 5), leafMat);
        const fa = (f / 4) * Math.PI * 2;
        leaf.position.set(Math.cos(fa) * 1.7, 7.4, Math.sin(fa) * 1.7);
        leaf.rotation.z = -Math.cos(fa) * 1.05;
        leaf.rotation.x = Math.sin(fa) * 1.05;
        flora.add(leaf);
      }
      group.add(flora);
    }

    for (const [ax, az] of [
      [-11, 21],
      [11, -21],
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

    for (const [fx, fz] of [
      [-13, -21],
      [13, 21],
      [-13, 21],
      [13, -21],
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

    const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(R + 10, 1.3, 12, 56), plasmaMat);
    ringOuter.rotation.x = Math.PI / 2.4;
    ringOuter.position.y = 20;
    const ringInner = new THREE.Mesh(new THREE.TorusGeometry(R + 3, 0.65, 10, 56), hullMat);
    ringInner.rotation.x = -Math.PI / 2.6;
    ringInner.position.y = 23;
    group.add(ringOuter, ringInner);
    animatedProps.push((t) => {
      ringOuter.rotation.z = t * 0.2;
      ringInner.rotation.z = -t * 0.28;
    });
  } else if (mapId === 'toy_factory') {
    const blockColors = [0xef4444, 0xf59e0b, 0x3b82f6, 0x10b981];
    const coords = [
      [-13, -21],
      [13, 21],
      [-13, 21],
      [13, -21],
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

    const gearMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.72, roughness: 0.28 });
    for (const [gx, gz, dir] of [
      [-28, 0, 1],
      [28, 0, -1],
    ]) {
      const gear = createGearMesh(2.8, 12, 0.38, gearMat);
      gear.position.set(gx, 0.42, gz);
      group.add(gear);
      animatedProps.push((t) => {
        gear.rotation.y = t * 0.9 * dir;
      });
    }

    const convMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.5 });
    const rollerMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.25 });
    for (const [cx, cz, dir] of [
      [0, -23.5, 1],
      [0, 23.5, -1],
    ]) {
      const convGroup = new THREE.Group();
      convGroup.position.set(cx, 0, cz);
      const belt = new THREE.Mesh(new THREE.BoxGeometry(16, 0.16, 3.6), convMat);
      belt.position.y = 0.08;
      convGroup.add(belt);
      for (const rx of [-8, 8]) {
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.8, 12), rollerMat);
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

    for (const [cx, cz] of [
      [-13, -21],
      [13, 21],
      [-13, 21],
      [13, -21],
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

    const poolMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.08,
      metalness: 0.4,
      transparent: true,
      opacity: 0.72,
    });
    for (const [wx, wz] of [
      [-11, 0],
      [11, 0],
    ]) {
      const border = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 7.6), marbleMat);
      border.position.set(wx, 0.07, wz);
      const water = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 6.8), poolMat);
      water.rotation.x = -Math.PI / 2;
      water.position.set(wx, 0.15, wz);
      group.add(border, water);
      hazards.push({ x: wx, z: wz, radius: 3.4, kind: 'slippery' });
    }

    const tajGroup = new THREE.Group();
    tajGroup.position.set(0, 0, -R - 18);
    const tajBase = new THREE.Mesh(new THREE.BoxGeometry(36, 4.2, 20), marbleMat);
    tajBase.position.y = 2.1;
    const tajMain = new THREE.Mesh(new THREE.BoxGeometry(20, 12.5, 15), marbleMat);
    tajMain.position.y = 10.4;
    const mainArch = new THREE.Mesh(
      new THREE.BoxGeometry(7, 9, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x1e1b2e, roughness: 0.8 })
    );
    mainArch.position.set(0, 9.2, 7.1);
    const mainDome = new THREE.Mesh(new THREE.SphereGeometry(6.4, 24, 18), marbleMat);
    mainDome.scale.set(1, 1.22, 1);
    mainDome.position.y = 19.6;
    const tajSpire = new THREE.Mesh(new THREE.ConeGeometry(0.55, 3.8, 10), goldMat);
    tajSpire.position.y = 28.0;
    tajGroup.add(tajBase, tajMain, mainArch, mainDome, tajSpire);

    for (const mx of [-15, 15]) {
      for (const mz of [-7.5, 7.5]) {
        const minaret = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 20, 14), marbleMat);
        minaret.position.set(mx, 13, mz);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 10), goldMat);
        cap.position.set(mx, 23.5, mz);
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

    for (const [bx, bz] of [
      [-13, -21],
      [13, 21],
      [-13, 21],
      [13, -21],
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

    const palace = new THREE.Group();
    palace.position.set(0, 0, -R - 14);
    for (let tier = 0; tier < 4; tier++) {
      const w = 34 - tier * 6.0;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 5.0, 3.6), pinkStoneMat);
      wall.position.y = 2.5 + tier * 5.0;
      palace.add(wall);
      const cols = Math.max(3, 7 - tier);
      for (let c = 0; c < cols; c++) {
        const wx = ((c - (cols - 1) / 2) * w) / cols;
        const jharokha = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.8, 1.6), terracottaMat);
        jharokha.position.set(wx, 2.5 + tier * 5.0, 1.8);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.25, 1.1, 6), brassMat);
        cap.position.set(wx, 4.3 + tier * 5.0, 1.8);
        palace.add(jharokha, cap);
      }
    }
    group.add(palace);

    const windMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xea580c,
      emissiveIntensity: 1.4,
      transparent: true,
      opacity: 0.72,
    });
    for (const [ux, uz] of [
      [-28, 0],
      [28, 0],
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

    for (const [gx, gz] of [
      [-13, -21],
      [-13, 21],
      [13, -21],
      [13, 21],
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

    const river = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 74),
      new THREE.MeshStandardMaterial({
        color: 0x0c4a6e,
        emissive: 0x0369a1,
        emissiveIntensity: 0.3,
        roughness: 0.12,
        metalness: 0.6,
      })
    );
    river.rotation.x = -Math.PI / 2;
    river.position.set(0, -1.6, -R - 28);
    group.add(river);

    const woodBoatMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 });
    for (const [bx, bz] of [
      [-14, -R - 10],
      [14, -R - 14],
    ]) {
      const boat = new THREE.Group();
      boat.position.set(bx, -1.2, bz);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.9, 2.2), woodBoatMat);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 10), diyaMat);
      lantern.position.set(2.8, 0.9, 0);
      boat.add(hull, lantern);
      group.add(boat);
      animatedProps.push((t) => {
        boat.position.y = -1.2 + Math.sin(t * 1.6 + bx) * 0.18;
        boat.rotation.z = Math.sin(t * 1.3 + bx) * 0.04;
      });
    }

    for (const [sx, sz] of [
      [-R - 11, -16],
      [-R - 11, 16],
    ]) {
      const temple = new THREE.Group();
      temple.position.set(sx, 0, sz);
      const sanctum = new THREE.Mesh(new THREE.BoxGeometry(7.2, 7.2, 7.2), stoneMat);
      sanctum.position.y = 3.6;
      const shikhara = new THREE.Mesh(new THREE.ConeGeometry(4.5, 12.5, 8), ghatWarmMat);
      shikhara.position.y = 13.0;
      const kalash = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 10), diyaMat);
      kalash.position.y = 19.6;
      temple.add(sanctum, shikhara, kalash);
      group.add(temple);
    }
  } else {
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 });
    const cableMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.3,
    });
    const cabYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.3 });
    const cabBlackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.4 });
    const stoneArchMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.65 });

    for (const [cx, cz] of [
      [-13, -21],
      [13, 21],
      [-13, 21],
      [13, -21],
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

    for (const px of [-24, 24]) {
      const pylon = new THREE.Group();
      pylon.position.set(px, 0, -R - 12);
      const legL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 28, 1.8), concreteMat);
      legL.position.set(-2.2, 14, 0);
      legL.rotation.z = -0.07;
      const legR = new THREE.Mesh(new THREE.BoxGeometry(1.6, 28, 1.8), concreteMat);
      legR.position.set(2.2, 14, 0);
      legR.rotation.z = 0.07;
      const cross = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.6, 1.7), concreteMat);
      cross.position.y = 17;
      pylon.add(legL, legR, cross);

      for (let c = 1; c <= 4; c++) {
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 18 + c * 2.8, 6), cableMat);
        cable.position.set(c * 2.7, 16, 0);
        cable.rotation.z = 0.45;
        const cableL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 18 + c * 2.8, 6), cableMat);
        cableL.position.set(-c * 2.7, 16, 0);
        cableL.rotation.z = -0.45;
        pylon.add(cable, cableL);
      }
      group.add(pylon);
    }

    const gateway = new THREE.Group();
    gateway.position.set(0, 0, R + 14);
    const pierL = new THREE.Mesh(new THREE.BoxGeometry(4.8, 13, 4.8), stoneArchMat);
    pierL.position.set(-6.0, 6.5, 0);
    const pierR = new THREE.Mesh(new THREE.BoxGeometry(4.8, 13, 4.8), stoneArchMat);
    pierR.position.set(6.0, 6.5, 0);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(17.5, 4.2, 5.0), stoneArchMat);
    lintel.position.y = 14.5;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), stoneArchMat);
    dome.position.y = 17.2;
    gateway.add(pierL, pierR, lintel, dome);
    group.add(gateway);

    for (const [cx, cz, dir] of [
      [0, -23.5, 1],
      [0, 23.5, -1],
    ]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(15, 0.14, 3.4), cableMat);
      strip.position.set(cx, 0.07, cz);
      group.add(strip);
      hazards.push({ x: cx, z: cz, radius: 4.2, kind: 'conveyor', dirX: dir * 9.5, dirZ: 0 });
    }
  }

  // TACTICAL URBAN BUILDING COMPLEX FOR LEGACY NON-TDM STANDARD ARENAS:
  if (!isLargeRoyaleMap && !isTdmMap) {
    // 1. Two Elevated Mid-Lane Sniper Catwalk Bridges framing center courtyard
    buildOverheadCatwalkBridge(group, colliders, tacticalKit, {
      x: 0,
      z: -14.5,
      quarterTurns: 1,
      length: 10.4,
      width: 3.4,
      deckY: 3.1,
    });
    buildOverheadCatwalkBridge(group, colliders, tacticalKit, {
      x: 0,
      z: 14.5,
      quarterTurns: 1,
      length: 10.4,
      width: 3.4,
      deckY: 3.1,
    });

    // 2. North & South Enterable Industrial Warehouse Halls (wide gates + walkable sniper roofs)
    buildWarehouseHall(group, colliders, tacticalKit, {
      x: 0,
      z: -37,
      quarterTurns: 0,
      width: 11.4,
      depth: 8.8,
    });
    buildWarehouseHall(group, colliders, tacticalKit, {
      x: 0,
      z: 37,
      quarterTurns: 2,
      width: 11.4,
      depth: 8.8,
    });

    // 3. Four Quadrant Multi-Story Buildings (Two-Story Tactical Houses + 2-Tier Command Outposts)
    buildTwoStoryHouse(group, colliders, tacticalKit, {
      x: -25,
      z: -25,
      quarterTurns: 0,
      width: 9.2,
      depth: 8.0,
    });
    buildTwoStoryHouse(group, colliders, tacticalKit, {
      x: 25,
      z: 25,
      quarterTurns: 2,
      width: 9.2,
      depth: 8.0,
    });
    buildCornerCommandBuilding(group, colliders, tacticalKit, {
      x: -25,
      z: 25,
      quarterTurns: 1,
      size: 8.6,
    });
    buildCornerCommandBuilding(group, colliders, tacticalKit, {
      x: 25,
      z: -25,
      quarterTurns: 3,
      size: 8.6,
    });

    // 4. Outer Flank Sniper Watchtowers overlooking side avenues
    buildWatchtower(group, colliders, tacticalKit, {
      x: -36,
      z: 18,
      quarterTurns: 1,
      deckY: 3.7,
    });
    buildWatchtower(group, colliders, tacticalKit, {
      x: 36,
      z: -18,
      quarterTurns: 3,
      deckY: 3.7,
    });

    // 5. Four Waist-High Sandbag & Jersey-Barrier L-Bunkers framing Mid & Flank angles
    buildSandbagBunker(group, colliders, tacticalKit, { x: -12, z: -6.5, quarterTurns: 0, length: 4.8, lShaped: true });
    buildSandbagBunker(group, colliders, tacticalKit, { x: 12, z: 6.5, quarterTurns: 2, length: 4.8, lShaped: true });
    buildSandbagBunker(group, colliders, tacticalKit, { x: -12, z: 6.5, quarterTurns: 1, length: 4.4 });
    buildSandbagBunker(group, colliders, tacticalKit, { x: 12, z: -6.5, quarterTurns: 3, length: 4.4 });

    // 6. Walk-Through Shipping Containers & Parked Armored Jeeps along street lanes
    buildShippingContainer(group, colliders, tacticalKit, {
      x: -21,
      z: 10,
      quarterTurns: 1,
      colorIndex: 0,
      openTunnel: true,
    });
    buildShippingContainer(group, colliders, tacticalKit, {
      x: 21,
      z: -10,
      quarterTurns: 1,
      colorIndex: 1,
      openTunnel: true,
    });
    buildShippingContainer(group, colliders, tacticalKit, {
      x: -36,
      z: -16,
      quarterTurns: 0,
      colorIndex: 2,
      openTunnel: true,
    });
    buildShippingContainer(group, colliders, tacticalKit, {
      x: 36,
      z: 16,
      quarterTurns: 0,
      colorIndex: 3,
      openTunnel: true,
    });
    buildArmoredVehicle(group, colliders, tacticalKit, {
      x: -14,
      z: 30,
      quarterTurns: 0,
      variant: 'jeep',
    });
    buildArmoredVehicle(group, colliders, tacticalKit, {
      x: 14,
      z: -30,
      quarterTurns: 2,
      variant: 'jeep',
    });
    buildArmoredVehicle(group, colliders, tacticalKit, {
      x: -34,
      z: -30,
      quarterTurns: 1,
      variant: 'truck',
    });
    buildArmoredVehicle(group, colliders, tacticalKit, {
      x: 34,
      z: 30,
      quarterTurns: 3,
      variant: 'truck',
    });
  }

  // Multi-part Interactive Jump Boost Pads
  const jumpMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xeab308,
    emissiveIntensity: 1.5,
  });
  const jumpRimMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 });
  for (const [jx, jz] of isLargeRoyaleMap
    ? [
        [0, -24],
        [0, 24],
      ]
    : [
        [0, -28],
        [0, 28],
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

  // Multi-part Repair Stations (2 standard, or 10 across Skyfall Island)
  const repairStations = isLargeRoyaleMap
    ? [
        new THREE.Vector3(-24, 0, 0),
        new THREE.Vector3(24, 0, 0),
        new THREE.Vector3(0, 0, -94),
        new THREE.Vector3(102, 0, -12),
        new THREE.Vector3(-12, 0, 102),
        new THREE.Vector3(-102, 0, -10),
        new THREE.Vector3(78, 0, 78),
        new THREE.Vector3(-78, 0, -78),
        new THREE.Vector3(-78, 0, 78),
        new THREE.Vector3(78, 0, -78),
      ]
    : [new THREE.Vector3(-31, 0, 0), new THREE.Vector3(31, 0, 0)];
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
  const switchPos = new THREE.Vector3(0, 0, isLargeRoyaleMap ? -34 : -Math.round(R * 0.82));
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
    new THREE.TorusGeometry(R - 1, isLargeRoyaleMap ? 0.75 : 0.28, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  safeZoneRingMesh.rotation.x = Math.PI / 2;
  safeZoneRingMesh.position.y = 0.4;
  if (isLargeRoyaleMap) {
    const stormWall = new THREE.Mesh(
      new THREE.CylinderGeometry(R - 1, R - 1, 90, 64, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    stormWall.rotation.x = -Math.PI / 2;
    stormWall.position.z = -42;
    safeZoneRingMesh.add(stormWall);
  }
  safeZoneRingMesh.visible = false;
  group.add(safeZoneRingMesh);

  // Power-Up Nodes (8 standard, or 30 scattered across POIs & towns on Skyfall Island)
  const puCoords = isLargeRoyaleMap
    ? [
        [-18, 0],
        [18, 0],
        [0, -18],
        [0, 18],
        [-24, -14],
        [24, 14],
        [-21, -115],
        [21, -115],
        [0, -124],
        [118, -12],
        [124, 2],
        [106, -24],
        [-18, 118],
        [-6, 126],
        [12, 120],
        [-118, -10],
        [-128, -18],
        [-106, 8],
        [-86, -86],
        [86, -86],
        [-86, 86],
        [86, 86],
        [54, 54],
        [-54, 54],
        [54, -54],
        [-54, -54],
        [0, -165],
        [165, 16],
        [-165, -16],
        [16, 165],
      ]
    : [
        [-20, 0],
        [20, 0],
        [0, -21],
        [0, 21],
        [-34, 0],
        [34, 0],
        [0, -30],
        [0, 30],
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
    const rad = isLargeRoyaleMap ? (i % 2 === 0 ? 52 : 36) : R * (i % 2 === 0 ? 0.68 : 0.48);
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

  const spawnX = tdmLayout ? tdmLayout.spawnX : isLargeRoyaleMap ? 24 : Math.max(24, R - 13);
  const blueSpawns = tdmLayout
    ? tdmLayout.blueSpawns
    : [
        new THREE.Vector3(-spawnX, 0, -5),
        new THREE.Vector3(-spawnX, 0, 5),
        new THREE.Vector3(-spawnX, 0, -11),
        new THREE.Vector3(-spawnX, 0, 11),
      ];
  const redSpawns = tdmLayout
    ? tdmLayout.redSpawns
    : [
        new THREE.Vector3(spawnX, 0, 5),
        new THREE.Vector3(spawnX, 0, -5),
        new THREE.Vector3(spawnX, 0, 11),
        new THREE.Vector3(spawnX, 0, -11),
      ];
  const blueZoneCenter = new THREE.Vector3(-spawnX, 0, 0);
  const redZoneCenter = new THREE.Vector3(spawnX, 0, 0);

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
    blueZoneCenter,
    redZoneCenter,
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
