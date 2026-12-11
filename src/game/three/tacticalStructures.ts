import * as THREE from 'three';
import {
  createConcreteWallTexture,
  createContainerTexture,
  createSandbagTexture,
} from './textures';

export interface ArenaBoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  bottomY?: number;
  topY: number;
  destructible?: boolean;
  hp?: number;
  maxHp?: number;
  explosive?: boolean;
  isBarrier?: boolean;
  isReactor?: boolean;
  debrisColor?: number;
  mesh?: THREE.Object3D;
  destroyed?: boolean;
  respawnTimer?: number;
  dropOffsetY?: number;
  dropVelY?: number;
}

export interface TacticalMaterialKit {
  concreteWall: THREE.MeshStandardMaterial;
  concreteTrim: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  roofMetal: THREE.MeshStandardMaterial;
  woodDeck: THREE.MeshStandardMaterial;
  sandbag: THREE.MeshStandardMaterial;
  glassDark: THREE.MeshStandardMaterial;
  tireRubber: THREE.MeshStandardMaterial;
  accentGlow: THREE.MeshStandardMaterial;
  jerseyConcrete: THREE.MeshStandardMaterial;
  containers: THREE.MeshStandardMaterial[];
}

export function createTacticalMaterialKit(
  wallPrimary: string,
  wallSecondary: string,
  accentColor: string,
  maxAnisotropy = 4
): TacticalMaterialKit {
  const concreteTex = createConcreteWallTexture('#64748b', accentColor, maxAnisotropy);
  const sandbagTex = createSandbagTexture(maxAnisotropy);
  const containerHexes = ['#b91c1c', '#1d4ed8', '#b45309', '#047857', '#475569'];

  return {
    concreteWall: new THREE.MeshStandardMaterial({
      map: concreteTex,
      roughness: 0.78,
      metalness: 0.1,
    }),
    concreteTrim: new THREE.MeshStandardMaterial({
      color: new THREE.Color(wallPrimary),
      roughness: 0.62,
      metalness: 0.25,
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.36,
      metalness: 0.78,
    }),
    roofMetal: new THREE.MeshStandardMaterial({
      color: new THREE.Color(wallSecondary),
      roughness: 0.44,
      metalness: 0.48,
    }),
    woodDeck: new THREE.MeshStandardMaterial({
      color: 0x78350f,
      roughness: 0.84,
      metalness: 0.05,
    }),
    sandbag: new THREE.MeshStandardMaterial({
      map: sandbagTex,
      roughness: 0.9,
      metalness: 0.04,
    }),
    glassDark: new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.12,
      metalness: 0.2,
      clearcoat: 0.9,
    }),
    tireRubber: new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.92,
      metalness: 0.05,
    }),
    accentGlow: new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentColor),
      emissive: new THREE.Color(accentColor),
      emissiveIntensity: 1.15,
      roughness: 0.25,
      metalness: 0.5,
    }),
    jerseyConcrete: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.82,
      metalness: 0.08,
    }),
    containers: containerHexes.map(
      (hex) =>
        new THREE.MeshStandardMaterial({
          map: createContainerTexture(hex, maxAnisotropy),
          roughness: 0.48,
          metalness: 0.55,
        })
    ),
  };
}

function addAlignedBox(
  parent: THREE.Group,
  colliders: ArenaBoxCollider[],
  originX: number,
  originY: number,
  originZ: number,
  quarterTurns: 0 | 1 | 2 | 3,
  lx: number,
  lBottomY: number,
  lz: number,
  lw: number,
  lh: number,
  ld: number,
  mat: THREE.Material,
  registerCollider = true,
  castShadow = true
): THREE.Mesh {
  let wx = originX;
  let wz = originZ;
  let ww = lw;
  let wd = ld;

  if (quarterTurns === 0) {
    wx += lx;
    wz += lz;
  } else if (quarterTurns === 1) {
    wx += lz;
    wz -= lx;
    ww = ld;
    wd = lw;
  } else if (quarterTurns === 2) {
    wx -= lx;
    wz -= lz;
  } else {
    wx -= lz;
    wz += lx;
    ww = ld;
    wd = lw;
  }

  const wy = originY + lBottomY;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(ww, lh, wd), mat);
  mesh.position.set(wx, wy + lh / 2, wz);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);

  if (registerCollider) {
    colliders.push({
      minX: wx - ww / 2,
      maxX: wx + ww / 2,
      minZ: wz - wd / 2,
      maxZ: wz + wd / 2,
      bottomY: wy,
      topY: wy + lh,
      mesh,
    });
  }
  return mesh;
}

