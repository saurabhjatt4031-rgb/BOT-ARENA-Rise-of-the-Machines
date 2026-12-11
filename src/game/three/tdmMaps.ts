import * as THREE from 'three';
import {
  ArenaBoxCollider,
  TacticalMaterialKit,
  addWalkableStairs,
  buildArmoredVehicle,
  buildCornerCommandBuilding,
  buildOverheadCatwalkBridge,
  buildSandbagBunker,
  buildShippingContainer,
  buildTwoStoryHouse,
  buildWarehouseHall,
  buildWatchtower,
} from './tacticalStructures';

export type DedicatedTdmMapId =
  | 'iron_dome'
  | 'bermuda_factory'
  | 'desert_ruins'
  | 'hangar_07'
  | 'neon_city'
  | 'shipyard';

export function isDedicatedTdmMap(id: string): id is DedicatedTdmMapId {
  return (
    id === 'iron_dome' ||
    id === 'bermuda_factory' ||
    id === 'desert_ruins' ||
    id === 'hangar_07' ||
    id === 'neon_city' ||
    id === 'shipyard'
  );
}

function addSolidBox(
  parent: THREE.Group,
  colliders: ArenaBoxCollider[],
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  registerCollider = true,
  castShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (registerCollider) {
    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      bottomY: y,
      topY: y + h,
      mesh,
    });
  }
  return mesh;
}