/**
 * Builds walkable stepped stairs ascending along local +Z from y0 to y1.
 * Each step has <= 0.42m rise so robots climb smoothly without jumping.
 */
export function addWalkableStairs(
  group: THREE.Group,
  colliders: ArenaBoxCollider[],
  opts: {
    x: number;
    baseY: number;
    z: number;
    quarterTurns: 0 | 1 | 2 | 3;
    lx: number;
    lzStart: number;
    runLength: number;
    width: number;
    yStart: number;
    yEnd: number;
    stepMat: THREE.Material;
    railMat: THREE.Material;
    accentMat?: THREE.Material;
  }
) {
  const {
    x,
    baseY,
    z,
    quarterTurns,
    lx,
    lzStart,
    runLength,
    width,
    yStart,
    yEnd,
    stepMat,
    railMat,
    accentMat,
  } = opts;
  const totalRise = Math.max(0.4, yEnd - yStart);
  const stepCount = Math.max(3, Math.ceil(totalRise / 0.4));
  const stepRise = totalRise / stepCount;
  const stepRun = runLength / stepCount;

  for (let i = 0; i < stepCount; i++) {
    const stepTop = yStart + (i + 1) * stepRise;
    const stepBottom = Math.max(yStart, stepTop - 0.65);
    const stepLz = lzStart + (i + 0.5) * stepRun;
    addAlignedBox(
      group,
      colliders,
      x,
      baseY,
      z,
      quarterTurns,
      lx,
      stepBottom,
      stepLz,
      width,
      stepTop - stepBottom,
      stepRun + 0.14,
      stepMat,
      true,
      false
    );

    if (accentMat && i % 2 === 0) {
      addAlignedBox(
        group,
        colliders,
        x,
        baseY,
        z,
        quarterTurns,
        lx,
        stepTop - 0.03,
        stepLz + stepRun * 0.36,
        width * 0.88,
        0.04,
        0.1,
        accentMat,
        false,
        false
      );
    }
  }

  // Side handrail posts at bottom & top of staircase
  for (const sx of [-width * 0.48, width * 0.48]) {
    addAlignedBox(
      group,
      colliders,
      x,
      baseY,
      z,
      quarterTurns,
      lx + sx,
      yStart,
      lzStart + 0.25,
      0.16,
      1.0,
      0.16,
      railMat,
      false,
      false
    );
    addAlignedBox(
      group,
      colliders,
      x,
      baseY,
      z,
      quarterTurns,
      lx + sx,
      yEnd,
      lzStart + runLength - 0.2,
      0.16,
      0.95,
      0.16,
      railMat,
      false,
      false
    );
  }
}

/**
 * Multi-story enterable PUBG Pochinki / Free Fire Bermuda tactical building:
 * - Ground floor interior with front & rear doorways, side peek windows, and interior crate cover
 * - Exterior walkable staircase climbing onto the 2nd-floor sniper rooftop
 * - Waist-high rooftop parapet walls with corner sniper shields & roof AC/antenna props
 */
export function buildTwoStoryHouse(
  parent: THREE.Group,
  colliders: ArenaBoxCollider[],
  kit: TacticalMaterialKit,
  opts: {
    x: number;
    baseY?: number;
    z: number;
    quarterTurns?: 0 | 1 | 2 | 3;
    width?: number;
    depth?: number;
    wallMat?: THREE.Material;
    trimMat?: THREE.Material;
    roofMat?: THREE.Material;
  }
) {
  const {
    x,
    baseY = 0,
    z,
    quarterTurns = 0,
    width = 9.4,
    depth = 8.4,
    wallMat = kit.concreteWall,
    trimMat = kit.concreteTrim,
    roofMat = kit.roofMetal,
  } = opts;

  const g = new THREE.Group();
  const halfW = width / 2;
  const halfD = depth / 2;
  const t = 0.54;
  const deckY = 3.45;
  const doorW = 3.2;
  const segW = Math.max(1.4, (width - doorW) / 2);

  // Foundation plinth (walkable lip)
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, 0, 0, width + 0.4, 0.22, depth + 0.4, kit.darkSteel, true, false);

  // Front & back walls with wide centered 3.2m doorways + upper lintels
  for (const sz of [-halfD + t / 2, halfD - t / 2]) {
    for (const dirX of [-1, 1]) {
      const cx = dirX * (doorW / 2 + segW / 2);
      addAlignedBox(g, colliders, x, baseY, z, quarterTurns, cx, 0.22, sz, segW, deckY - 0.22, t, wallMat);
    }
    // Overhead doorway lintel (robots pass cleanly underneath)
    addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, 2.75, sz, doorW, deckY - 2.75, t, trimMat);
  }

  // Left & right walls with tactical shooting windows (waist sill + upper lintel)
  const winLen = Math.min(3.0, depth * 0.38);
  const sideEndLen = Math.max(1.2, (depth - winLen) / 2);
  for (const sx of [-halfW + t / 2, halfW - t / 2]) {
    for (const dirZ of [-1, 1]) {
      const cz = dirZ * (winLen / 2 + sideEndLen / 2);
      addAlignedBox(g, colliders, x, baseY, z, quarterTurns, sx, 0.22, cz, t, deckY - 0.22, sideEndLen, wallMat);
    }
    // Window sill (waist cover)
    addAlignedBox(g, colliders, x, baseY, z, quarterTurns, sx, 0.22, 0, t, 1.05, winLen, trimMat);
    // Window upper header
    addAlignedBox(g, colliders, x, baseY, z, quarterTurns, sx, 2.65, 0, t, deckY - 2.65, winLen, wallMat);
  }

  // Ground floor interior hard cover partition
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, -1.3, 0.22, 0, 1.4, 1.25, 2.4, kit.sandbag);

  // 2nd Floor / Rooftop Deck Slab (robots walk underneath & stand on top)
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, deckY - 0.34, 0, width + 0.5, 0.34, depth + 0.5, roofMat);

  // Exterior Staircase on +X flank climbing from ground up to roof landing
  const stairW = 2.2;
  const stairLx = halfW + stairW / 2 + 0.28;
  // Upper landing bridge connecting stairs to rooftop
  addAlignedBox(
    g,
    colliders,
    x,
    baseY,
    z,
    quarterTurns,
    stairLx,
    deckY - 0.34,
    halfD - 1.15,
    stairW + 0.4,
    0.34,
    2.3,
    kit.darkSteel
  );
  addWalkableStairs(g, colliders, {
    x,
    baseY,
    z,
    quarterTurns,
    lx: stairLx,
    lzStart: -halfD + 0.3,
    runLength: depth - 2.6,
    width: stairW,
    yStart: 0.22,
    yEnd: deckY,
    stepMat: kit.darkSteel,
    railMat: kit.concreteTrim,
    accentMat: kit.accentGlow,
  });

  // Rooftop waist-high parapet cover walls (leaving entry opening on +X landing)
  const paraH = 1.05;
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, deckY, -halfD + 0.2, width, paraH, 0.36, trimMat);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, deckY, halfD - 0.2, width, paraH, 0.36, trimMat);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, -halfW + 0.2, deckY, 0, 0.36, paraH, depth - 0.6, trimMat);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, halfW - 0.2, deckY, -1.5, 0.36, paraH, depth - 3.6, trimMat);

  // Rooftop tactical AC / water tank & antenna detail
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, -halfW + 1.6, deckY, -halfD + 1.5, 1.5, 1.35, 1.5, kit.darkSteel);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, -halfW + 1.6, deckY + 1.35, -halfD + 1.5, 0.22, 1.4, 0.22, kit.accentGlow, false, false);

  parent.add(g);
  return g;
}

/**
 * Elevated Free Fire / PUBG Sniper Guard Watchtower with walkable staircase,
 * elevated firing platform (y = 3.8m), waist rails, and overhead canopy roof.
 */