function createHoloSignTexture(title: string, subtitle: string, primaryHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#070c18';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = primaryHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 176);

  ctx.fillStyle = primaryHex;
  ctx.font = 'bold 62px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 82);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 26px monospace';
  ctx.fillText(subtitle, 256, 142);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Shared symmetric Blue (-X) and Red (+X) Spawn Base fortification walls
 * so both teams spawn safely behind tactical hard cover facing mid.
 */
function buildTeamSpawnBays(
  group: THREE.Group,
  colliders: ArenaBoxCollider[],
  kit: TacticalMaterialKit,
  spawnX: number,
  wallMat: THREE.Material,
  blueAccentHex = 0x22d3ee,
  redAccentHex = 0xef4444
) {
  const blueGlowMat = new THREE.MeshStandardMaterial({
    color: blueAccentHex,
    emissive: blueAccentHex,
    emissiveIntensity: 1.35,
  });
  const redGlowMat = new THREE.MeshStandardMaterial({
    color: redAccentHex,
    emissive: redAccentHex,
    emissiveIntensity: 1.35,
  });

  for (const side of [-1, 1] as const) {
    const bx = side * spawnX;
    const accent = side === -1 ? blueGlowMat : redGlowMat;
    const frontX = bx - side * 6.8;

    // Front bunker wall segments leaving center + side doorways
    addSolidBox(group, colliders, frontX, 0, -5.8, 1.0, 2.3, 4.6, wallMat);
    addSolidBox(group, colliders, frontX, 0, 5.8, 1.0, 2.3, 4.6, wallMat);
    addSolidBox(group, colliders, frontX, 0, 0, 0.9, 1.35, 3.6, kit.jerseyConcrete);

    // Side wing shields blocking spawn crossfire
    addSolidBox(group, colliders, bx, 0, -13.5, 9.5, 2.6, 0.9, wallMat);
    addSolidBox(group, colliders, bx, 0, 13.5, 9.5, 2.6, 0.9, wallMat);

    // Team beacon pillars framing spawn bay
    for (const pz of [-9.5, 9.5]) {
      addSolidBox(group, colliders, bx - side * 4.2, 0, pz, 0.9, 3.6, 0.9, kit.darkSteel);
      addSolidBox(group, colliders, bx - side * 4.2, 3.6, pz, 0.7, 0.35, 0.7, accent, false, false);
    }

    // Backstop base wall behind spawn
    addSolidBox(group, colliders, bx + side * 6.2, 0, 0, 1.1, 3.4, 22, wallMat);
    addSolidBox(group, colliders, bx + side * 5.6, 2.8, 0, 0.25, 0.28, 18, accent, false, false);
  }
}

function buildFighterJet(
  group: THREE.Group,
  colliders: ArenaBoxCollider[],
  kit: TacticalMaterialKit,
  x: number,
  z: number,
  facingAngle: number
) {
  const jet = new THREE.Group();
  jet.position.set(x, 0, z);
  jet.rotation.y = facingAngle;

  const hullMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.3 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.9 });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0369a1,
    emissiveIntensity: 0.45,
    roughness: 0.1,
    metalness: 0.3,
    clearcoat: 1,
  });

  // Main fuselage
  const fuse = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.85, 12.2), hullMat);
  fuse.position.set(0, 1.35, 0);
  fuse.castShadow = true;
  fuse.receiveShadow = true;
  jet.add(fuse);

  // Nose cone
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.4, 8), hullMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.28, 7.6);
  nose.castShadow = true;
  jet.add(nose);

  // Cockpit canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.75, 3.4), canopyMat);
  canopy.position.set(0, 2.45, 2.4);
  jet.add(canopy);

  // Swept Delta Wings (raised 1.35m so shots/movement read clearly)
  const wingGeo = new THREE.BoxGeometry(10.6, 0.28, 4.4);
  const wings = new THREE.Mesh(wingGeo, hullMat);
  wings.position.set(0, 1.38, -0.8);
  wings.castShadow = true;
  wings.receiveShadow = true;
  jet.add(wings);

  // Wingtip thruster pods
  for (const wx of [-5.1, 5.1]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 3.6, 10), kit.darkSteel);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(wx, 1.38, -0.8);
    jet.add(pod);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 3.2), trimMat);
    tip.position.set(wx, 1.56, -0.8);
    jet.add(tip);
  }

  // Twin canted tail fins
  for (const tx of [-1.15, 1.15]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.2, 2.4), hullMat);
    fin.position.set(tx, 2.95, -4.8);
    fin.rotation.z = tx < 0 ? 0.25 : -0.25;
    fin.castShadow = true;
    jet.add(fin);
  }

  // Twin afterburner nozzles
  for (const ax of [-0.65, 0.65]) {
    const burn = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.9, 12), trimMat);
    burn.rotation.x = Math.PI / 2;
    burn.position.set(ax, 1.32, -6.3);
    jet.add(burn);
  }

  // Landing gear struts
  for (const [gx, gz] of [
    [0, 4.5],
    [-2.0, -1.8],
    [2.0, -1.8],
  ]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.9, 8), kit.darkSteel);
    strut.position.set(gx, 0.45, gz);
    jet.add(strut);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 12), kit.tireRubber);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(gx, 0.42, gz);
    jet.add(wheel);
  }

  group.add(jet);

  // Collider bounding box matching fuselage orientation
  const rotated = Math.abs(Math.sin(facingAngle)) > 0.7;
  const colW = rotated ? 13.6 : 4.2;
  const colD = rotated ? 4.2 : 13.6;
  colliders.push({
    minX: x - colW / 2,
    maxX: x + colW / 2,
    minZ: z - colD / 2,
    maxZ: z + colD / 2,
    bottomY: 0,
    topY: 2.6,
    mesh: jet,
  });
  const wingW = rotated ? 4.4 : 10.6;
  const wingD = rotated ? 10.6 : 4.4;
  colliders.push({
    minX: x - wingW / 2,
    maxX: x + wingW / 2,
    minZ: z - wingD / 2,
    maxZ: z + wingD / 2,
    bottomY: 0.9,
    topY: 1.7,
    mesh: wings,
  });
}