export function buildWatchtower(
  parent: THREE.Group,
  colliders: ArenaBoxCollider[],
  kit: TacticalMaterialKit,
  opts: {
    x: number;
    baseY?: number;
    z: number;
    quarterTurns?: 0 | 1 | 2 | 3;
    deckY?: number;
  }
) {
  const { x, baseY = 0, z, quarterTurns = 0, deckY = 3.7 } = opts;
  const g = new THREE.Group();
  const size = 4.6;
  const half = size / 2;

  for (const sx of [-half + 0.32, half - 0.32]) {
    for (const sz of [-half + 0.32, half - 0.32]) {
      addAlignedBox(g, colliders, x, baseY, z, quarterTurns, sx, 0, sz, 0.42, deckY + 3.0, 0.42, kit.darkSteel);
    }
  }

  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, deckY - 0.32, 0, size, 0.32, size, kit.woodDeck);

  // Guardrails on +Z, -X, +X (leaving -Z open for the stair landing)
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, deckY, half - 0.16, size - 0.5, 1.05, 0.24, kit.roofMetal);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, -half + 0.16, deckY, 0, 0.24, 1.05, size - 0.5, kit.roofMetal);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, half - 0.16, deckY, 0, 0.24, 1.05, size - 0.5, kit.roofMetal);

  // Overhead canopy roof + accent beacon
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, deckY + 2.95, 0, size + 0.9, 0.28, size + 0.9, kit.concreteTrim);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, deckY + 3.23, 0, 0.55, 0.32, 0.55, kit.accentGlow, false, false);

  // Stairs start on ground at lz = -half - 6.2 and climb UP (+Z) onto deck at lz = -half
  addWalkableStairs(g, colliders, {
    x,
    baseY,
    z,
    quarterTurns,
    lx: 0,
    lzStart: -half - 6.2,
    runLength: 6.2,
    width: 2.2,
    yStart: 0,
    yEnd: deckY,
    stepMat: kit.darkSteel,
    railMat: kit.roofMetal,
    accentMat: kit.accentGlow,
  });

  parent.add(g);
  return g;
}

/**
 * Elevated tactical catwalk bridge spanning along local Z, with dual walkable stairs
 * at both ends and open clear passage underneath for flanking & crossfire.
 */
export function buildOverheadCatwalkBridge(
  parent: THREE.Group,
  colliders: ArenaBoxCollider[],
  kit: TacticalMaterialKit,
  opts: {
    x: number;
    baseY?: number;
    z: number;
    quarterTurns?: 0 | 1 | 2 | 3;
    length?: number;
    width?: number;
    deckY?: number;
  }
) {
  const { x, baseY = 0, z, quarterTurns = 0, length = 12, width = 3.6, deckY = 3.1 } = opts;
  const g = new THREE.Group();
  const halfL = length / 2;
  const halfW = width / 2;

  // Main overhead deck (robots run & shoot cleanly underneath!)
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, deckY - 0.34, 0, width, 0.34, length, kit.darkSteel);

  // Waist-high side guardrails on top of bridge
  for (const sx of [-halfW + 0.16, halfW - 0.16]) {
    addAlignedBox(g, colliders, x, baseY, z, quarterTurns, sx, deckY, 0, 0.26, 0.96, length - 0.6, kit.concreteTrim);
  }
  // Glowing tactical side trim strip
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, -halfW - 0.04, deckY - 0.22, 0, 0.08, 0.12, length, kit.accentGlow, false, false);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, halfW + 0.04, deckY - 0.22, 0, 0.08, 0.12, length, kit.accentGlow, false, false);

  // 4 corner support columns (wide underpass kept clear)
  for (const sx of [-halfW + 0.24, halfW - 0.24]) {
    for (const sz of [-halfL + 0.35, halfL - 0.35]) {
      addAlignedBox(g, colliders, x, baseY, z, quarterTurns, sx, 0, sz, 0.44, deckY - 0.34, 0.44, kit.concreteWall);
    }
  }

  // Stairs ascending from -Z ground -> -halfL, and descending/ascending from +Z ground -> +halfL
  const stairRun = 5.4;
  addWalkableStairs(g, colliders, {
    x,
    baseY,
    z,
    quarterTurns,
    lx: 0,
    lzStart: -halfL - stairRun,
    runLength: stairRun,
    width: width * 0.82,
    yStart: 0,
    yEnd: deckY,
    stepMat: kit.darkSteel,
    railMat: kit.concreteTrim,
    accentMat: kit.accentGlow,
  });

  // Opposite stairs at +Z end (rotated 180 deg via quarterTurns + 2)
  const oppTurns = ((quarterTurns + 2) % 4) as 0 | 1 | 2 | 3;
  addWalkableStairs(g, colliders, {
    x,
    baseY,
    z,
    quarterTurns: oppTurns,
    lx: 0,
    lzStart: -halfL - stairRun,
    runLength: stairRun,
    width: width * 0.82,
    yStart: 0,
    yEnd: deckY,
    stepMat: kit.darkSteel,
    railMat: kit.concreteTrim,
    accentMat: kit.accentGlow,
  });

  parent.add(g);
  return g;
}

/**
 * Multi-part PUBG / Free Fire Sandbag & Concrete Jersey Barrier bunker (waist-high hard cover).
 */
export function buildSandbagBunker(
  parent: THREE.Group,
  colliders: ArenaBoxCollider[],
  kit: TacticalMaterialKit,
  opts: {
    x: number;
    baseY?: number;
    z: number;
    quarterTurns?: 0 | 1 | 2 | 3;
    length?: number;
    lShaped?: boolean;
  }
) {
  const { x, baseY = 0, z, quarterTurns = 0, length = 5.2, lShaped = false } = opts;
  const g = new THREE.Group();

  // Concrete Jersey-barrier lower base + stacked burlap sandbags on top (1.28m chest-high cover)
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, 0, 0, length, 0.68, 0.95, kit.jerseyConcrete);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, 0.68, 0, length * 0.92, 0.6, 0.78, kit.sandbag);

  // Corner steel reinforcement stakes
  for (const sx of [-length * 0.46, length * 0.46]) {
    addAlignedBox(g, colliders, x, baseY, z, quarterTurns, sx, 0, 0, 0.22, 1.38, 1.05, kit.darkSteel, false);
  }

  if (lShaped) {
    const wingLen = 2.8;
    addAlignedBox(
      g,
      colliders,
      x,
      baseY,
      z,
      quarterTurns,
      length * 0.5 - 0.45,
      0,
      wingLen * 0.5 + 0.2,
      0.9,
      0.68,
      wingLen,
      kit.jerseyConcrete
    );
    addAlignedBox(
      g,
      colliders,
      x,
      baseY,
      z,
      quarterTurns,
      length * 0.5 - 0.45,
      0.68,
      wingLen * 0.5 + 0.2,
      0.76,
      0.6,
      wingLen * 0.92,
      kit.sandbag
    );
  }

  parent.add(g);
  return g;
}

/**
 * Multi-part 9-piece Armored Tactical Vehicle (Military Jeep or Cargo Truck) for road cover.
 */