export function buildDedicatedTdmMap(
  mapId: DedicatedTdmMapId,
  group: THREE.Group,
  colliders: ArenaBoxCollider[],
  kit: TacticalMaterialKit,
  R: number,
  animatedProps: ((t: number) => void)[]
): { blueSpawns: THREE.Vector3[]; redSpawns: THREE.Vector3[]; spawnX: number } {
  const spawnX = Math.max(26, R - 13);

  if (mapId === 'iron_dome') {
    // MAP 1: IRON DOME — Futuristic military arena, blast walls, shipping containers, central dome ring
    const blastWallMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.28 });

    // Overhead Iron Dome steel structural rib arches
    for (const az of [-26, 0, 26]) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(R - 4, 0.65, 8, 36, Math.PI),
        armorMat
      );
      arch.position.set(0, 0, az);
      group.add(arch);
    }

    buildTeamSpawnBays(group, colliders, kit, spawnX, blastWallMat, 0x38bdf8, 0xef4444);

    // Central raised armored dome platform & reactor core cover
    addSolidBox(group, colliders, 0, 0, 0, 8.6, 0.4, 8.6, armorMat);
    addSolidBox(group, colliders, 0, 0.4, 0, 2.8, 2.5, 2.8, blastWallMat);
    addSolidBox(group, colliders, 0, 2.9, 0, 2.0, 0.35, 2.0, kit.accentGlow, false, false);

    // 4 Symmetric mid-lane blast walls & sandbag bunkers
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addSolidBox(group, colliders, sx * 10.5, 0, sz * 8.5, 4.4, 2.3, 1.0, blastWallMat);
        buildSandbagBunker(group, colliders, kit, {
          x: sx * 17,
          z: sz * 4.5,
          quarterTurns: sx === -1 ? 1 : 3,
          length: 4.2,
          lShaped: true,
        });
      }
    }

    // Two mid sniper overhead catwalk bridges
    buildOverheadCatwalkBridge(group, colliders, kit, { x: 0, z: -18, quarterTurns: 1, length: 11, width: 3.4, deckY: 3.1 });
    buildOverheadCatwalkBridge(group, colliders, kit, { x: 0, z: 18, quarterTurns: 1, length: 11, width: 3.4, deckY: 3.1 });

    // Symmetric flank shipping containers (open tunnels + solid cover)
    buildShippingContainer(group, colliders, kit, { x: -21, z: -16, quarterTurns: 1, colorIndex: 1, openTunnel: true });
    buildShippingContainer(group, colliders, kit, { x: 21, z: 16, quarterTurns: 1, colorIndex: 0, openTunnel: true });
    buildShippingContainer(group, colliders, kit, { x: -21, z: 16, quarterTurns: 0, colorIndex: 4 });
    buildShippingContainer(group, colliders, kit, { x: 21, z: -16, quarterTurns: 0, colorIndex: 4 });

    // Outer flank command bunkers
    buildCornerCommandBuilding(group, colliders, kit, { x: 0, z: -34, quarterTurns: 0, size: 8.6 });
    buildCornerCommandBuilding(group, colliders, kit, { x: 0, z: 34, quarterTurns: 2, size: 8.6 });
  } else if (mapId === 'bermuda_factory') {
    // MAP 2: BERMUDA FACTORY — Industrial warehouse, factory machines, narrow corridors, elevated platforms
    const machineMat = new THREE.MeshStandardMaterial({ color: 0x57534e, metalness: 0.72, roughness: 0.34 });
    const hazardMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0x92400e, emissiveIntensity: 0.45 });
    const factoryWallMat = new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.68, metalness: 0.32 });

    // Overhead industrial roof trusses framing warehouse feel
    for (const lx of [-28, -10, 10, 28]) {
      addSolidBox(group, colliders, lx, 12.2, 0, 1.1, 0.9, R * 1.45, kit.darkSteel, false, false);
    }

    buildTeamSpawnBays(group, colliders, kit, spawnX, factoryWallMat, 0x38bdf8, 0xef4444);

    // North & South Enterable Industrial Warehouses (multiple entrances + walkable sniper roofs)
    buildWarehouseHall(group, colliders, kit, { x: 0, z: -31, quarterTurns: 0, width: 12.0, depth: 8.8 });
    buildWarehouseHall(group, colliders, kit, { x: 0, z: 31, quarterTurns: 2, width: 12.0, depth: 8.8 });

    // 4 Heavy Factory Machines framing close-quarters corridors
    for (const [mx, mz] of [
      [-13, -12],
      [13, 12],
      [-13, 12],
      [13, -12],
    ]) {
      addSolidBox(group, colliders, mx, 0, mz, 5.2, 3.2, 3.8, machineMat);
      addSolidBox(group, colliders, mx, 3.2, mz, 4.4, 0.45, 3.0, hazardMat);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 2.8, 12), kit.darkSteel);
      stack.position.set(mx, 4.8, mz);
      group.add(stack);
    }

    // Central close-range container corridor & shotgun cover crates
    buildShippingContainer(group, colliders, kit, { x: 0, z: -6, quarterTurns: 1, colorIndex: 2, openTunnel: true });
    buildShippingContainer(group, colliders, kit, { x: 0, z: 6, quarterTurns: 1, colorIndex: 4, openTunnel: true });
    addSolidBox(group, colliders, -6.5, 0, 0, 2.2, 1.55, 2.8, kit.woodDeck);
    addSolidBox(group, colliders, 6.5, 0, 0, 2.2, 1.55, 2.8, kit.woodDeck);

    // Flank elevated steel platforms with walkable stairs
    buildOverheadCatwalkBridge(group, colliders, kit, { x: -24, z: 0, quarterTurns: 0, length: 12.5, width: 3.6, deckY: 3.0 });
    buildOverheadCatwalkBridge(group, colliders, kit, { x: 24, z: 0, quarterTurns: 0, length: 12.5, width: 3.6, deckY: 3.0 });

    // Narrow corridor cargo containers on flanks
    buildShippingContainer(group, colliders, kit, { x: -22, z: -22, quarterTurns: 0, colorIndex: 0 });
    buildShippingContainer(group, colliders, kit, { x: 22, z: 22, quarterTurns: 0, colorIndex: 1 });
  } else if (mapId === 'desert_ruins') {
    // MAP 3: DESERT RUINS — Sandstone buildings, broken walls, abandoned military vehicles, open central battlefield
    const sandStoneWall = new THREE.MeshStandardMaterial({ color: 0xb48a5a, roughness: 0.88, metalness: 0.04 });
    const ruinTrim = new THREE.MeshStandardMaterial({ color: 0x85623b, roughness: 0.9, metalness: 0.04 });

    buildTeamSpawnBays(group, colliders, kit, spawnX, sandStoneWall, 0x38bdf8, 0xef4444);

    // 4 Symmetric Sandstone Two-Story Outpost Buildings framing sniper/AR lanes
    buildTwoStoryHouse(group, colliders, kit, {
      x: -24,
      z: -24,
      quarterTurns: 0,
      width: 9.4,
      depth: 8.2,
      wallMat: sandStoneWall,
      trimMat: ruinTrim,
      roofMat: sandStoneWall,
    });
    buildTwoStoryHouse(group, colliders, kit, {
      x: 24,
      z: 24,
      quarterTurns: 2,
      width: 9.4,
      depth: 8.2,
      wallMat: sandStoneWall,
      trimMat: ruinTrim,
      roofMat: sandStoneWall,
    });
    buildTwoStoryHouse(group, colliders, kit, {
      x: -24,
      z: 24,
      quarterTurns: 1,
      width: 9.4,
      depth: 8.2,
      wallMat: sandStoneWall,
      trimMat: ruinTrim,
      roofMat: sandStoneWall,
    });
    buildTwoStoryHouse(group, colliders, kit, {
      x: 24,
      z: -24,
      quarterTurns: 3,
      width: 9.4,
      depth: 8.2,
      wallMat: sandStoneWall,
      trimMat: ruinTrim,
      roofMat: sandStoneWall,
    });

    // Broken sandstone archway walls & pillars across open center battlefield
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addSolidBox(group, colliders, sx * 9.5, 0, sz * 11, 5.2, 2.1, 0.95, sandStoneWall);
        addSolidBox(group, colliders, sx * 11.8, 0, sz * 11, 1.1, 3.8, 1.1, ruinTrim);
      }
    }
    // Center broken sandstone monument cover (keeps long sniper lane clear while giving tactical peek cover)
    addSolidBox(group, colliders, 0, 0, -3.6, 3.8, 1.45, 0.9, ruinTrim);
    addSolidBox(group, colliders, 0, 0, 3.6, 3.8, 1.45, 0.9, ruinTrim);

    // Abandoned military desert vehicles & flank sandbag bunkers
    buildArmoredVehicle(group, colliders, kit, { x: -15, z: 0, quarterTurns: 0, variant: 'jeep', bodyColor: 0xa18258 });
    buildArmoredVehicle(group, colliders, kit, { x: 15, z: 0, quarterTurns: 2, variant: 'jeep', bodyColor: 0xa18258 });
    buildArmoredVehicle(group, colliders, kit, { x: 0, z: -26, quarterTurns: 1, variant: 'truck', bodyColor: 0x8d6e46 });
    buildArmoredVehicle(group, colliders, kit, { x: 0, z: 26, quarterTurns: 3, variant: 'truck', bodyColor: 0x8d6e46 });
    buildSandbagBunker(group, colliders, kit, { x: 0, z: -38, quarterTurns: 0, length: 5.4, lShaped: true });
    buildSandbagBunker(group, colliders, kit, { x: 0, z: 38, quarterTurns: 2, length: 5.4, lShaped: true });
  } else if (mapId === 'hangar_07') {
    // MAP 4: HANGAR 07 — Massive futuristic aircraft hangar, twin tactical jets, crates, metal platforms
    const hangarRibMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.28 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.45, roughness: 0.42 });

    // Overhead Hangar Vault Ribs
    for (const hx of [-30, -15, 0, 15, 30]) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(R - 3, 0.7, 8, 32, Math.PI),
        hangarRibMat
      );
      rib.rotation.y = Math.PI / 2;
      rib.position.set(hx, 0, 0);
      group.add(rib);
    }

    // Glowing runway guide strips along floor
    const runwayStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(R * 1.65, 0.55),
      kit.accentGlow
    );
    runwayStrip.rotation.x = -Math.PI / 2;
    runwayStrip.position.y = 0.03;
    group.add(runwayStrip);

    buildTeamSpawnBays(group, colliders, kit, spawnX, hangarRibMat, 0x22d3ee, 0xef4444);

    // Two Grounded Futuristic Tactical Fighter Jets (symmetric cover & combat around wings/fuselage!)
    buildFighterJet(group, colliders, kit, -16, -15, Math.PI * 0.15);
    buildFighterJet(group, colliders, kit, 16, 15, -Math.PI * 0.85);

    // Elevated Metal Maintenance Platforms along North & South flanks
    buildOverheadCatwalkBridge(group, colliders, kit, { x: 0, z: -27, quarterTurns: 1, length: 13, width: 3.6, deckY: 3.1 });
    buildOverheadCatwalkBridge(group, colliders, kit, { x: 0, z: 27, quarterTurns: 1, length: 13, width: 3.6, deckY: 3.1 });

    // Watchtowers & Tactical Solid Supply Crate Clusters
    buildWatchtower(group, colliders, kit, { x: -24, z: 20, quarterTurns: 1, deckY: 3.6 });
    buildWatchtower(group, colliders, kit, { x: 24, z: -20, quarterTurns: 3, deckY: 3.6 });

    for (const [cx, cz] of [
      [-8, 6],
      [8, -6],
      [0, 0],
      [-20, 4],
      [20, -4],
      [-10, -24],
      [10, 24],
    ]) {
      addSolidBox(group, colliders, cx, 0, cz, 2.8, 1.9, 2.8, crateMat);
      addSolidBox(group, colliders, cx, 1.9, cz, 2.9, 0.16, 2.9, kit.accentGlow, false, false);
    }
  } else if (mapId === 'neon_city') {
    // MAP 5: NEON CITY — Night cyberpunk streets, holographic billboards, multi-story buildings & cover
    const bldgMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.72, roughness: 0.25 });
    const neonTrim = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.6 });

    buildTeamSpawnBays(group, colliders, kit, spawnX, bldgMat, 0x38bdf8, 0xf43f5e);

    // Outer Night Skyscraper Skyline
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const h = 20 + (i % 4) * 8;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(9, h, 9), bldgMat);
      tower.position.set(Math.cos(a) * (R + 18), h / 2 - 4, Math.sin(a) * (R + 18));
      group.add(tower);
      const band = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.55, 9.2), neonTrim);
      band.position.set(tower.position.x, h - 7, tower.position.z);
      group.add(band);
    }

    // 4 Symmetric Enterable Cyber Buildings framing streets
    buildTwoStoryHouse(group, colliders, kit, { x: -23, z: -22, quarterTurns: 0, width: 9.4, depth: 8.2 });
    buildTwoStoryHouse(group, colliders, kit, { x: 23, z: 22, quarterTurns: 2, width: 9.4, depth: 8.2 });
    buildCornerCommandBuilding(group, colliders, kit, { x: -23, z: 22, quarterTurns: 1, size: 8.6 });
    buildCornerCommandBuilding(group, colliders, kit, { x: 23, z: -22, quarterTurns: 3, size: 8.6 });

    // Glowing Holographic Advertisement Billboards above mid streets
    const holoDefs = [
      { x: 0, z: -24, title: 'APEX ARENA', sub: '4V4 CYBER LEAGUE', color: '#38bdf8', ry: 0 },
      { x: 0, z: 24, title: 'NEON STRIKE', sub: 'FIRST TO 40 KILLS', color: '#f43f5e', ry: Math.PI },
      { x: -16, z: 0, title: 'HYPER CORE', sub: 'BLUE SECTOR', color: '#22d3ee', ry: Math.PI / 2 },
      { x: 16, z: 0, title: 'RED PROTOCOL', sub: 'RED SECTOR', color: '#fb7185', ry: -Math.PI / 2 },
    ];
    for (const hd of holoDefs) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(8.8, 3.3),
        new THREE.MeshBasicMaterial({
          map: createHoloSignTexture(hd.title, hd.sub, hd.color),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
        })
      );
      sign.position.set(hd.x, 7.2, hd.z);
      sign.rotation.y = hd.ry;
      group.add(sign);
      animatedProps.push((t) => {
        sign.position.y = 7.2 + Math.sin(t * 2 + hd.x) * 0.18;
      });
    }

    // Street tactical cover: sandbag barricades, armored street vehicles, central bridge
    buildOverheadCatwalkBridge(group, colliders, kit, { x: 0, z: -13, quarterTurns: 1, length: 10.4, width: 3.4, deckY: 3.1 });
    buildOverheadCatwalkBridge(group, colliders, kit, { x: 0, z: 13, quarterTurns: 1, length: 10.4, width: 3.4, deckY: 3.1 });
    buildSandbagBunker(group, colliders, kit, { x: -11, z: -6, quarterTurns: 0, length: 4.8, lShaped: true });
    buildSandbagBunker(group, colliders, kit, { x: 11, z: 6, quarterTurns: 2, length: 4.8, lShaped: true });
    buildArmoredVehicle(group, colliders, kit, { x: -14, z: 11, quarterTurns: 1, variant: 'jeep', bodyColor: 0x1e293b });
    buildArmoredVehicle(group, colliders, kit, { x: 14, z: -11, quarterTurns: 3, variant: 'jeep', bodyColor: 0x1e293b });
  } else {
    // MAP 6: SHIPYARD — Cargo ship hulls, industrial gantry cranes, multi-level containers, narrow & open lanes
    const craneMat = new THREE.MeshStandardMaterial({ color: 0xea580c, metalness: 0.62, roughness: 0.35 });
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.55, roughness: 0.45 });
    const harborMat = new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.18, metalness: 0.6 });

    // Outer harbor water ring below quay
    const harbor = new THREE.Mesh(new THREE.RingGeometry(R - 1, R + 90, 48), harborMat);
    harbor.rotation.x = -Math.PI / 2;
    harbor.position.y = -1.2;
    group.add(harbor);

    // Docked Cargo Ship Hull Superstructures along North & South quays
    for (const sz of [-R - 14, R + 14]) {
      const hull = new THREE.Mesh(new THREE.BoxGeometry(68, 9.5, 16), hullMat);
      hull.position.set(0, 3.6, sz);
      group.add(hull);
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(14, 10, 11), kit.concreteTrim);
      bridge.position.set(sz < 0 ? -20 : 20, 12.5, sz);
      group.add(bridge);
    }

    // Towering Industrial Gantry Cranes spanning across the shipyard
    for (const gx of [-18, 18]) {
      for (const gz of [-34, 34]) {
        addSolidBox(group, colliders, gx, 0, gz, 1.4, 14.5, 1.4, craneMat);
      }
      addSolidBox(group, colliders, gx, 14.5, 0, 1.8, 1.6, 72, craneMat, false, false);
    }

    buildTeamSpawnBays(group, colliders, kit, spawnX, hullMat, 0x38bdf8, 0xef4444);

    // Multi-level Stacked Shipping Containers with walkable stairs up onto 2nd tier!
    buildShippingContainer(group, colliders, kit, { x: -16, z: -16, quarterTurns: 1, colorIndex: 0, withRamp: true });
    buildShippingContainer(group, colliders, kit, { x: -16, baseY: 2.75, z: -16, quarterTurns: 1, colorIndex: 2 });
    buildShippingContainer(group, colliders, kit, { x: 16, z: 16, quarterTurns: 3, colorIndex: 1, withRamp: true });
    buildShippingContainer(group, colliders, kit, { x: 16, baseY: 2.75, z: 16, quarterTurns: 3, colorIndex: 3 });

    // Walk-through narrow container alleys & central shooting lane cover
    buildShippingContainer(group, colliders, kit, { x: -16, z: 16, quarterTurns: 0, colorIndex: 3, openTunnel: true });
    buildShippingContainer(group, colliders, kit, { x: 16, z: -16, quarterTurns: 0, colorIndex: 0, openTunnel: true });
    buildShippingContainer(group, colliders, kit, { x: 0, z: -28, quarterTurns: 1, colorIndex: 4, openTunnel: true });
    buildShippingContainer(group, colliders, kit, { x: 0, z: 28, quarterTurns: 1, colorIndex: 4, openTunnel: true });

    // Mid-lane tactical crane cargo crates & bunkers
    buildSandbagBunker(group, colliders, kit, { x: -7.5, z: 0, quarterTurns: 1, length: 4.8, lShaped: true });
    buildSandbagBunker(group, colliders, kit, { x: 7.5, z: 0, quarterTurns: 3, length: 4.8, lShaped: true });
    buildArmoredVehicle(group, colliders, kit, { x: -24, z: 0, quarterTurns: 0, variant: 'truck', bodyColor: 0x334155 });
    buildArmoredVehicle(group, colliders, kit, { x: 24, z: 0, quarterTurns: 2, variant: 'truck', bodyColor: 0x334155 });
  }

  // 6 Protected Spread Spawn Coordinates per team behind Spawn Base cover walls
  const blueSpawns = [
    new THREE.Vector3(-spawnX, 0, -4.2),
    new THREE.Vector3(-spawnX, 0, 4.2),
    new THREE.Vector3(-spawnX + 1.8, 0, -7.8),
    new THREE.Vector3(-spawnX + 1.8, 0, 7.8),
    new THREE.Vector3(-spawnX - 2.0, 0, -1.6),
    new THREE.Vector3(-spawnX - 2.0, 0, 1.6),
  ];
  const redSpawns = [
    new THREE.Vector3(spawnX, 0, 4.2),
    new THREE.Vector3(spawnX, 0, -4.2),
    new THREE.Vector3(spawnX - 1.8, 0, 7.8),
    new THREE.Vector3(spawnX - 1.8, 0, -7.8),
    new THREE.Vector3(spawnX + 2.0, 0, 1.6),
    new THREE.Vector3(spawnX + 2.0, 0, -1.6),
  ];

  return { blueSpawns, redSpawns, spawnX };
}