export function buildArmoredVehicle(
  parent: THREE.Group,
  colliders: ArenaBoxCollider[],
  kit: TacticalMaterialKit,
  opts: {
    x: number;
    baseY?: number;
    z: number;
    quarterTurns?: 0 | 1 | 2 | 3;
    variant?: 'jeep' | 'truck';
    bodyColor?: number;
  }
) {
  const { x, baseY = 0, z, quarterTurns = 0, variant = 'jeep', bodyColor = 0x3f4e3a } = opts;
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.52,
    metalness: 0.35,
  });

  const isTruck = variant === 'truck';
  const length = isTruck ? 7.2 : 4.8;
  const width = isTruck ? 2.7 : 2.3;
  const wheelR = isTruck ? 0.62 : 0.52;

  // Lower chassis & fenders
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, wheelR * 0.65, 0, width, 0.72, length, kit.darkSteel);
  // Front hood
  addAlignedBox(
    g,
    colliders,
    x,
    baseY,
    z,
    quarterTurns,
    0,
    wheelR * 0.65 + 0.72,
    length * 0.26,
    width * 0.92,
    0.52,
    length * 0.34,
    bodyMat
  );
  // Armored cab + tinted windshield
  addAlignedBox(
    g,
    colliders,
    x,
    baseY,
    z,
    quarterTurns,
    0,
    wheelR * 0.65 + 0.72,
    isTruck ? length * 0.04 : -length * 0.08,
    width * 0.94,
    1.1,
    isTruck ? 2.0 : 2.35,
    bodyMat
  );
  addAlignedBox(
    g,
    colliders,
    x,
    baseY,
    z,
    quarterTurns,
    0,
    wheelR * 0.65 + 1.15,
    isTruck ? length * 0.16 : length * 0.08,
    width * 0.8,
    0.5,
    0.25,
    kit.glassDark,
    false
  );

  // Rear cargo tarp (truck) or rollbar rack (jeep)
  if (isTruck) {
    addAlignedBox(
      g,
      colliders,
      x,
      baseY,
      z,
      quarterTurns,
      0,
      wheelR * 0.65 + 0.72,
      -length * 0.24,
      width * 0.96,
      1.38,
      length * 0.44,
      kit.sandbag
    );
  } else {
    addAlignedBox(
      g,
      colliders,
      x,
      baseY,
      z,
      quarterTurns,
      0,
      wheelR * 0.65 + 1.82,
      -length * 0.1,
      width * 0.82,
      0.14,
      1.7,
      kit.darkSteel,
      false
    );
  }

  // 4 chunky off-road wheels
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.42, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const wxLocal of [-width * 0.48, width * 0.48]) {
    for (const wzLocal of [-length * 0.31, length * 0.31]) {
      const m = new THREE.Mesh(wheelGeo, kit.tireRubber);
      let wx = x;
      let wz = z;
      if (quarterTurns === 0) {
        wx += wxLocal;
        wz += wzLocal;
      } else if (quarterTurns === 1) {
        wx += wzLocal;
        wz -= wxLocal;
        m.rotation.y = Math.PI / 2;
      } else if (quarterTurns === 2) {
        wx -= wxLocal;
        wz -= wzLocal;
      } else {
        wx -= wzLocal;
        wz += wxLocal;
        m.rotation.y = Math.PI / 2;
      }
      m.position.set(wx, baseY + wheelR, wz);
      m.castShadow = true;
      g.add(m);
    }
  }

  parent.add(g);
  return g;
}

/**
 * Corrugated Steel Shipping Container: either solid closed or walk-through open tunnel!
 * Stacked containers can add a walkable stair/ramp to fight from container roofs.
 */
export function buildShippingContainer(
  parent: THREE.Group,
  colliders: ArenaBoxCollider[],
  kit: TacticalMaterialKit,
  opts: {
    x: number;
    baseY?: number;
    z: number;
    quarterTurns?: 0 | 1 | 2 | 3;
    colorIndex?: number;
    openTunnel?: boolean;
    withRamp?: boolean;
  }
) {
  const {
    x,
    baseY = 0,
    z,
    quarterTurns = 0,
    colorIndex = 0,
    openTunnel = false,
    withRamp = false,
  } = opts;
  const g = new THREE.Group();
  const mat = kit.containers[colorIndex % kit.containers.length];
  const w = 3.4;
  const h = 2.75;
  const len = 8.4;

  if (openTunnel) {
    // Walkable & shootable inside! Two side walls + roof slab
    addAlignedBox(g, colliders, x, baseY, z, quarterTurns, -w / 2 + 0.18, 0, 0, 0.36, h - 0.25, len, mat);
    addAlignedBox(g, colliders, x, baseY, z, quarterTurns, w / 2 - 0.18, 0, 0, 0.36, h - 0.25, len, mat);
    addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, h - 0.28, 0, w, 0.28, len, mat);
  } else {
    addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, 0, 0, w, h, len, mat);
  }

  if (withRamp) {
    addWalkableStairs(g, colliders, {
      x,
      baseY,
      z,
      quarterTurns,
      lx: 0,
      lzStart: -len / 2 - 4.8,
      runLength: 4.8,
      width: 2.6,
      yStart: 0,
      yEnd: h,
      stepMat: kit.darkSteel,
      railMat: kit.roofMetal,
      accentMat: kit.accentGlow,
    });
  }

  parent.add(g);
  return g;
}

/**
 * Large enterable Tactical Warehouse / Industrial Depot Hall:
 * - Wide front & rear vehicle/robot entry gates (3.8m) + side flank doorways
 * - Interior structural columns, crate cover, and glowing overhead skylight beam
 * - Exterior staircase climbing to the walkable roof deck with perimeter parapet cover
 */
export function buildWarehouseHall(
  parent: THREE.Group,
  colliders: ArenaBoxCollider[],
  kit: TacticalMaterialKit,
  opts: {
    x: number;
    baseY?: number;
    z: number;
    quarterTurns?: 0 | 1 | 2 | 3;
    width?: number;
    depth?: number;
    wallMat?: THREE.Material;
    trimMat?: THREE.Material;
    roofMat?: THREE.Material;
  }
) {
  const {
    x,
    baseY = 0,
    z,
    quarterTurns = 0,
    width = 11.4,
    depth = 8.8,
    wallMat = kit.concreteWall,
    trimMat = kit.concreteTrim,
    roofMat = kit.roofMetal,
  } = opts;

  const g = new THREE.Group();
  const halfW = width / 2;
  const halfD = depth / 2;
  const t = 0.56;
  const deckY = 4.05;
  const gateW = 3.8;
  const frontSegW = Math.max(1.5, (width - gateW) / 2);

  // Foundation slab
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, 0, 0, width + 0.5, 0.24, depth + 0.5, kit.darkSteel, true, false);

  // Front & back walls with wide 3.8m entry bays + lintels
  for (const sz of [-halfD + t / 2, halfD - t / 2]) {
    for (const dirX of [-1, 1]) {
      const cx = dirX * (gateW / 2 + frontSegW / 2);
      addAlignedBox(g, colliders, x, baseY, z, quarterTurns, cx, 0.24, sz, frontSegW, deckY - 0.24, t, wallMat);
    }
    addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, 3.05, sz, gateW, deckY - 3.05, t, trimMat);
  }

  // Side walls with 2.8m side doorway on -X and peek window on +X
  const sideGateW = 2.8;
  const sideSegD = Math.max(1.4, (depth - sideGateW) / 2);
  for (const dirZ of [-1, 1]) {
    const cz = dirZ * (sideGateW / 2 + sideSegD / 2);
    addAlignedBox(g, colliders, x, baseY, z, quarterTurns, -halfW + t / 2, 0.24, cz, t, deckY - 0.24, sideSegD, wallMat);
    addAlignedBox(g, colliders, x, baseY, z, quarterTurns, halfW - t / 2, 0.24, cz, t, deckY - 0.24, sideSegD, wallMat);
  }
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, -halfW + t / 2, 2.95, 0, t, deckY - 2.95, sideGateW, trimMat);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, halfW - t / 2, 0.24, 0, t, 1.05, sideGateW, trimMat);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, halfW - t / 2, 2.85, 0, t, deckY - 2.85, sideGateW, wallMat);

  // Interior tactical cover blocks
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, -2.0, 0.24, -1.2, 1.35, 1.35, 1.35, kit.sandbag);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 2.0, 0.24, 1.2, 1.35, 1.35, 1.35, kit.jerseyConcrete);

  // Walkable rooftop slab + glowing skylight ridge
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, deckY - 0.36, 0, width + 0.6, 0.36, depth + 0.6, roofMat);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, deckY, 0, 2.6, 0.34, 4.4, kit.darkSteel);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, deckY + 0.34, 0, 1.8, 0.12, 3.6, kit.accentGlow, false, false);

  // Exterior stairs on +X side climbing to roof landing
  const stairW = 2.3;
  const stairLx = halfW + stairW / 2 + 0.3;
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, stairLx, deckY - 0.36, halfD - 1.2, stairW + 0.4, 0.36, 2.4, kit.darkSteel);
  addWalkableStairs(g, colliders, {
    x,
    baseY,
    z,
    quarterTurns,
    lx: stairLx,
    lzStart: -halfD + 0.3,
    runLength: depth - 2.7,
    width: stairW,
    yStart: 0.24,
    yEnd: deckY,
    stepMat: kit.darkSteel,
    railMat: trimMat,
    accentMat: kit.accentGlow,
  });

  // Low roof parapet walls (leaving +X stair landing open)
  const paraH = 0.96;
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, deckY, -halfD + 0.2, width, paraH, 0.36, trimMat);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, deckY, halfD - 0.2, width, paraH, 0.36, trimMat);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, -halfW + 0.2, deckY, 0, 0.36, paraH, depth - 0.6, trimMat);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, halfW - 0.2, deckY, -1.6, 0.36, paraH, depth - 3.8, trimMat);

  parent.add(g);
  return g;
}

/**
 * Reinforced Two-Tier Command & Sniper Building:
 * - Ground floor lobby with 4-way corner pillars and open tactical arches
 * - Exterior walkable staircase up to 2nd floor armored sniper deck + overhead canopy roof
 */
export function buildCornerCommandBuilding(
  parent: THREE.Group,
  colliders: ArenaBoxCollider[],
  kit: TacticalMaterialKit,
  opts: {
    x: number;
    baseY?: number;
    z: number;
    quarterTurns?: 0 | 1 | 2 | 3;
    size?: number;
    wallMat?: THREE.Material;
    trimMat?: THREE.Material;
  }
) {
  const {
    x,
    baseY = 0,
    z,
    quarterTurns = 0,
    size = 8.6,
    wallMat = kit.concreteWall,
    trimMat = kit.concreteTrim,
  } = opts;

  const g = new THREE.Group();
  const half = size / 2;
  const floor2Y = 3.55;
  const roofY = 6.75;
  const cornerLen = 2.4;

  // Base foundation
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, 0, 0, size + 0.4, 0.22, size + 0.4, kit.darkSteel, true, false);

  // Four reinforced L-corner walls leaving wide 3.4m entrances on all 4 sides
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addAlignedBox(
        g,
        colliders,
        x,
        baseY,
        z,
        quarterTurns,
        sx * (half - cornerLen / 2),
        0.22,
        sz * (half - 0.28),
        cornerLen,
        floor2Y - 0.22,
        0.56,
        wallMat
      );
      addAlignedBox(
        g,
        colliders,
        x,
        baseY,
        z,
        quarterTurns,
        sx * (half - 0.28),
        0.22,
        sz * (half - cornerLen / 2),
        0.56,
        floor2Y - 0.22,
        cornerLen,
        wallMat
      );
    }
  }

  // Interior center bunker block
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, 0.22, 0, 1.8, 1.3, 1.8, kit.sandbag);

  // 2nd Floor Observation Deck
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, floor2Y - 0.34, 0, size + 0.5, 0.34, size + 0.5, kit.roofMetal);

  // Exterior stairs on +X climbing to 2nd floor landing
  const stairW = 2.2;
  const stairLx = half + stairW / 2 + 0.28;
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, stairLx, floor2Y - 0.34, half - 1.15, stairW + 0.4, 0.34, 2.3, kit.darkSteel);
  addWalkableStairs(g, colliders, {
    x,
    baseY,
    z,
    quarterTurns,
    lx: stairLx,
    lzStart: -half + 0.3,
    runLength: size - 2.6,
    width: stairW,
    yStart: 0.22,
    yEnd: floor2Y,
    stepMat: kit.darkSteel,
    railMat: trimMat,
    accentMat: kit.accentGlow,
  });

  // 2nd floor waist-high parapets + corner pillars supporting command roof canopy
  const paraH = 1.02;
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, floor2Y, -half + 0.2, size, paraH, 0.36, trimMat);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, floor2Y, half - 0.2, size, paraH, 0.36, trimMat);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, -half + 0.2, floor2Y, 0, 0.36, paraH, size - 0.6, trimMat);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, half - 0.2, floor2Y, -1.4, 0.36, paraH, size - 3.4, trimMat);

  for (const sx of [-half + 0.45, half - 0.45]) {
    for (const sz of [-half + 0.45, half - 0.45]) {
      addAlignedBox(g, colliders, x, baseY, z, quarterTurns, sx, floor2Y, sz, 0.52, roofY - floor2Y, 0.52, kit.darkSteel);
    }
  }

  // Command roof canopy + glowing rooftop comms beacon
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, roofY, 0, size + 0.6, 0.36, size + 0.6, trimMat);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, roofY + 0.36, 0, 1.5, 0.55, 1.5, kit.darkSteel);
  addAlignedBox(g, colliders, x, baseY, z, quarterTurns, 0, roofY + 0.91, 0, 0.25, 1.5, 0.25, kit.accentGlow, false, false);

  parent.add(g);
  return g;
}
