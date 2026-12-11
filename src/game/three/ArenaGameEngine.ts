import * as THREE from 'three';
import {
  AI_DIFFICULTY_MULTIPLIERS,
  ARENA_MAPS,
  GAME_MODES,
  POWERUP_INFO,
  ROBOT_CLASSES,
} from '../constants';
import { ShotSoundKind, soundEngine } from '../sound';
import { createDefaultControls } from '../progression';
import {
  AIArchetype,
  AIDifficulty,
  CameraModeId,
  ControlsConfig,
  DestructiblePartsState,
  GameModeId,
  HudSnapshot,
  KillFeedItem,
  MapId,
  MatchOutcome,
  MatchResult,
  MultiplayerPlayer,
  PowerUpType,
  RobotClassId,
  RobotCustomization,
  SquadMemberSummary,
  WeaponSlotId,
} from '../types';
import { ArenaBoxCollider, BuiltArena, buildArena } from './arenaBuilder';
import { animateRobotRig, buildBossRig, buildRobotRig, RobotRig } from './robotBuilder';
import {
  applyStudioEnvironment,
  createStudioRenderer,
  detectSoftwareWebGL,
  scheduleAfterDraw,
} from './webglUtils';

interface SidearmProfile {
  name: string;
  damage: number;
  fireRate: number;
  speed: number;
  range: number;
  magSize: number;
  reserveMax: number;
  reloadTime: number;
  pellets: number;
  baseSpreadDeg: number;
  recoilKick: number;
  kind: Projectile['kind'];
}

interface PrimaryAmmoProfile {
  magSize: number;
  reserveMax: number;
  reloadTime: number;
  baseSpreadDeg: number;
  recoilKick: number;
}

const PRIMARY_WEAPON_PROFILES: Record<RobotClassId, PrimaryAmmoProfile> = {
  shadow: { magSize: 24, reserveMax: 144, reloadTime: 1.15, baseSpreadDeg: 1.6, recoilKick: 0.012 },
  titan: { magSize: 18, reserveMax: 108, reloadTime: 1.5, baseSpreadDeg: 2.8, recoilKick: 0.021 },
  blaze: { magSize: 30, reserveMax: 180, reloadTime: 1.2, baseSpreadDeg: 2.0, recoilKick: 0.011 },
  medic: { magSize: 26, reserveMax: 156, reloadTime: 1.25, baseSpreadDeg: 1.9, recoilKick: 0.012 },
};

const SECONDARY_SIDEARMS: Record<RobotClassId, SidearmProfile> = {
  shadow: {
    name: 'Shadow Fang SMG',
    damage: 12,
    fireRate: 8.8,
    speed: 48,
    range: 28,
    magSize: 20,
    reserveMax: 120,
    reloadTime: 0.92,
    pellets: 1,
    baseSpreadDeg: 2.6,
    recoilKick: 0.009,
    kind: 'blade',
  },
  titan: {
    name: 'Sawed-Off Scatter',
    damage: 13,
    fireRate: 1.9,
    speed: 42,
    range: 20,
    magSize: 6,
    reserveMax: 36,
    reloadTime: 1.1,
    pellets: 4,
    baseSpreadDeg: 5.2,
    recoilKick: 0.024,
    kind: 'heavy',
  },
  blaze: {
    name: 'Compact Vector SMG',
    damage: 12,
    fireRate: 9.2,
    speed: 46,
    range: 28,
    magSize: 22,
    reserveMax: 132,
    reloadTime: 0.95,
    pellets: 1,
    baseSpreadDeg: 2.8,
    recoilKick: 0.008,
    kind: 'plasma',
  },
  medic: {
    name: 'Rivet Sidearm',
    damage: 14,
    fireRate: 6.8,
    speed: 46,
    range: 30,
    magSize: 18,
    reserveMax: 108,
    reloadTime: 0.95,
    pellets: 1,
    baseSpreadDeg: 2.4,
    recoilKick: 0.01,
    kind: 'rivet',
  },
};

interface ActorState {
  id: string;
  name: string;
  isPlayer: boolean;
  isHumanRemote: boolean;
  isBoss: boolean;
  classId: RobotClassId;
  team: 'blue' | 'red' | 'boss';
  rig: RobotRig;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  energy: number;
  maxEnergy: number;
  ultCharge: number;
  ultActive: boolean;
  ultTimer: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotY: number;
  turnRate: number;
  grounded: boolean;
  skyDropping: boolean;
  alive: boolean;
  respawnTimer: number;
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  damageDealt: number;
  shotsFired: number;
  shotsHit: number;
  weaponSlot: WeaponSlotId;
  primaryAmmo: number;
  primaryReserve: number;
  secondaryAmmo: number;
  secondaryReserve: number;
  reloading: boolean;
  reloadTimer: number;
  reloadDuration: number;
  grenades: number;
  grenadeCooldown: number;
  isSprinting: boolean;
  isCrouching: boolean;
  recoilBloom: number;
  spawnProtectionTimer: number;
  footstepTimer: number;
  recentAttackers: Map<string, number>;
  multiKillCount: number;
  multiKillTimer: number;
  fireCooldown: number;
  secondaryCooldown: number;
  abilityCooldown: number;
  skillActiveTimer: number;
  skillMaxDuration: number;
  skillShieldHp: number;
  skillMaxShieldHp: number;
  skillAnimTimer: number;
  fireTrailTimer: number;
  healingAuraPerTarget: Map<string, number>;
  dashCharges: number;
  dashCooldown: number;
  dashActiveTimer: number;
  recoilLeft: number;
  recoilRight: number;
  hitFlash: number;
  invisibleTimer: number;
  shieldDomeTimer: number;
  empSlowTimer: number;
  freezeTimer: number;
  activePowerUp: PowerUpType | null;
  activePowerUpTimer: number;
  overchargeShots: number;
  emoteTimer: number;
  happyTimer: number;
  parts: DestructiblePartsState;
  archetype: AIArchetype;
  aiStrafeDir: number;
  aiDecisionTimer: number;
  aiTargetId: string | null;
  lastAttackerId: string | null;
  ultPulseTimer?: number;
  ramHitCooldown?: number;
  lastDamageTime?: number;
  suspensionCompress: number;
  prevVelY: number;
  tireDustTimer: number;
  hpBarGroup?: THREE.Group;
  hpFillMesh?: THREE.Mesh;
}

interface Projectile {
  active: boolean;
  ownerId: string;
  ownerTeam: 'blue' | 'red' | 'boss';
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  life: number;
  radius: number;
  kind:
    | 'plasma'
    | 'heavy'
    | 'rail'
    | 'electric'
    | 'blade'
    | 'rivet'
    | 'rocket'
    | 'concussion'
    | 'slash'
    | 'freeze';
  piercing: boolean;
  weaponLabel?: string;
}

interface ActiveGrenade {
  ownerId: string;
  ownerTeam: 'blue' | 'red' | 'boss';
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
}

interface TransientBeam {
  obj: THREE.Object3D;
  life: number;
  maxLife: number;
}

interface TurretEntity {
  ownerId: string;
  team: 'blue' | 'red' | 'boss';
  mesh: THREE.Group;
  pos: THREE.Vector3;
  velY: number;
  life: number;
  fireTimer: number;
}

interface HazardTrap {
  ownerId: string;
  team: 'blue' | 'red' | 'boss';
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  life: number;
}

interface ParticleBurst {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface DebrisChunk {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface ScorchMark {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMatchEnd: (result: MatchResult, abilitiesUsed: number) => void;
  onLocalStateSend?: (payload: {
    x: number;
    y: number;
    z: number;
    rotY: number;
    hp: number;
    shield: number;
    alive: boolean;
    crouching?: boolean;
    invisible?: boolean;
    skillActive?: boolean;
    skillShieldHp?: number;
  }) => void;
  onLocalFireSend?: (payload: {
    origin: [number, number, number];
    dir: [number, number, number];
    kind: string;
    damage: number;
  }) => void;
  onLocalSkillSend?: (classId: RobotClassId) => void;
  onLocalHitReport?: (payload: {
    attackerId: string;
    targetId: string;
    damage: number;
    isHeadshot: boolean;
    weapon: string;
    kind?: string;
  }) => void;
}

export interface MatchLaunchConfig {
  mode: GameModeId;
  map: MapId;
  playerClass: RobotClassId;
  playerName: string;
  customization: RobotCustomization;
  difficulty: AIDifficulty;
  destructibleParts: boolean;
  quality: 'low' | 'medium' | 'high';
  controls?: ControlsConfig;
  isMultiplayer: boolean;
  isHostClient?: boolean;
  fillWithBots?: boolean;
  remotePlayers?: MultiplayerPlayer[];
  localPlayerId?: string;
  localTeam?: 'blue' | 'red';
  brCount?: 50 | 100;
  tdmDurationMinutes?: 5 | 7 | 10;
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _vecD = new THREE.Vector3();
const _vecE = new THREE.Vector3();

export class ArenaGameEngine {
  private container: HTMLElement;
  private config: MatchLaunchConfig;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private disposeEnv: () => void;
  private arena: BuiltArena;
  private actors: Map<string, ActorState> = new Map();
  private projectiles: Projectile[] = [];
  private grenadesList: ActiveGrenade[] = [];
  private turrets: TurretEntity[] = [];
  private traps: HazardTrap[] = [];
  private particles: ParticleBurst[] = [];
  private debrisChunks: DebrisChunk[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private scorchMarks: ScorchMark[] = [];
  private beams: TransientBeam[] = [];
  private killFeed: KillFeedItem[] = [];
  private clock = new THREE.Clock();
  private elapsed = 0;
  private frameId = 0;
  private disposed = false;

  // Match state
  private initialDurationSeconds: number;
  private timeRemaining: number;
  private blueScore = 0;
  private redScore = 0;
  private captureProgress = 0;
  private captureOwner: 'blue' | 'red' | 'neutral' = 'neutral';
  private zoneRadius: number;
  private rushCheckpointIdx = 0;
  private abilitiesUsed = 0;
  private objectsDestroyed = 0;
  private isTeamPrepMode = false;
  private startZoneTimer = 5.0;
  private battleStartFlash = 0;
  private startZoneGroup!: THREE.Group;
  private blueSpawnGateGroup: THREE.Group | null = null;
  private redSpawnGateGroup: THREE.Group | null = null;
  private blueZoneCenter = new THREE.Vector3(-22, 0, 0);
  private redZoneCenter = new THREE.Vector3(22, 0, 0);
  private teamSpawnGateRadius = 7.8;
  private statusBanner: string | null = null;
  private statusBannerTimer = 0;
  private crosshairHitTimer = 0;
  private headshotHitTimer = 0;
  private damageFlashTimer = 0;
  private damageDirectionDeg = 0;
  private killAnnouncement: string | null = null;
  private killAnnouncementTimer = 0;
  private eliminatedBy: { killerName: string; weapon: string; isHeadshot: boolean } | null = null;
  private overtimeActivated = false;
  private lastMinuteWarned = false;
  private urgencyPulseTimer = 0;
  private combatFrozen = false;
  private matchOutcome: MatchOutcome | null = null;
  private endCinematicTimer = 0;
  private nearbyGunfireAudioTimer = 0;
  private matchEnded = false;
  private hudEmitAccum = 0;
  private netSendAccum = 0;
  private isRoyaleMode = false;
  private royaleTotal = 100;
  private placementRank: number | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private simFrameIndex = 0;
  private touchDive = false;

  // Input & Camera state
  private controls: ControlsConfig;
  private keys: Record<string, boolean> = {};
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private camYaw = 0;
  private camPitch = 0.24;
  private targetCamYaw = 0;
  private targetCamPitch = 0.24;
  private scopeActive = false;
  private scopeBlend = 0;
  private pointerLockGraceFrames = 0;
  private pitchRecoilOffset = 0;
  private cameraMode: CameraModeId = 'chase';
  private camDistCurrent = 6.2;
  private camHeightCurrent = 2.25;
  private camShoulderCurrent = 0.55;
  private camPosInitialized = false;
  private cameraShake = 0;
  private aimReticleMesh!: THREE.Mesh;
  private aimArrowMesh!: THREE.Mesh;
  private aimGuideLine!: THREE.Line;
  private currentAimPoint = new THREE.Vector3(0, 1.4, -15);
  private currentAimLocked = false;
  private currentAimEnemyLocked = false;
  private pointerLocked = false;
  private touchMove = { x: 0, y: 0 };
  private touchAimDelta = { x: 0, y: 0 };
  private touchFireSteer = { x: 0, y: 0 };
  private touchFire = false;

  // Event handler refs
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onPointerLockChangeBound: () => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onResizeBound: () => void;

  constructor(
    container: HTMLElement,
    config: MatchLaunchConfig,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.config = config;
    this.callbacks = callbacks;
    this.controls = config.controls ?? createDefaultControls();

    const mapCfg = ARENA_MAPS[config.map];
    const modeCfg = GAME_MODES[config.mode];
    const isLargeMap = mapCfg.arenaRadius > 80;
    const teamSpawnX = isLargeMap ? 24 : Math.max(24, mapCfg.arenaRadius - 14);
    this.blueZoneCenter.set(-teamSpawnX, 0, 0);
    this.redZoneCenter.set(teamSpawnX, 0, 0);
    this.isRoyaleMode = config.mode === 'royale';
    this.royaleTotal = config.mode === 'royale' ? (config.brCount ?? 100) : modeCfg.botCount + 1;
    const configuredDuration =
      config.tdmDurationMinutes && (config.mode === '2v2' || config.mode === '4v4')
        ? config.tdmDurationMinutes * 60
        : modeCfg.durationSeconds;
    this.initialDurationSeconds = configuredDuration;
    this.timeRemaining = configuredDuration;
    this.zoneRadius = mapCfg.arenaRadius;
    this.isTeamPrepMode = modeCfg.teamBased && config.mode !== 'training';
    this.startZoneTimer = this.isRoyaleMode ? 0 : this.isTeamPrepMode ? 5.0 : 30.0;

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = createStudioRenderer(container, this.isSoftwareGl, config.quality);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(mapCfg.ambientSky);
    this.scene.fog = new THREE.FogExp2(mapCfg.fogColor, isLargeMap ? 0.0020 : 0.0048);

    this.camera = new THREE.PerspectiveCamera(
      68,
      (container.clientWidth || window.innerWidth) /
        (container.clientHeight || window.innerHeight),
      0.1,
      isLargeMap ? 680 : 340
    );

    this.disposeEnv = applyStudioEnvironment(this.renderer, this.scene);
    this.setupLights(mapCfg.accentColor, mapCfg.sunColor);

    this.arena = buildArena(
      config.map,
      this.renderer.capabilities.getMaxAnisotropy()
    );
    this.scene.add(this.arena.group);

    if (this.arena.blueZoneCenter && this.arena.redZoneCenter) {
      this.blueZoneCenter.copy(this.arena.blueZoneCenter);
      this.redZoneCenter.copy(this.arena.redZoneCenter);
      this.teamSpawnGateRadius = 8.8;
    }

    if (config.mode === 'lastbot' || config.mode === 'royale') {
      this.arena.safeZoneRingMesh.visible = true;
    }
    if (config.mode === 'rush') {
      this.arena.checkpointMeshes.forEach((m, i) => {
        m.visible = i === 0;
      });
    }

    this.spawnActors();
    this.initProjectilePool();
    this.initAimIndicator();
    this.initStartSafeZone();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind controls
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onMouseMoveBound = this.handleMouseMove.bind(this);
    this.onMouseDownBound = this.handleMouseDown.bind(this);
    this.onMouseUpBound = this.handleMouseUp.bind(this);
    this.onWheelBound = this.handleWheel.bind(this);
    this.onPointerLockChangeBound = this.handlePointerLockChange.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => e.preventDefault();
    this.onResizeBound = this.handleResize.bind(this);

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    this.renderer.domElement.addEventListener('wheel', this.onWheelBound, { passive: true });
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenuBound);
    window.addEventListener('resize', this.onResizeBound);

    if (this.isRoyaleMode) {
      this.setBanner(`SKY DROP ROYALE (${this.royaleTotal} ROBOTS) — STEER TO LAND!`, 3.6);
    } else if (this.isTeamPrepMode) {
      soundEngine.playCountdownTick(false);
    } else {
      this.setBanner(`${modeCfg.name} — 30s SAFE CIRCLE ACTIVE`, 3.2);
    }
    this.startLoop();
  }

  private setupLights(accentHex: string, sunHex: string) {
    const hemi = new THREE.HemisphereLight(new THREE.Color(sunHex), 0x1e293b, 0.9);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(new THREE.Color(sunHex), 1.6);
    key.position.set(22, 34, 18);
    if (!this.isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      const d = 48;
      key.shadow.camera.left = -d;
      key.shadow.camera.right = d;
      key.shadow.camera.top = d;
      key.shadow.camera.bottom = -d;
      key.shadow.camera.near = 2;
      key.shadow.camera.far = 115;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.02;
    }
    this.keyLight = key;
    this.scene.add(key);
    this.scene.add(key.target);

    const rim = new THREE.DirectionalLight(new THREE.Color(accentHex), 0.72);
    rim.position.set(-25, 16, -24);
    this.scene.add(rim);
  }

  private areHostile(a: ActorState, b: ActorState): boolean {
    if (a.id === b.id) return false;
    if (!GAME_MODES[this.config.mode].teamBased) return true;
    return a.team !== b.team;
  }

  private isProjectileHostile(
    ownerId: string,
    ownerTeam: 'blue' | 'red' | 'boss',
    target: ActorState
  ): boolean {
    if (!GAME_MODES[this.config.mode].teamBased) {
      return target.id !== ownerId;
    }
    return target.team !== ownerTeam;
  }

  private getRoyaleSkySpawn(index: number, total: number): THREE.Vector3 {
    const maxDropR = Math.max(24, ARENA_MAPS[this.config.map].arenaRadius * 0.84);
    const goldenAngle = 2.39996323;
    const frac = (index + 0.5) / Math.max(1, total);
    const rad = Math.sqrt(frac) * maxDropR;
    const angle = index * goldenAngle;
    const altitude = 86 + (index % 7) * 5;
    return new THREE.Vector3(Math.cos(angle) * rad, altitude, Math.sin(angle) * rad);
  }

  private createEnemyHealthBar(team: 'blue' | 'red' | 'boss'): {
    group: THREE.Group;
    fill: THREE.Mesh;
  } {
    const group = new THREE.Group();
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 0.2),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    group.add(bg);

    const color = team === 'blue' ? 0x38bdf8 : team === 'boss' ? 0xf97316 : 0xef4444;
    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.62, 0.13),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    );
    fill.position.z = 0.01;
    group.add(fill);
    group.position.y = team === 'boss' ? 5.6 : 2.75;
    return { group, fill };
  }

  private getTeamSquadSpawn(team: 'blue' | 'red', idx: number): THREE.Vector3 {
    const list = team === 'blue' ? this.arena.blueSpawns : this.arena.redSpawns;
    if (list.length > 0 && (this.arena.blueZoneCenter || !this.isTeamPrepMode)) {
      return list[idx % list.length].clone();
    }
    // Free Fire TDM side-by-side squad V-formation inside team spawn barrier
    const offsetsZ = [-4.2, -1.4, 1.4, 4.2];
    const z = offsetsZ[idx % offsetsZ.length];
    const staggerX = idx % 2 === 0 ? 1.6 : -0.8;
    if (team === 'blue') {
      return new THREE.Vector3(this.blueZoneCenter.x - staggerX, 0, z);
    }
    return new THREE.Vector3(this.redZoneCenter.x + staggerX, 0, -z);
  }

  private hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    const dist = from.distanceTo(to);
    if (dist < 1.5) return true;
    const steps = Math.max(3, Math.ceil(dist / 1.8));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = THREE.MathUtils.lerp(from.x, to.x, t);
      const sy = THREE.MathUtils.lerp(from.y, to.y, t);
      const sz = THREE.MathUtils.lerp(from.z, to.z, t);
      for (const c of this.arena.colliders) {
        if (c.destroyed) continue;
        if (c.topY - (c.bottomY ?? 0) < 0.85) continue;
        if (
          sx >= c.minX &&
          sx <= c.maxX &&
          sz >= c.minZ &&
          sz <= c.maxZ &&
          sy >= (c.bottomY ?? 0) &&
          sy <= c.topY
        ) {
          return false;
        }
      }
    }
    return true;
  }

  private selectSafeTeamSpawn(team: 'blue' | 'red', excludeActorId?: string): THREE.Vector3 {
    const baseList = team === 'blue' ? this.arena.blueSpawns : this.arena.redSpawns;
    const candidates =
      baseList.length > 0
        ? baseList
        : [0, 1, 2, 3].map((idx) => this.getTeamSquadSpawn(team, idx));

    let bestSpawn = candidates[0].clone();
    let bestScore = -Infinity;

    for (const cand of candidates) {
      let minEnemyDist = 140;
      let visibleByEnemy = false;
      const candEye = new THREE.Vector3(cand.x, cand.y + 1.35, cand.z);

      for (const other of this.actors.values()) {
        if (!other.alive || other.id === excludeActorId) continue;
        if (GAME_MODES[this.config.mode].teamBased && other.team === team) continue;
        const d = Math.hypot(other.pos.x - cand.x, other.pos.z - cand.z);
        if (d < minEnemyDist) {
          minEnemyDist = d;
        }
        if (d < 46) {
          const enemyEye = new THREE.Vector3(other.pos.x, other.pos.y + 1.4, other.pos.z);
          if (this.hasLineOfSight(enemyEye, candEye)) {
            visibleByEnemy = true;
          }
        }
      }

      const score = minEnemyDist - (visibleByEnemy ? 36 : 0) + Math.random() * 2.2;
      if (score > bestScore) {
        bestScore = score;
        bestSpawn = cand.clone();
      }
    }

    return bestSpawn;
  }

  private spawnActors() {
    const modeCfg = GAME_MODES[this.config.mode];
    const localId = this.config.localPlayerId || 'local_player';
    const localTeam = this.config.localTeam || 'blue';

    let blueIdx = 0;
    let redIdx = 0;
    let royaleSpawnIdx = 0;

    // 1. Spawn local player
    const playerSpawn = this.isRoyaleMode
      ? this.getRoyaleSkySpawn(royaleSpawnIdx++, this.royaleTotal)
      : localTeam === 'blue'
      ? this.getTeamSquadSpawn('blue', blueIdx++)
      : this.getTeamSquadSpawn('red', redIdx++);
    this.createActor({
      id: localId,
      name: this.config.playerName,
      isPlayer: true,
      isHumanRemote: false,
      isBoss: false,
      classId: this.config.playerClass,
      team: localTeam,
      customization: this.config.customization,
      spawnPos: playerSpawn,
      archetype: 'attacker',
      skyDropping: this.isRoyaleMode,
    });

    // Face opposing side / arena center directly
    this.camYaw = Math.atan2(playerSpawn.x, playerSpawn.z);
    this.targetCamYaw = this.camYaw;
    this.targetCamPitch = this.camPitch;

    // 2. Spawn remote human players (if multiplayer)
    const remoteHumans = (this.config.remotePlayers || []).filter(
      (p) => p.id !== localId
    );

    for (const rp of remoteHumans) {
      const sp = this.isRoyaleMode
        ? this.getRoyaleSkySpawn(royaleSpawnIdx++, this.royaleTotal)
        : rp.team === 'blue'
        ? this.getTeamSquadSpawn('blue', blueIdx++)
        : this.getTeamSquadSpawn('red', redIdx++);
      this.createActor({
        id: rp.id,
        name: rp.name,
        isPlayer: false,
        isHumanRemote: true,
        isBoss: false,
        classId: rp.robotClass,
        team: rp.team,
        customization: rp.customization,
        spawnPos: sp,
        archetype: 'attacker',
        skyDropping: this.isRoyaleMode,
        lightweight: this.isRoyaleMode,
      });
    }

    // 3. Spawn Boss for Boss Hunt
    if (this.config.mode === 'bosshunt') {
      this.createBossActor(new THREE.Vector3(0, 0, 14));
    }

    // 4. Spawn AI bots (offline or explicitly enabled bot backfill in multiplayer)
    const botClasses: RobotClassId[] = ['shadow', 'titan', 'blaze', 'medic'];
    const archetypes: AIArchetype[] = [
      'attacker',
      'defender',
      'flanker',
      'support',
    ];
    const royalePaints: RobotCustomization['paint'][] = [
      'classic_white',
      'titanium_silver',
      'obsidian_stealth',
      'solar_gold',
      'cobalt_blue',
      'crimson_strike',
    ];

    const totalBotsNeeded = this.isRoyaleMode
      ? this.config.isMultiplayer && this.config.fillWithBots === false
        ? 0
        : Math.max(0, this.royaleTotal - 1 - remoteHumans.length)
      : this.config.isMultiplayer
      ? this.config.fillWithBots === false
        ? 0
        : Math.max(0, modeCfg.botCount - remoteHumans.length)
      : modeCfg.botCount;

    const blueCallsigns = ['Aarav', 'Vikram', 'Rohan', 'Kabir'];
    const redCallsigns = ['Vex', 'Kael', 'Nyx', 'Drago'];
    let blueBotCount = 0;
    let redBotCount = 0;

    for (let i = 0; i < totalBotsNeeded; i++) {
      let team: 'blue' | 'red' = 'red';
      if (this.config.mode === 'bosshunt' || this.config.mode === 'training') {
        team = this.config.mode === 'bosshunt' ? 'blue' : 'red';
      } else if (modeCfg.teamBased) {
        const blueTarget = modeCfg.playersPerTeam;
        const currentBlue = Array.from(this.actors.values()).filter(
          (a) => a.team === 'blue'
        ).length;
        team = currentBlue < blueTarget ? 'blue' : 'red';
      } else {
        team = 'red';
      }

      const sp = this.isRoyaleMode
        ? this.getRoyaleSkySpawn(royaleSpawnIdx++, this.royaleTotal)
        : team === 'blue'
        ? this.getTeamSquadSpawn('blue', blueIdx++)
        : this.getTeamSquadSpawn('red', redIdx++);
      const cls = botClasses[(i + 1) % botClasses.length];
      const arch = archetypes[i % archetypes.length];
      const callsign = this.isRoyaleMode
        ? `Bot-${String(i + 1).padStart(2, '0')} ${redCallsigns[i % redCallsigns.length]}`
        : team === 'blue'
        ? blueCallsigns[blueBotCount++ % blueCallsigns.length]
        : redCallsigns[redBotCount++ % redCallsigns.length];

      this.createActor({
        id: `bot_${i}`,
        name: callsign,
        isPlayer: false,
        isHumanRemote: false,
        isBoss: false,
        classId: cls,
        team,
        customization: {
          crest:
            cls === 'titan'
              ? 'crest_titan'
              : cls === 'shadow'
              ? 'crest_shadow'
              : cls === 'medic'
              ? 'crest_medic'
              : 'crest_blaze',
          eyeColor: team === 'blue' ? '#00E5FF' : '#FF6B00',
          paint: this.isRoyaleMode
            ? royalePaints[i % royalePaints.length]
            : team === 'blue'
            ? 'cobalt_blue'
            : 'classic_white',
          boosterColor: team === 'blue' ? '#06B6D4' : '#F97316',
          weaponSkin: 'carbon_orange',
          selectedEmote: 'spin_cheer',
        },
        spawnPos: sp,
        archetype: arch,
        skyDropping: this.isRoyaleMode,
        lightweight: this.isRoyaleMode,
      });
    }
  }

  private createActor(opts: {
    id: string;
    name: string;
    isPlayer: boolean;
    isHumanRemote: boolean;
    isBoss: boolean;
    classId: RobotClassId;
    team: 'blue' | 'red';
    customization: RobotCustomization;
    spawnPos: THREE.Vector3;
    archetype: AIArchetype;
    skyDropping?: boolean;
    lightweight?: boolean;
  }) {
    const cls = ROBOT_CLASSES[opts.classId];
    const pri = PRIMARY_WEAPON_PROFILES[opts.classId];
    const sec = SECONDARY_SIDEARMS[opts.classId];
    const teamColor = opts.team === 'blue' ? '#38BDF8' : '#EF4444';
    const rig = buildRobotRig(
      opts.classId,
      opts.customization,
      teamColor,
      this.isSoftwareGl,
      Boolean(opts.lightweight)
    );
    rig.root.position.copy(opts.spawnPos);

    let hpBarGroup: THREE.Group | undefined;
    let hpFillMesh: THREE.Mesh | undefined;
    if (!opts.isPlayer) {
      const bar = this.createEnemyHealthBar(opts.team);
      hpBarGroup = bar.group;
      hpFillMesh = bar.fill;
      rig.root.add(hpBarGroup);
    }

    this.scene.add(rig.root);

    this.actors.set(opts.id, {
      id: opts.id,
      name: opts.name,
      isPlayer: opts.isPlayer,
      isHumanRemote: opts.isHumanRemote,
      isBoss: false,
      classId: opts.classId,
      team: opts.team,
      rig,
      hp: cls.maxHp,
      maxHp: cls.maxHp,
      shield: cls.maxShield,
      maxShield: cls.maxShield,
      energy: 100,
      maxEnergy: 100,
      ultCharge: this.config.mode === 'training' ? 100 : 0,
      ultActive: false,
      ultTimer: 0,
      pos: opts.spawnPos.clone(),
      vel: new THREE.Vector3(),
      rotY: Math.atan2(opts.spawnPos.x, opts.spawnPos.z),
      turnRate: 0,
      grounded: !opts.skyDropping,
      skyDropping: Boolean(opts.skyDropping),
      alive: true,
      respawnTimer: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      headshots: 0,
      damageDealt: 0,
      shotsFired: 0,
      shotsHit: 0,
      weaponSlot: 'primary',
      primaryAmmo: pri.magSize,
      primaryReserve: pri.reserveMax,
      secondaryAmmo: sec.magSize,
      secondaryReserve: sec.reserveMax,
      reloading: false,
      reloadTimer: 0,
      reloadDuration: pri.reloadTime,
      grenades: 2,
      grenadeCooldown: 0,
      isSprinting: false,
      isCrouching: false,
      recoilBloom: 0,
      spawnProtectionTimer: 0,
      footstepTimer: 0,
      recentAttackers: new Map(),
      multiKillCount: 0,
      multiKillTimer: 0,
      fireCooldown: 0,
      secondaryCooldown: 0,
      abilityCooldown: 0,
      skillActiveTimer: 0,
      skillMaxDuration: cls.abilityDuration,
      skillShieldHp: 0,
      skillMaxShieldHp: 0,
      skillAnimTimer: 0,
      fireTrailTimer: 0,
      healingAuraPerTarget: new Map(),
      dashCharges: cls.dashCharges,
      dashCooldown: 0,
      dashActiveTimer: 0,
      recoilLeft: 0,
      recoilRight: 0,
      hitFlash: 0,
      invisibleTimer: 0,
      shieldDomeTimer: 0,
      empSlowTimer: 0,
      freezeTimer: 0,
      activePowerUp: null,
      activePowerUpTimer: 0,
      overchargeShots: 0,
      emoteTimer: 0,
      happyTimer: 0,
      parts: {
        leftArmDamaged: false,
        rightArmDamaged: false,
        boosterDamaged: false,
        armorBroken: false,
      },
      archetype: opts.archetype,
      aiStrafeDir: Math.random() > 0.5 ? 1 : -1,
      aiDecisionTimer: 0.2,
      aiTargetId: null,
      lastAttackerId: null,
      suspensionCompress: 0,
      prevVelY: 0,
      tireDustTimer: 0,
      hpBarGroup,
      hpFillMesh,
    });
  }

  private createBossActor(spawnPos: THREE.Vector3) {
    const rig = buildBossRig(this.isSoftwareGl);
    rig.root.position.copy(spawnPos);
    const bar = this.createEnemyHealthBar('boss');
    rig.root.add(bar.group);
    this.scene.add(rig.root);

    this.actors.set('boss_omega', {
      id: 'boss_omega',
      name: 'OMEGA CORE [BOSS]',
      isPlayer: false,
      isHumanRemote: false,
      isBoss: true,
      classId: 'titan',
      team: 'boss',
      rig,
      hp: 1800,
      maxHp: 1800,
      shield: 400,
      maxShield: 400,
      energy: 100,
      maxEnergy: 100,
      ultCharge: 0,
      ultActive: false,
      ultTimer: 0,
      pos: spawnPos.clone(),
      vel: new THREE.Vector3(),
      rotY: Math.PI,
      turnRate: 0,
      grounded: true,
      skyDropping: false,
      alive: true,
      respawnTimer: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      headshots: 0,
      damageDealt: 0,
      shotsFired: 0,
      shotsHit: 0,
      weaponSlot: 'primary',
      primaryAmmo: 99,
      primaryReserve: 999,
      secondaryAmmo: 20,
      secondaryReserve: 999,
      reloading: false,
      reloadTimer: 0,
      reloadDuration: 1.5,
      grenades: 0,
      grenadeCooldown: 0,
      isSprinting: false,
      isCrouching: false,
      recoilBloom: 0,
      spawnProtectionTimer: 0,
      footstepTimer: 0,
      recentAttackers: new Map(),
      multiKillCount: 0,
      multiKillTimer: 0,
      fireCooldown: 0,
      secondaryCooldown: 0,
      abilityCooldown: 0,
      skillActiveTimer: 0,
      skillMaxDuration: 6,
      skillShieldHp: 0,
      skillMaxShieldHp: 0,
      skillAnimTimer: 0,
      fireTrailTimer: 0,
      healingAuraPerTarget: new Map(),
      dashCharges: 1,
      dashCooldown: 0,
      dashActiveTimer: 0,
      recoilLeft: 0,
      recoilRight: 0,
      hitFlash: 0,
      invisibleTimer: 0,
      shieldDomeTimer: 0,
      empSlowTimer: 0,
      freezeTimer: 0,
      activePowerUp: null,
      activePowerUpTimer: 0,
      overchargeShots: 0,
      emoteTimer: 0,
      happyTimer: 0,
      parts: {
        leftArmDamaged: false,
        rightArmDamaged: false,
        boosterDamaged: false,
        armorBroken: false,
      },
      archetype: 'attacker',
      aiStrafeDir: 1,
      aiDecisionTimer: 0.2,
      aiTargetId: null,
      lastAttackerId: null,
      suspensionCompress: 0,
      prevVelY: 0,
      tireDustTimer: 0,
      hpBarGroup: bar.group,
      hpFillMesh: bar.fill,
    });
  }

  private initProjectilePool() {
    const geo = new THREE.SphereGeometry(0.2, 8, 8);
    const poolSize = this.isRoyaleMode ? 190 : 90;
    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.projectiles.push({
        active: false,
        ownerId: '',
        ownerTeam: 'blue',
        mesh,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        damage: 10,
        life: 0,
        radius: 0.3,
        kind: 'plasma',
        piercing: false,
      });
    }
  }

  private spawnProjectile(opts: {
    ownerId: string;
    ownerTeam: 'blue' | 'red' | 'boss';
    origin: THREE.Vector3;
    dir: THREE.Vector3;
    speed: number;
    damage: number;
    kind: Projectile['kind'];
    color: number;
    scale?: number;
    life?: number;
    piercing?: boolean;
    weaponLabel?: string;
  }) {
    const p = this.projectiles.find((item) => !item.active);
    if (!p) return;
    p.active = true;
    p.ownerId = opts.ownerId;
    p.ownerTeam = opts.ownerTeam;
    p.pos.copy(opts.origin);
    p.vel.copy(opts.dir).normalize().multiplyScalar(opts.speed);
    p.damage = opts.damage;
    p.life = opts.life ?? 1.4;
    p.radius = (opts.scale ?? 1) * 0.35;
    p.kind = opts.kind;
    p.piercing = !!opts.piercing;
    p.weaponLabel = opts.weaponLabel;

    p.mesh.position.copy(p.pos);
    const s = opts.scale ?? 1;
    if (opts.kind === 'rail') {
      p.mesh.scale.set(s * 0.65, s * 0.65, s * 5.2);
    } else if (opts.kind === 'blade') {
      p.mesh.scale.set(s * 2.3, s * 0.24, s * 1.9);
    } else if (opts.kind === 'slash') {
      p.mesh.scale.set(s * 3.2, s * 0.28, s * 1.7);
    } else if (opts.kind === 'heavy' || opts.kind === 'concussion') {
      p.mesh.scale.set(s * 1.45, s * 1.45, s * 1.45);
    } else if (opts.kind === 'rocket') {
      p.mesh.scale.set(s * 0.95, s * 0.95, s * 2.35);
    } else if (opts.kind === 'electric') {
      p.mesh.scale.set(s * 1.1, s * 1.1, s * 1.85);
    } else if (opts.kind === 'rivet') {
      p.mesh.scale.set(s * 0.8, s * 0.8, s * 1.9);
    } else {
      p.mesh.scale.set(s * 0.9, s * 0.9, s * 2.1);
    }
    p.mesh.lookAt(p.pos.clone().add(opts.dir));
    (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(opts.color);
    p.mesh.visible = true;
  }

  private spawnLaserBeam(
    start: THREE.Vector3,
    end: THREE.Vector3,
    colorHex: number,
    radius = 0.08,
    duration = 0.2
  ) {
    const dir = end.clone().sub(start);
    const len = Math.max(0.2, dir.length());
    const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.scene.add(mesh);
    this.beams.push({ obj: mesh, life: duration, maxLife: duration });
  }

  private spawnLightningArc(
    start: THREE.Vector3,
    end: THREE.Vector3,
    colorHex = 0x22d3ee,
    duration = 0.24
  ) {
    const segments = 6;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const p = new THREE.Vector3().lerpVectors(start, end, t);
      if (i > 0 && i < segments) {
        p.x += (Math.random() - 0.5) * 1.1;
        p.y += (Math.random() - 0.5) * 0.85;
        p.z += (Math.random() - 0.5) * 1.1;
      }
      pts.push(p);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.98,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.beams.push({ obj: line, life: duration, maxLife: duration });
  }

  private traceBeamEnd(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxRange: number,
    shooterId: string,
    shooterTeam: 'blue' | 'red' | 'boss'
  ): THREE.Vector3 {
    const norm = dir.clone().normalize();
    let bestT = maxRange;
    for (const actor of this.actors.values()) {
      if (!actor.alive || !this.isProjectileHostile(shooterId, shooterTeam, actor)) continue;
      const center = actor.pos.clone().add(new THREE.Vector3(0, actor.isBoss ? 2.6 : 1.1, 0));
      const proj = center.sub(origin).dot(norm);
      if (proj > 0.5 && proj < bestT) {
        const closest = origin.clone().addScaledVector(norm, proj);
        if (closest.distanceTo(actor.pos.clone().add(new THREE.Vector3(0, actor.isBoss ? 2.6 : 1.1, 0))) < 1.3) {
          bestT = proj;
        }
      }
    }
    return origin.clone().addScaledVector(norm, bestT);
  }

  private spawnExplosion(pos: THREE.Vector3, colorHex: number, count = 12, speed = 11) {
    if (this.isRoyaleMode && pos.distanceTo(this.camera.position) > 72) return;
    const geo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 140) break;
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        Math.random() * 1.4 + 0.3,
        (Math.random() - 0.5) * 2
      )
        .normalize()
        .multiplyScalar(speed * (0.5 + Math.random() * 0.7));
      this.particles.push({ mesh, vel, life: 0.48, maxLife: 0.48 });
    }
  }

  private spawnTireDust(pos: THREE.Vector3, count = 3, speed = 2.6, colorHex = 0xcbd5e1) {
    if (this.isRoyaleMode && pos.distanceTo(this.camera.position) > 52) return;
    const geo = new THREE.BoxGeometry(0.22, 0.16, 0.22);
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 140) break;
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.55,
        pos.y + 0.16,
        pos.z + (Math.random() - 0.5) * 0.55
      );
      this.scene.add(mesh);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * speed,
        0.9 + Math.random() * 1.4,
        (Math.random() - 0.5) * speed
      );
      this.particles.push({ mesh, vel, life: 0.36, maxLife: 0.36 });
    }
  }

  private spawnDebris(pos: THREE.Vector3, colorHex: number, count = 8, speed = 11) {
    if (this.isRoyaleMode && pos.distanceTo(this.camera.position) > 72) return;
    const chunkGeos = [
      new THREE.BoxGeometry(0.38, 0.24, 0.34),
      new THREE.TetrahedronGeometry(0.28, 0),
    ];
    for (let i = 0; i < count; i++) {
      if (this.debrisChunks.length > 90) break;
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        metalness: 0.55,
        roughness: 0.35,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(chunkGeos[i % chunkGeos.length], mat);
      mesh.position.copy(pos).add(
        new THREE.Vector3((Math.random() - 0.5) * 0.8, Math.random() * 0.6, (Math.random() - 0.5) * 0.8)
      );
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.scene.add(mesh);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 2.2,
        Math.random() * 1.4 + 0.55,
        (Math.random() - 0.5) * 2.2
      )
        .normalize()
        .multiplyScalar(speed * (0.55 + Math.random() * 0.65));
      const rotVel = new THREE.Vector3(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      this.debrisChunks.push({ mesh, vel, rotVel, life: 1.45, maxLife: 1.45 });
    }
  }

  private spawnShockwave(pos: THREE.Vector3, colorHex: number, maxScale = 6) {
    if (this.isRoyaleMode && pos.distanceTo(this.camera.position) > 72) return;
    const geo = new THREE.RingGeometry(0.55, 0.95, 28);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, Math.max(0.14, pos.y * 0.25), pos.z);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, life: 0.42, maxLife: 0.42, maxScale });
  }

  private spawnScorchMark(pos: THREE.Vector3, radius = 2.6, tint = 0x111827) {
    if (this.isRoyaleMode && pos.distanceTo(this.camera.position) > 72) return;
    if (this.scorchMarks.length > 26) {
      const oldest = this.scorchMarks.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        oldest.mesh.geometry.dispose();
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }
    const geo = new THREE.CircleGeometry(radius, 20);
    const mat = new THREE.MeshBasicMaterial({
      color: tint,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    const groundY = this.arena ? this.arena.groundHeightAt(pos.x, pos.z) : 0;
    mesh.position.set(pos.x, groundY + 0.04, pos.z);
    this.scene.add(mesh);
    this.scorchMarks.push({ mesh, life: 9.0, maxLife: 9.0 });
  }

  private addCameraShake(amount: number, originPos?: THREE.Vector3) {
    const player = this.getPlayer();
    if (!player) return;
    let factor = 1;
    if (originPos) {
      const dist = player.pos.distanceTo(originPos);
      factor = Math.max(0, 1 - dist / 34);
    }
    this.cameraShake = Math.min(0.68, Math.max(this.cameraShake, amount * factor));
  }

  private damageNearbyProps(origin: THREE.Vector3, radius: number, dmg: number, ownerId: string) {
    for (const c of this.arena.colliders) {
      if (c.destroyed || !c.destructible) continue;
      const cx = (c.minX + c.maxX) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      if (Math.hypot(cx - origin.x, cz - origin.z) <= radius) {
        this.handleColliderHit(c, dmg, ownerId);
      }
    }
  }

  private initAimIndicator() {
    const reticleGeo = new THREE.SphereGeometry(0.22, 12, 12);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    this.aimReticleMesh = new THREE.Mesh(reticleGeo, reticleMat);
    this.aimReticleMesh.renderOrder = 10;
    this.scene.add(this.aimReticleMesh);

    const arrowGeo = new THREE.ConeGeometry(0.3, 0.78, 8);
    const arrowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    });
    this.aimArrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
    this.aimArrowMesh.renderOrder = 11;
    this.scene.add(this.aimArrowMesh);

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(0, 0, -10),
    ]);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.aimGuideLine = new THREE.Line(lineGeo, lineMat);
    this.scene.add(this.aimGuideLine);
  }

  private createZoneGateMesh(ringColor: number, wallColor: number, radius: number, height: number): THREE.Group {
    const group = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(radius - 0.3, radius + 0.2, 52);
    const ringMat = new THREE.MeshBasicMaterial({
      color: ringColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const groundRing = new THREE.Mesh(ringGeo, ringMat);
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.08;

    const wallGeo = new THREE.CylinderGeometry(radius, radius, height, 44, 1, true);
    const wallMat = new THREE.MeshBasicMaterial({
      color: wallColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    const wallMesh = new THREE.Mesh(wallGeo, wallMat);
    wallMesh.position.y = height * 0.5;

    const haloGeo = new THREE.TorusGeometry(radius, 0.1, 8, 52);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.8,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.rotation.x = Math.PI / 2;
    haloMesh.position.y = height - 0.08;

    const lowerTrimGeo = new THREE.TorusGeometry(radius, 0.07, 8, 52);
    const lowerTrimMat = new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.72,
    });
    const lowerTrim = new THREE.Mesh(lowerTrimGeo, lowerTrimMat);
    lowerTrim.rotation.x = Math.PI / 2;
    lowerTrim.position.y = 0.28;

    group.add(groundRing, wallMesh, haloMesh, lowerTrim);
    return group;
  }

  private initStartSafeZone() {
    this.startZoneGroup = this.createZoneGateMesh(0x22d3ee, 0x38bdf8, 7.0, 2.2);
    const player = this.getPlayer();
    if (player) {
      this.startZoneGroup.position.set(player.pos.x, 0, player.pos.z);
    }
    this.startZoneGroup.visible = !this.isTeamPrepMode;
    this.scene.add(this.startZoneGroup);

    if (this.isTeamPrepMode) {
      this.blueSpawnGateGroup = this.createZoneGateMesh(0x22d3ee, 0x38bdf8, this.teamSpawnGateRadius, 3.4);
      this.blueSpawnGateGroup.position.copy(this.blueZoneCenter);
      this.scene.add(this.blueSpawnGateGroup);

      this.redSpawnGateGroup = this.createZoneGateMesh(0xef4444, 0xf87171, this.teamSpawnGateRadius, 3.4);
      this.redSpawnGateGroup.position.copy(this.redZoneCenter);
      this.scene.add(this.redSpawnGateGroup);
    }
  }

  private triggerSpawnGateOpen(bannerText: string) {
    this.startZoneTimer = 0;
    this.battleStartFlash = 2.2;
    if (this.startZoneGroup) this.startZoneGroup.visible = false;

    if (this.isTeamPrepMode) {
      // Keep subtle perimeter markers around protected spawn zones throughout TDM
      for (const gate of [this.blueSpawnGateGroup, this.redSpawnGateGroup]) {
        if (!gate) continue;
        gate.visible = true;
        gate.scale.set(1, 0.55, 1);
        gate.children.forEach((child, idx) => {
          const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
          if (mat) {
            mat.opacity = idx === 1 ? 0.08 : 0.42;
          }
        });
      }
      for (const actor of this.actors.values()) {
        if (actor.alive && !actor.isBoss) {
          actor.spawnProtectionTimer = Math.max(actor.spawnProtectionTimer, 2.0);
        }
      }
      this.spawnShockwave(this.blueZoneCenter, 0x22d3ee, 11.5);
      this.spawnShockwave(this.redZoneCenter, 0xef4444, 11.5);
      this.spawnExplosion(this.blueZoneCenter.clone().add(new THREE.Vector3(0, 1.4, 0)), 0x22d3ee, 18, 12);
      this.spawnExplosion(this.redZoneCenter.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xef4444, 18, 12);
      soundEngine.playBattleStart();
    } else {
      if (this.blueSpawnGateGroup) this.blueSpawnGateGroup.visible = false;
      if (this.redSpawnGateGroup) this.redSpawnGateGroup.visible = false;
      const player = this.getPlayer();
      if (player) {
        player.spawnProtectionTimer = Math.max(player.spawnProtectionTimer, 2.0);
        this.spawnShockwave(player.pos, 0x22d3ee, 8.5);
      }
      soundEngine.playDash();
    }
    this.addCameraShake(0.28);
    this.setBanner(bannerText, 2.4);
    this.emitHud();
  }

  public endStartZoneEarly() {
    if (this.isTeamPrepMode || this.startZoneTimer <= 0) return;
    this.triggerSpawnGateOpen('SAFE CIRCLE CLOSED — FULL BATTLE ENGAGED!');
  }

  public cycleCameraMode(): CameraModeId {
    const order: CameraModeId[] = ['chase', 'shoulder', 'tactical'];
    const idx = order.indexOf(this.cameraMode);
    const next = order[(idx + 1) % order.length];
    this.setCameraMode(next);
    return next;
  }

  public setCameraMode(mode: CameraModeId) {
    this.cameraMode = mode;
    const labels: Record<CameraModeId, string> = {
      chase: 'CAMERA 1/3: TACTICAL CHASE',
      shoulder: 'CAMERA 2/3: OVER-SHOULDER AIM',
      tactical: 'CAMERA 3/3: WIDE AERIAL VIEW',
    };
    soundEngine.playUiClick();
    this.setBanner(labels[mode], 1.6);
  }

  public toggleScope(): boolean {
    const player = this.getPlayer();
    if (!player || !player.alive || player.skyDropping || this.matchEnded || this.combatFrozen) {
      this.scopeActive = false;
      return false;
    }
    this.scopeActive = !this.scopeActive;
    soundEngine.playUiClick();
    return this.scopeActive;
  }

  public setScoped(active: boolean) {
    const player = this.getPlayer();
    if (!player || !player.alive || player.skyDropping || this.matchEnded || this.combatFrozen) {
      this.scopeActive = false;
      return;
    }
    this.scopeActive = active;
  }

  private getPlayer(): ActorState | undefined {
    return this.actors.get(this.config.localPlayerId || 'local_player');
  }

  private isCombatLockedForCountdown(): boolean {
    return this.combatFrozen || this.matchEnded || (this.isTeamPrepMode && this.startZoneTimer > 0);
  }

  public setControlsConfig(controls: ControlsConfig) {
    this.controls = controls;
  }

  // Public touch/UI control hooks for mobile & Android support
  public setTouchMove(x: number, y: number) {
    this.touchMove.x = x;
    this.touchMove.y = y;
  }

  public addTouchAim(dx: number, dy: number) {
    this.touchAimDelta.x += dx;
    this.touchAimDelta.y += dy;
  }

  public setTouchFireSteer(x: number, y: number) {
    this.touchFireSteer.x = x;
    this.touchFireSteer.y = y;
  }

  public setTouchFire(firing: boolean) {
    this.touchFire = firing;
  }

  public setTouchDive(diving: boolean) {
    this.touchDive = diving;
  }

  public triggerTouchAction(
    action:
      | 'jump'
      | 'dash'
      | 'ability'
      | 'secondary'
      | 'ult'
      | 'emote'
      | 'reload'
      | 'swap'
      | 'grenade'
      | 'crouch'
  ) {
    const player = this.getPlayer();
    if (!player || !player.alive || this.isCombatLockedForCountdown()) return;
    if (action === 'jump') this.performJump(player);
    if (action === 'dash') this.performDash(player);
    if (action === 'ability') this.performAbility(player);
    if (action === 'secondary') this.performSecondary(player);
    if (action === 'ult') this.performUltimate(player);
    if (action === 'emote') player.emoteTimer = 1.6;
    if (action === 'reload') this.startReload(player);
    if (action === 'swap') this.switchWeaponSlot(player);
    if (action === 'grenade') this.throwGrenade(player);
    if (action === 'crouch') {
      player.isCrouching = !player.isCrouching;
      soundEngine.playUiClick();
    }
  }

  public applyRemotePlayerState(
    id: string,
    state: {
      x: number;
      y: number;
      z: number;
      rotY: number;
      hp: number;
      shield: number;
      alive: boolean;
      crouching?: boolean;
      invisible?: boolean;
      skillActive?: boolean;
      skillShieldHp?: number;
    }
  ) {
    const actor = this.actors.get(id);
    if (!actor || actor.isPlayer) return;
    actor.pos.set(state.x, state.y, state.z);
    actor.rotY = state.rotY;
    actor.hp = state.hp;
    actor.shield = state.shield;
    actor.alive = state.alive;
    if (typeof state.crouching === 'boolean') {
      actor.isCrouching = state.crouching;
    }
    if (typeof state.invisible === 'boolean') {
      actor.invisibleTimer = state.invisible ? Math.max(actor.invisibleTimer, 0.25) : 0;
    }
    if (typeof state.skillActive === 'boolean') {
      if (state.skillActive && actor.skillActiveTimer <= 0) {
        actor.skillActiveTimer = 0.25;
      } else if (!state.skillActive) {
        actor.skillActiveTimer = 0;
        actor.shieldDomeTimer = 0;
      }
    }
    if (typeof state.skillShieldHp === 'number') {
      actor.skillShieldHp = state.skillShieldHp;
    }
  }

  public applyRemoteSkill(id: string, classId: RobotClassId) {
    const actor = this.actors.get(id);
    if (!actor || actor.isPlayer) return;
    actor.classId = classId;
    this.activateSkillEffects(actor, true);
  }

  public applyRemoteFire(
    ownerId: string,
    payload: { origin: [number, number, number]; dir: [number, number, number]; kind: string; damage: number }
  ) {
    const actor = this.actors.get(ownerId);
    if (!actor || actor.isPlayer) return;
    actor.invisibleTimer = 0;
    if (actor.classId === 'shadow') actor.skillActiveTimer = 0;
    const kind = (payload.kind as Projectile['kind']) || 'plasma';
    const color =
      kind === 'rail'
        ? 0x38bdf8
        : kind === 'electric'
        ? 0x22d3ee
        : kind === 'blade'
        ? 0xa855f7
        : kind === 'rivet'
        ? 0x10b981
        : kind === 'heavy'
        ? 0xf97316
        : actor.team === 'blue'
        ? 0x38bdf8
        : 0xf97316;
    const origin = new THREE.Vector3(...payload.origin);
    const dir = new THREE.Vector3(...payload.dir).normalize();
    this.spawnProjectile({
      ownerId,
      ownerTeam: actor.team,
      origin,
      dir,
      speed: 52,
      damage: payload.damage,
      kind,
      color,
    });
    if (kind === 'rail') {
      const end = this.traceBeamEnd(origin, dir, 65, ownerId, actor.team);
      this.spawnLaserBeam(origin, end, color, 0.065, 0.16);
    } else if (kind === 'electric') {
      this.spawnLightningArc(origin, origin.clone().addScaledVector(dir, 3.2), 0x22d3ee, 0.12);
    }
  }

  private getWeaponSpecs(actor: ActorState) {
    const cls = ROBOT_CLASSES[actor.classId];
    const priProfile = PRIMARY_WEAPON_PROFILES[actor.classId];
    const secProfile = SECONDARY_SIDEARMS[actor.classId];
    if (actor.weaponSlot === 'secondary') {
      return {
        slot: 'secondary' as WeaponSlotId,
        name: secProfile.name,
        damage: secProfile.damage,
        fireRate: secProfile.fireRate,
        speed: secProfile.speed,
        range: secProfile.range,
        magSize: secProfile.magSize,
        reserveMax: secProfile.reserveMax,
        reloadTime: secProfile.reloadTime,
        pellets: secProfile.pellets,
        baseSpreadDeg: secProfile.baseSpreadDeg,
        recoilKick: secProfile.recoilKick,
        kind: secProfile.kind,
        piercing: false,
      };
    }
    return {
      slot: 'primary' as WeaponSlotId,
      name: cls.primaryName,
      damage: cls.primaryDamage,
      fireRate: cls.primaryFireRate,
      speed: cls.primarySpeed,
      range: cls.primaryRange,
      magSize: priProfile.magSize,
      reserveMax: priProfile.reserveMax,
      reloadTime: priProfile.reloadTime,
      pellets: 1,
      baseSpreadDeg: priProfile.baseSpreadDeg,
      recoilKick: priProfile.recoilKick,
      kind: (
        actor.activePowerUp === 'mega_laser'
          ? 'rail'
          : actor.classId === 'titan'
          ? 'heavy'
          : actor.classId === 'shadow'
          ? 'blade'
          : actor.classId === 'medic'
          ? 'rivet'
          : actor.activePowerUp === 'freeze_bomb'
          ? 'freeze'
          : 'plasma'
      ) as Projectile['kind'],
      piercing: actor.activePowerUp === 'mega_laser',
    };
  }

  private getActorSpreadDeg(actor: ActorState): number {
    const spec = this.getWeaponSpecs(actor);
    const speed = Math.hypot(actor.vel.x, actor.vel.z);
    let spread = spec.baseSpreadDeg + Math.min(2.6, speed * 0.14) + actor.recoilBloom;
    if (actor.isSprinting) spread += 1.8;
    if (actor.isCrouching) spread *= 0.65;
    if (actor.isPlayer && this.scopeBlend > 0.01) {
      spread *= 1 - 0.55 * this.scopeBlend;
    }
    return Math.max(0.2, Math.min(10.5, spread));
  }

  private switchWeaponSlot(actor: ActorState, explicit?: WeaponSlotId) {
    if (!actor.alive) return;
    const nextSlot: WeaponSlotId =
      explicit ?? (actor.weaponSlot === 'primary' ? 'secondary' : 'primary');
    if (actor.weaponSlot === nextSlot) return;
    actor.weaponSlot = nextSlot;
    actor.reloading = false;
    actor.reloadTimer = 0;
    actor.fireCooldown = Math.max(actor.fireCooldown, 0.18);
    if (actor.isPlayer) {
      soundEngine.playUiClick();
      const spec = this.getWeaponSpecs(actor);
      this.setBanner(`EQUIPPED: ${spec.name.toUpperCase()}`, 1.1);
    }
  }

  private startReload(actor: ActorState) {
    if (!actor.alive || actor.reloading) return;
    const spec = this.getWeaponSpecs(actor);
    const mag = actor.weaponSlot === 'primary' ? actor.primaryAmmo : actor.secondaryAmmo;
    const reserve = actor.weaponSlot === 'primary' ? actor.primaryReserve : actor.secondaryReserve;
    if (mag >= spec.magSize) return;
    if (reserve <= 0) {
      if (actor.weaponSlot === 'primary') actor.primaryReserve = spec.magSize * 2;
      else actor.secondaryReserve = spec.magSize * 2;
    }
    actor.reloading = true;
    actor.reloadDuration = spec.reloadTime;
    actor.reloadTimer = spec.reloadTime;
    if (actor.isPlayer) {
      soundEngine.playReload();
    }
  }

  private finishReload(actor: ActorState) {
    const spec = this.getWeaponSpecs(actor);
    if (actor.weaponSlot === 'primary') {
      const need = Math.max(0, spec.magSize - actor.primaryAmmo);
      const take = Math.min(need, actor.primaryReserve);
      actor.primaryAmmo += take;
      actor.primaryReserve -= take;
      if (actor.primaryReserve <= 0 && actor.primaryAmmo === 0) {
        actor.primaryAmmo = spec.magSize;
        actor.primaryReserve = spec.magSize * 2;
      }
    } else {
      const need = Math.max(0, spec.magSize - actor.secondaryAmmo);
      const take = Math.min(need, actor.secondaryReserve);
      actor.secondaryAmmo += take;
      actor.secondaryReserve -= take;
      if (actor.secondaryReserve <= 0 && actor.secondaryAmmo === 0) {
        actor.secondaryAmmo = spec.magSize;
        actor.secondaryReserve = spec.magSize * 2;
      }
    }
    actor.reloading = false;
    actor.reloadTimer = 0;
  }

  private throwGrenade(actor: ActorState, explicitDir?: THREE.Vector3) {
    if (!actor.alive || actor.skyDropping || actor.grenades <= 0 || actor.grenadeCooldown > 0) return;
    actor.grenades -= 1;
    actor.grenadeCooldown = 1.4;
    if (actor.invisibleTimer > 0) {
      actor.invisibleTimer = 0;
      if (actor.classId === 'shadow') actor.skillActiveTimer = 0;
    }

    const origin = actor.pos.clone().add(new THREE.Vector3(0, 1.55, 0));
    const throwDir = (
      explicitDir
        ? explicitDir.clone()
        : actor.isPlayer
        ? this.currentAimPoint.clone().sub(origin)
        : new THREE.Vector3(-Math.sin(actor.rotY), 0.2, -Math.cos(actor.rotY))
    ).normalize();

    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 10),
      new THREE.MeshStandardMaterial({
        color: actor.team === 'blue' ? 0x38bdf8 : 0xef4444,
        emissive: 0xf97316,
        emissiveIntensity: 0.9,
        metalness: 0.7,
        roughness: 0.25,
      })
    );
    mesh.position.copy(origin);
    this.scene.add(mesh);

    const vel = throwDir.multiplyScalar(22);
    vel.y = Math.max(5.5, vel.y + 6.4);

    this.grenadesList.push({
      ownerId: actor.id,
      ownerTeam: actor.team,
      mesh,
      pos: origin,
      vel,
      fuse: 1.45,
    });
    if (actor.isPlayer) {
      soundEngine.playGrenadeThrow();
    }
  }

  private handleKeyDown(e: KeyboardEvent) {
    this.keys[e.code] = true;
    const kb = this.controls.keyBindings;
    if (e.code === kb.camera) {
      this.cycleCameraMode();
      return;
    }
    if (e.code === (kb.scope || 'KeyV')) {
      this.toggleScope();
      return;
    }
    const player = this.getPlayer();
    if (!player || !player.alive || this.matchEnded) return;

    if (e.code === 'Digit1') {
      this.switchWeaponSlot(player, 'primary');
      return;
    }
    if (e.code === 'Digit2') {
      this.switchWeaponSlot(player, 'secondary');
      return;
    }
    if (e.code === 'Tab' || e.code === 'KeyX') {
      if (e.code === 'Tab') e.preventDefault();
      this.switchWeaponSlot(player);
      return;
    }
    if (e.code === 'KeyR') {
      this.startReload(player);
      return;
    }

    if (this.isCombatLockedForCountdown()) return;

    if (e.code === kb.jump) {
      this.performJump(player);
    }
    if (
      e.code === (kb.crouch || 'KeyZ') ||
      (e.code === 'ControlLeft' && kb.ability !== 'ControlLeft' && kb.dash !== 'ControlLeft')
    ) {
      player.isCrouching = !player.isCrouching;
      soundEngine.playUiClick();
    }
    if (
      e.code === kb.dash ||
      (kb.dash === 'ShiftLeft' && e.code === 'ShiftRight')
    ) {
      this.performDash(player);
    }
    if (e.code === 'KeyG') this.throwGrenade(player);
    if (e.code === kb.ability) this.performAbility(player);
    if (e.code === kb.ultimate) this.performUltimate(player);
    if (e.code === kb.emote) player.emoteTimer = 1.5;
  }

  private handleKeyUp(e: KeyboardEvent) {
    this.keys[e.code] = false;
  }

  private handleWheel(e: WheelEvent) {
    const player = this.getPlayer();
    if (!player || !player.alive || this.matchEnded) return;
    if (Math.abs(e.deltaY) > 4) {
      this.switchWeaponSlot(player);
    }
  }

  private handleMouseMove(e: MouseEvent) {
    if (this.pointerLocked || this.mouseDownRight || this.mouseDownLeft) {
      if (this.pointerLockGraceFrames > 0) {
        this.pointerLockGraceFrames -= 1;
        return;
      }
      const sens = THREE.MathUtils.clamp(this.controls.mouseSensitivity ?? 0.75, 0.2, 2.0);
      const scopeMult = THREE.MathUtils.lerp(1, this.controls.scopeSensitivity ?? 0.55, this.scopeBlend);
      const ySign = this.controls.invertY ? -1 : 1;
      const rawX = THREE.MathUtils.clamp(e.movementX, -42, 42);
      const rawY = THREE.MathUtils.clamp(e.movementY, -36, 36);
      const curvedX = Math.sign(rawX) * Math.pow(Math.abs(rawX), 1.08);
      const curvedY = Math.sign(rawY) * Math.pow(Math.abs(rawY), 1.06);
      this.targetCamYaw -= curvedX * 0.00145 * sens * scopeMult;
      this.targetCamPitch = THREE.MathUtils.clamp(
        this.targetCamPitch + curvedY * 0.00125 * sens * scopeMult * ySign,
        -0.18,
        0.92
      );
    }
  }

  private handleMouseDown(e: MouseEvent) {
    if (!this.pointerLocked && !this.config.quality) return;
    if (!this.pointerLocked && e.button === 0) {
      this.renderer.domElement.requestPointerLock?.();
    }
    if (e.button === 0) this.mouseDownLeft = true;
    if (e.button === 1) {
      e.preventDefault();
      this.toggleScope();
    }
    if (e.button === 2) {
      this.mouseDownRight = true;
      const p = this.getPlayer();
      if (p && p.alive && !this.isCombatLockedForCountdown()) this.performSecondary(p);
    }
  }

  private handleMouseUp(e: MouseEvent) {
    if (e.button === 0) this.mouseDownLeft = false;
    if (e.button === 2) this.mouseDownRight = false;
  }

  private handlePointerLockChange() {
    const locked = document.pointerLockElement === this.renderer.domElement;
    if (locked && !this.pointerLocked) {
      this.pointerLockGraceFrames = 2;
    }
    this.pointerLocked = locked;
  }

  private handleResize() {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private performJump(actor: ActorState) {
    if (this.isCombatLockedForCountdown() || actor.skyDropping) return;
    const terrainY = this.arena ? this.arena.groundHeightAt(actor.pos.x, actor.pos.z) : 0;
    if (actor.grounded || actor.pos.y - terrainY < 2.2) {
      actor.isCrouching = false;
      actor.vel.y = this.config.map === 'space_station' ? 11.5 : 10.5;
      actor.grounded = false;
    }
  }

  private performDash(actor: ActorState) {
    if (this.isCombatLockedForCountdown() || actor.skyDropping) return;
    if (actor.dashCharges <= 0 || actor.parts.boosterDamaged) return;
    const cls = ROBOT_CLASSES[actor.classId];
    actor.isCrouching = false;
    actor.dashCharges -= 1;
    if (actor.dashCooldown <= 0) actor.dashCooldown = cls.dashCooldown;
    actor.dashActiveTimer = 0.22;

    const fwdX = -Math.sin(actor.rotY);
    const fwdZ = -Math.cos(actor.rotY);
    actor.vel.x = fwdX * 32;
    actor.vel.z = fwdZ * 32;

    const dashColor =
      actor.classId === 'titan'
        ? 0x38bdf8
        : actor.classId === 'shadow'
        ? 0xa855f7
        : actor.classId === 'medic'
        ? 0x10b981
        : 0xf97316;

    if (actor.isPlayer) soundEngine.playDash(actor.classId);
    this.spawnExplosion(actor.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), dashColor, 8, 9);
    this.spawnShockwave(actor.pos, dashColor, 2.8);
  }

  private performPrimaryFire(actor: ActorState, aimDir: THREE.Vector3) {
    if (this.isCombatLockedForCountdown() || actor.skyDropping) return;
    if (!actor.alive || actor.fireCooldown > 0 || actor.freezeTimer > 0 || actor.reloading) return;
    if (this.config.destructibleParts && actor.parts.leftArmDamaged && actor.parts.rightArmDamaged) {
      return;
    }

    const spec = this.getWeaponSpecs(actor);
    const currentMag = actor.weaponSlot === 'primary' ? actor.primaryAmmo : actor.secondaryAmmo;
    if (currentMag <= 0) {
      this.startReload(actor);
      return;
    }

    if (actor.weaponSlot === 'primary') actor.primaryAmmo -= 1;
    else actor.secondaryAmmo -= 1;

    const isOverdrive = actor.ultActive || actor.activePowerUp === 'mega_laser';
    const fireRateMult =
      (actor.ultActive ? 1.55 : 1) * (actor.activePowerUp === 'mega_laser' ? 1.4 : 1);
    actor.fireCooldown = 1 / (spec.fireRate * fireRateMult);

    // Firing immediately cancels Shadow's Invisibility
    if (actor.invisibleTimer > 0) {
      actor.invisibleTimer = 0;
      if (actor.classId === 'shadow') {
        actor.skillActiveTimer = 0;
        if (actor.isPlayer) {
          this.setBanner('INVISIBILITY CANCELED — WEAPON FIRED', 1.2);
        }
      }
    }

    const leftActive = !(this.config.destructibleParts && actor.parts.leftArmDamaged);
    const rightActive = !(this.config.destructibleParts && actor.parts.rightArmDamaged);

    let dmg = spec.damage * (actor.activePowerUp === 'double_damage' ? 2 : 1);
    if (actor.overchargeShots > 0 && actor.weaponSlot === 'primary') {
      dmg *= 1.35;
      actor.overchargeShots -= 1;
    }
    if (isOverdrive) dmg *= 1.25;

    const kind = spec.kind;
    const color =
      kind === 'rail'
        ? actor.ultActive || actor.overchargeShots > 0
          ? 0xfacc15
          : 0x38bdf8
        : kind === 'heavy'
        ? 0xf97316
        : kind === 'electric'
        ? 0x22d3ee
        : kind === 'blade'
        ? 0xa855f7
        : kind === 'rivet'
        ? 0x10b981
        : kind === 'freeze'
        ? 0x67e8f9
        : actor.team === 'blue'
        ? 0x38bdf8
        : 0xf97316;

    const spreadRad = THREE.MathUtils.degToRad(this.getActorSpreadDeg(actor));
    const scopeRecoilFactor = actor.isPlayer ? 1 - 0.5 * this.scopeBlend : 1;
    actor.recoilBloom = Math.min(4.8, actor.recoilBloom + spec.recoilKick * 38 * scopeRecoilFactor);
    if (actor.isPlayer) {
      this.pitchRecoilOffset = Math.min(
        0.14,
        this.pitchRecoilOffset + spec.recoilKick * scopeRecoilFactor
      );
    }

    const fireFromArm = (armSide: -1 | 1, yawOffset = 0) => {
      if (armSide === -1) actor.recoilLeft = 1;
      else actor.recoilRight = 1;

      const muzzleWorld = new THREE.Vector3();
      (armSide === -1 ? actor.rig.leftMuzzlePos : actor.rig.rightMuzzlePos).getWorldPosition(
        muzzleWorld
      );
      if (muzzleWorld.lengthSq() < 0.01) {
        muzzleWorld.copy(actor.pos).add(new THREE.Vector3(0, 1.1, 0));
      }

      const shotDir = (
        actor.isPlayer ? this.currentAimPoint.clone().sub(muzzleWorld).normalize() : aimDir.clone()
      );
      if (yawOffset !== 0) {
        shotDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), yawOffset).normalize();
      }
      if (spreadRad > 0.001) {
        shotDir.x += (Math.random() - 0.5) * spreadRad;
        shotDir.y += (Math.random() - 0.5) * spreadRad * 0.72;
        shotDir.z += (Math.random() - 0.5) * spreadRad;
        shotDir.normalize();
      }

      actor.shotsFired += 1;

      this.spawnProjectile({
        ownerId: actor.id,
        ownerTeam: actor.team,
        origin: muzzleWorld,
        dir: shotDir,
        speed: spec.speed,
        damage: dmg,
        kind,
        color,
        scale: actor.classId === 'titan' || actor.isBoss ? 1.45 : actor.weaponSlot === 'secondary' ? 0.85 : 1.0,
        life: spec.range / spec.speed,
        piercing: spec.piercing,
        weaponLabel: spec.name,
      });

      this.spawnExplosion(muzzleWorld, color, kind === 'heavy' ? 6 : 3, 6);
      if (kind === 'rail') {
        const beamEnd = this.traceBeamEnd(muzzleWorld, shotDir, spec.range * 0.85, actor.id, actor.team);
        this.spawnLaserBeam(
          muzzleWorld,
          beamEnd,
          color,
          actor.ultActive ? 0.16 : 0.065,
          actor.ultActive ? 0.28 : 0.16
        );
      } else if (kind === 'electric') {
        const arcEnd = muzzleWorld.clone().addScaledVector(shotDir, 3.2);
        this.spawnLightningArc(muzzleWorld, arcEnd, 0x22d3ee, 0.12);
      }

      return { muzzleWorld, shotDir };
    };

    let primaryMuzzle: { muzzleWorld: THREE.Vector3; shotDir: THREE.Vector3 };
    if (spec.pellets > 1) {
      const side: -1 | 1 = leftActive && (!rightActive || Math.random() > 0.5) ? -1 : 1;
      primaryMuzzle = fireFromArm(side, -0.07);
      for (let p = 1; p < spec.pellets; p++) {
        const fan = -0.07 + (0.14 * p) / Math.max(1, spec.pellets - 1);
        fireFromArm(side, fan);
      }
    } else if (actor.weaponSlot === 'primary' && actor.classId === 'blaze' && actor.ultActive && leftActive && rightActive) {
      primaryMuzzle = fireFromArm(-1, 0);
      fireFromArm(1, 0);
    } else if (actor.weaponSlot === 'primary' && actor.classId === 'shadow' && actor.ultActive) {
      const side = leftActive && (!rightActive || Math.random() > 0.5) ? -1 : 1;
      primaryMuzzle = fireFromArm(side, 0);
      fireFromArm(side, -0.09);
      fireFromArm(side, 0.09);
    } else {
      const side: -1 | 1 = leftActive && (!rightActive || Math.random() > 0.5) ? -1 : 1;
      primaryMuzzle = fireFromArm(side, 0);
    }

    const remainingAfterShot =
      actor.weaponSlot === 'primary' ? actor.primaryAmmo : actor.secondaryAmmo;
    if (remainingAfterShot <= 0) {
      this.startReload(actor);
    }

    if (actor.isPlayer) {
      soundEngine.playShot(kind as ShotSoundKind);
      if (this.config.isMultiplayer && this.callbacks.onLocalFireSend) {
        this.callbacks.onLocalFireSend({
          origin: [
            primaryMuzzle.muzzleWorld.x,
            primaryMuzzle.muzzleWorld.y,
            primaryMuzzle.muzzleWorld.z,
          ],
          dir: [primaryMuzzle.shotDir.x, primaryMuzzle.shotDir.y, primaryMuzzle.shotDir.z],
          kind,
          damage: dmg,
        });
      }
    } else if (this.nearbyGunfireAudioTimer <= 0) {
      const localPlayer = this.getPlayer();
      if (localPlayer && actor.pos.distanceTo(localPlayer.pos) < 24) {
        this.nearbyGunfireAudioTimer = 0.24;
        soundEngine.playShot(kind as ShotSoundKind);
      }
    }
  }

  private performSecondary(actor: ActorState) {
    if (!actor.alive || actor.skyDropping || actor.secondaryCooldown > 0 || this.isCombatLockedForCountdown()) return;
    const cls = ROBOT_CLASSES[actor.classId];
    actor.secondaryCooldown = cls.secondaryCooldown;

    if (actor.invisibleTimer > 0) {
      actor.invisibleTimer = 0;
      if (actor.classId === 'shadow') actor.skillActiveTimer = 0;
    }

    const origin = actor.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
    const aimDir = actor.isPlayer
      ? this.currentAimPoint.clone().sub(origin).normalize()
      : new THREE.Vector3(-Math.sin(actor.rotY), 0, -Math.cos(actor.rotY)).normalize();

    if (actor.classId === 'medic') {
      const turretGroup = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.55, 0.45, 12),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 })
      );
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.85 })
      );
      head.position.y = 0.45;
      turretGroup.add(base, head);
      const tPos = actor.pos.clone().addScaledVector(aimDir, 2.2);
      tPos.y = this.arena.groundHeightAt(tPos.x, tPos.z) + 0.85;
      turretGroup.position.copy(tPos);
      this.scene.add(turretGroup);
      this.turrets.push({
        ownerId: actor.id,
        team: actor.team,
        mesh: turretGroup,
        pos: tPos,
        velY: 0,
        life: 14,
        fireTimer: 0.4,
      });
      this.spawnShockwave(tPos, 0x10b981, 3.2);
      this.spawnExplosion(tPos.clone().add(new THREE.Vector3(0, 0.5, 0)), 0x10b981, 10, 7);
      if (actor.isPlayer) soundEngine.playAbility('turret_deploy');
    } else if (actor.classId === 'blaze') {
      for (const offset of [-0.08, 0, 0.08]) {
        const dir = aimDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), offset).normalize();
        this.spawnProjectile({
          ownerId: actor.id,
          ownerTeam: actor.team,
          origin,
          dir,
          speed: cls.primarySpeed * 1.15,
          damage: cls.secondaryDamage * 0.48,
          kind: 'rocket',
          color: 0xfb923c,
          scale: 1.3,
          life: 1.35,
        });
      }
      this.spawnExplosion(origin, 0xf97316, 8, 8);
      if (actor.isPlayer) soundEngine.playShot('rocket');
    } else if (actor.classId === 'titan') {
      this.spawnProjectile({
        ownerId: actor.id,
        ownerTeam: actor.team,
        origin,
        dir: aimDir,
        speed: cls.primarySpeed * 1.05,
        damage: cls.secondaryDamage,
        kind: 'concussion',
        color: 0xfacc15,
        scale: 1.75,
        life: 1.5,
      });
      this.spawnShockwave(actor.pos, 0x38bdf8, 3.5);
      this.spawnExplosion(origin, 0xfacc15, 10, 9);
      if (actor.isPlayer) soundEngine.playAbility('concussion');
    } else {
      // Shadow: Phantom Slash crescent cleave
      this.spawnProjectile({
        ownerId: actor.id,
        ownerTeam: actor.team,
        origin,
        dir: aimDir,
        speed: cls.primarySpeed * 1.1,
        damage: cls.secondaryDamage,
        kind: 'slash',
        color: 0xa855f7,
        scale: 1.6,
        life: 0.95,
        piercing: true,
      });
      this.spawnShockwave(actor.pos, 0xa855f7, 3.2);
      this.spawnExplosion(origin, 0xc084fc, 10, 9);
      if (actor.isPlayer) soundEngine.playShot('slash');
    }
  }

  private activateSkillEffects(actor: ActorState, isRemoteSync = false) {
    const cls = ROBOT_CLASSES[actor.classId];
    actor.skillMaxDuration = cls.abilityDuration;
    actor.skillActiveTimer = cls.abilityDuration;
    actor.skillAnimTimer = 0.65;

    const localPlayer = this.getPlayer();
    const shouldPlayAudio =
      actor.isPlayer || (!!localPlayer && actor.pos.distanceTo(localPlayer.pos) < 28);

    if (actor.classId === 'shadow') {
      // SHADOW — Invisibility: 5s duration, 35s cooldown, canceled immediately on weapon fire
      actor.invisibleTimer = 5.0;
      this.spawnShockwave(actor.pos, 0xa855f7, 4.2);
      this.spawnExplosion(actor.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xc084fc, 14, 10);
      if (shouldPlayAudio) soundEngine.playAbility('invisibility');
      if (actor.isPlayer) this.setBanner('INVISIBILITY ACTIVE (5s) — FIRING CANCELS CLOAK', 2.0);
    } else if (actor.classId === 'titan') {
      // TITAN — Energy Shield: Blue barrier absorbing up to 150 HP for 6s or until broken, 40s cooldown
      actor.skillShieldHp = 150;
      actor.skillMaxShieldHp = 150;
      actor.shieldDomeTimer = 6.0;
      this.spawnShockwave(actor.pos, 0x38bdf8, 6.2);
      this.spawnExplosion(actor.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), 0x38bdf8, 16, 11);
      if (shouldPlayAudio) soundEngine.playAbility('energy_shield');
      if (actor.isPlayer) this.setBanner('ENERGY SHIELD DEPLOYED (150 HP · 6s)', 2.0);
    } else if (actor.classId === 'blaze') {
      // BLAZE — Speed Boost: +40% movement speed for 7s with fire trail, shooting enabled, 30s cooldown
      actor.fireTrailTimer = 0;
      this.spawnShockwave(actor.pos, 0xf97316, 4.8);
      this.spawnShockwave(actor.pos, 0xfacc15, 3.4);
      this.spawnExplosion(actor.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 0xf97316, 14, 12);
      if (shouldPlayAudio) soundEngine.playAbility('speed_boost');
      if (actor.isPlayer) this.setBanner('SPEED BOOST +40% ACTIVE (7s)', 2.0);
    } else {
      // MEDIC — Healing Aura: 15 HP/s for 5s (max 75 HP) in 5m radius around Medic, 40s cooldown
      actor.healingAuraPerTarget.clear();
      this.spawnShockwave(actor.pos, 0x10b981, 5.2);
      this.spawnExplosion(actor.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x34d399, 14, 10);
      if (shouldPlayAudio) soundEngine.playAbility('healing_aura');
      if (actor.isPlayer) this.setBanner('HEALING AURA ACTIVE (15 HP/s · 5m · 5s)', 2.0);
    }

    if (!isRemoteSync && actor.isPlayer && this.config.isMultiplayer && this.callbacks.onLocalSkillSend) {
      this.callbacks.onLocalSkillSend(actor.classId);
    }
  }

  private performAbility(actor: ActorState) {
    if (this.isCombatLockedForCountdown() || this.combatFrozen || this.matchEnded) return;
    if (!actor.alive || actor.skyDropping || actor.abilityCooldown > 0 || actor.skillActiveTimer > 0) return;
    const cls = ROBOT_CLASSES[actor.classId];
    actor.abilityCooldown = cls.abilityCooldown;
    if (actor.isPlayer) this.abilitiesUsed += 1;
    this.activateSkillEffects(actor, false);
  }

  private performUltimate(actor: ActorState) {
    if (this.isCombatLockedForCountdown() || this.combatFrozen || this.matchEnded) return;
    if (!actor.alive || actor.skyDropping || actor.ultCharge < 100 || actor.ultActive) return;
    const cls = ROBOT_CLASSES[actor.classId];
    actor.ultCharge = 0;
    actor.ultActive = true;
    actor.ultTimer = cls.ultimateDuration;
    actor.ultPulseTimer = 0.6;
    if (actor.isPlayer) {
      this.abilitiesUsed += 1;
      soundEngine.playUltimate(actor.classId);
      this.setBanner(`ULTIMATE: ${cls.ultimateName.toUpperCase()}`, 2.2);
    }

    const center = actor.pos.clone().add(new THREE.Vector3(0, 1.5, 0));
    if (actor.classId === 'blaze') {
      actor.dashCharges = cls.dashCharges;
      this.spawnShockwave(actor.pos, 0xf97316, 7.5);
      this.spawnShockwave(actor.pos, 0xfacc15, 5.2);
      this.spawnExplosion(center, 0xf97316, 18, 15);
    } else if (actor.classId === 'titan') {
      this.applyRadialAoE(actor, 11, 70, true, false);
      this.spawnShockwave(actor.pos, 0x38bdf8, 11.5);
      this.spawnExplosion(center, 0x38bdf8, 24, 16);
    } else if (actor.classId === 'shadow') {
      actor.dashCharges = cls.dashCharges;
      this.spawnShockwave(actor.pos, 0xa855f7, 7.5);
      this.spawnShockwave(actor.pos, 0xc084fc, 5.5);
      this.spawnExplosion(center, 0xa855f7, 18, 14);
    } else {
      actor.hp = actor.maxHp;
      actor.shield = actor.maxShield + 60;
      for (const ally of this.actors.values()) {
        if (
          GAME_MODES[this.config.mode].teamBased &&
          ally.team === actor.team &&
          ally.alive &&
          ally.id !== actor.id &&
          ally.pos.distanceTo(actor.pos) < 13
        ) {
          ally.hp = Math.min(ally.maxHp, ally.hp + 55);
          ally.shield = Math.min(ally.maxShield + 40, ally.shield + 40);
          this.spawnLaserBeam(
            center,
            ally.pos.clone().add(new THREE.Vector3(0, 1.3, 0)),
            0x10b981,
            0.12,
            0.4
          );
        }
      }
      this.spawnShockwave(actor.pos, 0x10b981, 12.0);
      this.spawnExplosion(center, 0x10b981, 20, 14);
    }
  }

  private applyRadialAoE(
    source: ActorState,
    radius: number,
    damage: number,
    knockback: boolean,
    empSlow = false
  ) {
    for (const target of this.actors.values()) {
      if (!target.alive || !this.areHostile(source, target)) continue;
      const dist = target.pos.distanceTo(source.pos);
      if (dist <= radius) {
        this.damageActor(target, damage, source, empSlow ? 'EMP Shock' : 'Shockwave');
        if (empSlow) {
          target.empSlowTimer = 2.6;
          target.shield = Math.max(0, target.shield - 35);
        }
        if (knockback && dist > 0.1) {
          const push = target.pos.clone().sub(source.pos).setY(0).normalize().multiplyScalar(19);
          push.y = 4.2;
          target.vel.add(push);
        }
      }
    }
    this.damageNearbyProps(source.pos, radius, Math.max(45, damage * 1.35), source.id);
    this.addCameraShake(Math.min(0.45, damage * 0.007), source.pos);
  }

  private damageActor(
    victim: ActorState,
    rawAmount: number,
    attacker: ActorState | null,
    weaponLabel: string,
    hitKind?: ShotSoundKind,
    isHeadshot = false
  ) {
    if (!victim.alive || this.combatFrozen || this.matchEnded) return;

    // Starting Spawn Barrier / Safe Circle / Post-respawn Spawn Protection
    if (
      (this.isTeamPrepMode && this.startZoneTimer > 0) ||
      (victim.isPlayer && this.startZoneTimer > 0) ||
      victim.spawnProtectionTimer > 0
    ) {
      this.spawnShockwave(victim.pos, victim.team === 'red' ? 0xef4444 : 0x22d3ee, 2.6);
      return;
    }

    // Protected Team Base check: enemies cannot damage defenders inside their protected spawn zone
    if (this.isTeamPrepMode && !victim.isBoss) {
      const ownZone = victim.team === 'blue' ? this.blueZoneCenter : this.redZoneCenter;
      if (Math.hypot(victim.pos.x - ownZone.x, victim.pos.z - ownZone.z) < this.teamSpawnGateRadius - 0.35) {
        this.spawnShockwave(victim.pos, victim.team === 'blue' ? 0x22d3ee : 0xef4444, 2.4);
        return;
      }
    }

    const aiScale =
      attacker &&
      !attacker.isPlayer &&
      !attacker.isHumanRemote &&
      !attacker.isBoss &&
      (this.config.difficulty === 'easy' || this.config.difficulty === 'normal')
        ? 0.78
        : 1.0;

    const cls = ROBOT_CLASSES[victim.classId];
    const armorMult = victim.parts.armorBroken ? 0 : cls.armorReduction;

    // Server-authoritative multiplayer hit reporting
    if (this.config.isMultiplayer && this.callbacks.onLocalHitReport) {
      const isControlledByThisClient =
        attacker &&
        (attacker.isPlayer || (!attacker.isHumanRemote && (this.config.isHostClient ?? true)));
      if (isControlledByThisClient && attacker) {
        const reportDmg = Math.max(1, Math.round(rawAmount * aiScale * (1 - armorMult)));
        this.callbacks.onLocalHitReport({
          attackerId: attacker.id,
          targetId: victim.id,
          damage: reportDmg,
          isHeadshot,
          weapon: weaponLabel,
          kind: hitKind,
        });
        if (attacker.isPlayer) {
          this.crosshairHitTimer = 0.16;
          if (isHeadshot) {
            this.headshotHitTimer = 0.28;
            soundEngine.playHeadshot();
          } else {
            soundEngine.playHit(rawAmount > 40, hitKind);
          }
        }
      }
      victim.hitFlash = 0.16;
      return;
    }

    let dmg = rawAmount * aiScale * (1 - armorMult);

    // Titan's Energy Shield (150 HP blue barrier) absorbs incoming damage first
    if (victim.classId === 'titan' && victim.skillActiveTimer > 0 && victim.skillShieldHp > 0) {
      const shieldAbsorbed = Math.min(victim.skillShieldHp, dmg);
      victim.skillShieldHp -= shieldAbsorbed;
      dmg -= shieldAbsorbed;
      this.spawnExplosion(victim.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), 0x38bdf8, 5, 7);
      if (victim.skillShieldHp <= 0) {
        victim.skillShieldHp = 0;
        victim.skillActiveTimer = 0;
        victim.shieldDomeTimer = 0;
        this.spawnShockwave(victim.pos, 0x38bdf8, 5.4);
        if (victim.isPlayer) {
          this.setBanner('ENERGY SHIELD DESTROYED!', 1.5);
        }
      }
    }

    if (victim.shield > 0 && dmg > 0) {
      const absorbed = Math.min(victim.shield, dmg);
      victim.shield -= absorbed;
      dmg -= absorbed;
    }
    victim.hp = Math.max(0, victim.hp - dmg);
    victim.hitFlash = 0.18;
    victim.lastDamageTime = this.elapsed;

    if (attacker && attacker.id !== victim.id) {
      victim.lastAttackerId = attacker.id;
      victim.recentAttackers.set(attacker.id, this.elapsed);
      attacker.damageDealt += rawAmount;
      attacker.ultCharge = Math.min(100, attacker.ultCharge + rawAmount * 0.48);
      if (attacker.isPlayer) {
        this.crosshairHitTimer = 0.16;
        if (isHeadshot) {
          this.headshotHitTimer = 0.28;
          soundEngine.playHeadshot();
        } else {
          soundEngine.playHit(rawAmount > 40, hitKind);
        }
      }
    }

    if (victim.isPlayer && rawAmount >= 3) {
      this.damageFlashTimer = 0.52;
      if (attacker) {
        const dx = attacker.pos.x - victim.pos.x;
        const dz = attacker.pos.z - victim.pos.z;
        const worldAngle = Math.atan2(-dx, -dz);
        let rel = ((worldAngle - this.camYaw) * 180) / Math.PI;
        while (rel > 180) rel -= 360;
        while (rel < -180) rel += 360;
        this.damageDirectionDeg = rel;
      } else {
        this.damageDirectionDeg = 0;
      }
      if (rawAmount >= 14) {
        this.addCameraShake(Math.min(0.28, rawAmount * 0.005));
      }
    }

    // Flying spark / armor fragments on heavy hits
    if (victim.hp > 0 && rawAmount >= 22) {
      const hitPos = victim.pos.clone().add(new THREE.Vector3(0, 1.3, 0));
      this.spawnDebris(hitPos, victim.team === 'blue' ? 0x38bdf8 : 0xf97316, 2, 8);
    }

    // Optional Destructible Parts mechanic
    if (this.config.destructibleParts && victim.hp > 0 && Math.random() < 0.24) {
      const roll = Math.random();
      if (roll < 0.3 && !victim.parts.leftArmDamaged) {
        victim.parts.leftArmDamaged = true;
        if (victim.isPlayer) this.setBanner('LEFT WEAPON ARM DAMAGED — VISIT REPAIR PAD', 2.2);
      } else if (roll < 0.6 && !victim.parts.rightArmDamaged) {
        victim.parts.rightArmDamaged = true;
        if (victim.isPlayer) this.setBanner('RIGHT WEAPON ARM DAMAGED — VISIT REPAIR PAD', 2.2);
      } else if (roll < 0.85 && !victim.parts.boosterDamaged) {
        victim.parts.boosterDamaged = true;
        if (victim.isPlayer) this.setBanner('BOOSTERS DAMAGED — SPEED REDUCED', 2.2);
      } else if (!victim.parts.armorBroken) {
        victim.parts.armorBroken = true;
      }
    }

    if (victim.hp <= 0) {
      this.handleElimination(victim, attacker, weaponLabel, isHeadshot);
    }
  }

  private handleElimination(
    victim: ActorState,
    killer: ActorState | null,
    weaponLabel: string,
    isHeadshot = false
  ) {
    if (!victim.alive) return;
    victim.alive = false;
    victim.isCrouching = false;
    victim.deaths += 1;
    victim.reloading = false;
    victim.reloadTimer = 0;
    victim.respawnTimer =
      this.config.mode === 'lastbot' || this.config.mode === 'royale' ? 999 : 3.0;

    // Award Assists to allies who damaged victim within last 8 seconds
    for (const [attackerId, hitTime] of victim.recentAttackers.entries()) {
      if (attackerId === killer?.id || this.elapsed - hitTime > 8.0) continue;
      const assister = this.actors.get(attackerId);
      if (assister && this.areHostile(assister, victim)) {
        assister.assists += 1;
      }
    }
    victim.recentAttackers.clear();

    if (victim.isPlayer) {
      this.eliminatedBy = {
        killerName: killer ? killer.name : 'Arena Hazard',
        weapon: weaponLabel,
        isHeadshot,
      };
    }

    const deathPos = victim.pos.clone().add(new THREE.Vector3(0, 1.3, 0));
    const accentHex = new THREE.Color(ROBOT_CLASSES[victim.classId].accentColor).getHex();
    this.spawnExplosion(deathPos, 0xf97316, victim.isBoss ? 40 : 30, 17);
    this.spawnDebris(deathPos, accentHex, victim.isBoss ? 24 : 16, 16);
    this.spawnDebris(deathPos, 0x64748b, victim.isBoss ? 12 : 8, 14);
    this.spawnShockwave(victim.pos, victim.team === 'blue' ? 0x38bdf8 : 0xf97316, victim.isBoss ? 14 : 8.5);
    this.spawnShockwave(victim.pos, 0xfacc15, victim.isBoss ? 10 : 5.4);
    this.spawnScorchMark(victim.pos, victim.isBoss ? 4.8 : 3.0, 0x0f172a);
    this.addCameraShake(victim.isBoss ? 0.65 : 0.45, victim.pos);
    soundEngine.playExplosion();

    // Robot death blast pushes nearby bots and shatters nearby cover!
    const blastRad = victim.isBoss ? 11 : 6.8;
    for (const other of this.actors.values()) {
      if (!other.alive || other.id === victim.id) continue;
      const d = other.pos.distanceTo(victim.pos);
      if (d < blastRad && d > 0.1) {
        const push = other.pos.clone().sub(victim.pos).setY(0).normalize().multiplyScalar(17);
        push.y = 5.5;
        other.vel.add(push);
      }
    }
    this.damageNearbyProps(victim.pos, blastRad, 110, killer?.id || victim.id);

    if (killer && killer.id !== victim.id) {
      killer.kills += 1;
      killer.happyTimer = 1.8;
      if (isHeadshot) killer.headshots += 1;

      if (this.elapsed - killer.multiKillTimer <= 5.5) {
        killer.multiKillCount += 1;
      } else {
        killer.multiKillCount = 1;
      }
      killer.multiKillTimer = this.elapsed;

      if (killer.isPlayer) {
        // Kill sustain heals the player slightly on elimination
        killer.hp = Math.min(killer.maxHp, killer.hp + 50);
        killer.shield = Math.min(killer.maxShield, killer.shield + 35);
        this.spawnExplosion(killer.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), 0x22c55e, 10, 7);

        if (killer.multiKillCount === 2) {
          this.setKillAnnouncement('DOUBLE KILL!', 2.4);
        } else if (killer.multiKillCount === 3) {
          this.setKillAnnouncement('TRIPLE KILL!', 2.6);
        } else if (killer.multiKillCount >= 4) {
          this.setKillAnnouncement(`MULTI KILL x${killer.multiKillCount}!`, 2.8);
        } else if (isHeadshot) {
          this.setKillAnnouncement('HEADSHOT ELIMINATION!', 2.0);
        }
      } else if (killer.multiKillCount >= 3) {
        this.setKillAnnouncement(`${killer.name.toUpperCase()} ON A RAMPAGE!`, 2.2);
      }

      const modeCfg = GAME_MODES[this.config.mode];
      if (modeCfg.teamBased) {
        if (killer.team === 'blue') this.blueScore += 1;
        else if (killer.team === 'red') this.redScore += 1;

        const scoreNow = killer.team === 'blue' ? this.blueScore : this.redScore;
        const teamLabel = killer.team === 'blue' ? 'BLUE TEAM' : 'RED TEAM';
        if (scoreNow === modeCfg.scoreToWin - 3) {
          this.setBanner(`${teamLabel} AT MATCH POINT! (${scoreNow}/${modeCfg.scoreToWin})`, 2.5);
          soundEngine.playUrgencyPulse();
        } else if (scoreNow > 0 && scoreNow % 10 === 0 && scoreNow < modeCfg.scoreToWin) {
          this.setBanner(`${teamLabel} REACHES ${scoreNow} KILLS!`, 2.0);
        }
      }
    }

    this.killFeed.unshift({
      id: `${Date.now()}_${Math.random()}`,
      killer: killer ? killer.name : 'Arena Hazard',
      victim: victim.name,
      weapon: weaponLabel,
      killerTeam: killer ? killer.team : 'red',
      victimTeam: victim.team,
      isHeadshot,
      timestamp: this.elapsed,
    });
    if (this.killFeed.length > 5) this.killFeed.pop();

    // Check mode win conditions
    if (victim.isBoss) {
      this.startMatchEndCinematic('victory');
      return;
    }

    const modeCfg = GAME_MODES[this.config.mode];
    if (
      (this.config.mode === '1v1' ||
        this.config.mode === '2v2' ||
        this.config.mode === '4v4') &&
      (this.blueScore >= modeCfg.scoreToWin || this.redScore >= modeCfg.scoreToWin)
    ) {
      const localTeam = this.config.localTeam || 'blue';
      const won =
        localTeam === 'blue'
          ? this.blueScore >= modeCfg.scoreToWin
          : this.redScore >= modeCfg.scoreToWin;
      this.startMatchEndCinematic(won ? 'victory' : 'defeat');
    } else if (this.config.mode === 'ffa') {
      const top = Array.from(this.actors.values()).find(
        (a) => a.kills >= modeCfg.scoreToWin
      );
      if (top) this.startMatchEndCinematic(top.isPlayer ? 'victory' : 'defeat');
    } else if (this.config.mode === 'royale') {
      const aliveNow = Array.from(this.actors.values()).filter((a) => a.alive);
      if (victim.isPlayer) {
        this.placementRank = aliveNow.length + 1;
        this.startMatchEndCinematic('defeat');
      } else if (aliveNow.length === 1) {
        const winner = aliveNow[0];
        this.placementRank = winner.isPlayer ? 1 : 2;
        this.startMatchEndCinematic(winner.isPlayer ? 'victory' : 'defeat');
      } else if (aliveNow.length === 10 || aliveNow.length === 5 || aliveNow.length === 2) {
        this.setBanner(`ONLY ${aliveNow.length} ROBOTS LEFT STANDING!`, 2.2);
      }
    }
  }

  private setKillAnnouncement(text: string, duration = 2.2) {
    this.killAnnouncement = text;
    this.killAnnouncementTimer = duration;
  }

  private setBanner(text: string, duration = 2.0) {
    this.statusBanner = text;
    this.statusBannerTimer = duration;
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.clock.getDelta());
      this.elapsed += dt;
      this.stepSimulation(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        scheduleAfterDraw(this.renderer, tick, (id) => {
          this.frameId = id;
        });
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      scheduleAfterDraw(this.renderer, tick, (id) => {
        this.frameId = id;
      });
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private stepSimulation(dt: number) {
    this.simFrameIndex += 1;
    const focusActor = this.getPlayer();
    this.arena.update(this.elapsed, dt, focusActor?.pos);

    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= dt;
      if (this.statusBannerTimer <= 0) this.statusBanner = null;
    }
    if (this.killAnnouncementTimer > 0) {
      this.killAnnouncementTimer -= dt;
      if (this.killAnnouncementTimer <= 0) this.killAnnouncement = null;
    }
    if (this.crosshairHitTimer > 0) {
      this.crosshairHitTimer = Math.max(0, this.crosshairHitTimer - dt);
    }
    if (this.headshotHitTimer > 0) {
      this.headshotHitTimer = Math.max(0, this.headshotHitTimer - dt);
    }
    if (this.damageFlashTimer > 0) {
      this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
    }
    if (this.nearbyGunfireAudioTimer > 0) {
      this.nearbyGunfireAudioTimer = Math.max(0, this.nearbyGunfireAudioTimer - dt);
    }

    if (this.battleStartFlash > 0) {
      this.battleStartFlash = Math.max(0, this.battleStartFlash - dt);
    }

    // During 2.6s Victory/Defeat/Draw End Cinematic: freeze combat immediately & orbit camera on winning MVP
    if (this.combatFrozen && !this.matchEnded) {
      this.endCinematicTimer -= dt;
      for (const actor of this.actors.values()) {
        if (actor.alive && actor.emoteTimer > 0) {
          actor.emoteTimer = Math.max(0, actor.emoteTimer - dt);
          animateRobotRig(actor.rig, {
            time: this.elapsed,
            dt,
            speedRatio: 0,
            turnRate: 0,
            hoverBase: actor.isBoss ? 2.8 : ROBOT_CLASSES[actor.classId].hoverHeight,
            groundY: actor.pos.y,
            recoilLeft: 0,
            recoilRight: 0,
            hitFlash: 0,
            invisible: false,
            shieldActive: false,
            healingAuraActive: false,
            ultActive: false,
            classId: actor.classId,
            emoteTime: actor.emoteTimer,
            alive: true,
            expression: 'happy',
          });
        }
      }
      this.updateCamera(dt);
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.05) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
      if (this.endCinematicTimer <= 0) {
        this.finishMatch(this.matchOutcome ?? 'victory');
      }
      return;
    }

    const prepClockActive = this.isTeamPrepMode && this.startZoneTimer > 0;
    if (!this.matchEnded && this.config.mode !== 'training' && !prepClockActive && !this.config.isMultiplayer) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (!this.lastMinuteWarned && this.timeRemaining <= 60 && this.timeRemaining > 0) {
        this.lastMinuteWarned = true;
        this.setBanner('FINAL MINUTE — 60 SECONDS REMAINING!', 3.2);
        soundEngine.playUrgencyPulse();
      }
      const modeCfg = GAME_MODES[this.config.mode];
      const intense =
        this.overtimeActivated ||
        (modeCfg.teamBased &&
          (this.blueScore >= modeCfg.scoreToWin * 0.8 ||
            this.redScore >= modeCfg.scoreToWin * 0.8)) ||
        (this.timeRemaining <= 30 && this.timeRemaining > 0);
      if (intense) {
        this.urgencyPulseTimer -= dt;
        if (this.urgencyPulseTimer <= 0) {
          this.urgencyPulseTimer = 4.0;
          soundEngine.playUrgencyPulse();
        }
      }
      if (this.timeRemaining <= 0) {
        this.resolveTimeExpired();
      }
    }

    // Update Free Fire TDM 5-Second Countdown or Solo 30s Safe Circle
    if (this.startZoneTimer > 0) {
      const prevSec = Math.ceil(this.startZoneTimer);
      this.startZoneTimer = Math.max(0, this.startZoneTimer - dt);
      const nextSec = Math.ceil(this.startZoneTimer);
      if (nextSec !== prevSec && nextSec >= 1 && nextSec <= 5) {
        soundEngine.playCountdownTick(nextSec === 1);
      }
      if (prevSec > 0 && nextSec === 0) {
        const modeCfg = GAME_MODES[this.config.mode];
        this.triggerSpawnGateOpen(
          this.isTeamPrepMode
            ? `MATCH LIVE — FIRST TEAM TO ${modeCfg.scoreToWin} KILLS WINS!`
            : 'SAFE CIRCLE EXPIRED — FULL BATTLE ENGAGED!'
        );
      }
    }

    const localPlayer = this.getPlayer();
    if (this.keyLight && localPlayer) {
      const ly = this.arena.groundHeightAt(localPlayer.pos.x, localPlayer.pos.z);
      this.keyLight.target.position.set(localPlayer.pos.x, ly, localPlayer.pos.z);
      this.keyLight.position.set(localPlayer.pos.x + 22, localPlayer.pos.y + 34, localPlayer.pos.z + 18);
    }

    if (this.isTeamPrepMode) {
      const prepOpen = this.startZoneTimer > 0 && !this.matchEnded;
      const showProtectedZones = !this.matchEnded;
      const pulse = 1 + Math.sin(this.elapsed * (prepOpen && this.startZoneTimer <= 3 ? 12 : 4)) * (prepOpen ? 0.018 : 0.006);
      if (this.blueSpawnGateGroup) {
        this.blueSpawnGateGroup.visible = showProtectedZones;
        if (showProtectedZones) {
          this.blueSpawnGateGroup.rotation.y += dt * (prepOpen ? 0.7 : 0.25);
          this.blueSpawnGateGroup.scale.set(pulse, prepOpen ? 1 : 0.55, pulse);
        }
      }
      if (this.redSpawnGateGroup) {
        this.redSpawnGateGroup.visible = showProtectedZones;
        if (showProtectedZones) {
          this.redSpawnGateGroup.rotation.y -= dt * (prepOpen ? 0.7 : 0.25);
          this.redSpawnGateGroup.scale.set(pulse, prepOpen ? 1 : 0.55, pulse);
        }
      }
      if (this.startZoneGroup) this.startZoneGroup.visible = false;
    } else if (this.startZoneGroup) {
      const showStartZone = this.startZoneTimer > 0 && !!localPlayer && localPlayer.alive && !this.matchEnded;
      this.startZoneGroup.visible = showStartZone;
      if (showStartZone && localPlayer) {
        this.startZoneGroup.position.set(localPlayer.pos.x, 0, localPlayer.pos.z);
        this.startZoneGroup.rotation.y += dt * 0.9;
        const pulse = 1 + Math.sin(this.elapsed * 5) * 0.018;
        this.startZoneGroup.scale.set(pulse, 1, pulse);

        // Repel hostile bots smoothly out of the 7m protective circle
        for (const other of this.actors.values()) {
          if (!other.alive || !this.areHostile(localPlayer, other)) continue;
          const dx = other.pos.x - localPlayer.pos.x;
          const dz = other.pos.z - localPlayer.pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 7.2 && dist > 0.01) {
            const nx = dx / dist;
            const nz = dz / dist;
            other.pos.x = localPlayer.pos.x + nx * 7.35;
            other.pos.z = localPlayer.pos.z + nz * 7.35;
            other.vel.x += nx * 8;
            other.vel.z += nz * 8;
          }
        }
      }
    }

    // Update Shrinking Zone in Last Bot Standing & Sky Drop Royale
    if ((this.config.mode === 'lastbot' || this.config.mode === 'royale') && !this.matchEnded) {
      const maxR = ARENA_MAPS[this.config.map].arenaRadius;
      if (this.config.mode === 'royale') {
        const stormElapsed = Math.max(0, this.elapsed - 10);
        this.zoneRadius = Math.max(12, maxR - stormElapsed * 0.42);
      } else {
        this.zoneRadius = Math.max(6, maxR - this.elapsed * 0.28);
      }
      this.arena.safeZoneRingMesh.scale.setScalar(this.zoneRadius / (maxR - 1));
    }

    // Update Actors
    for (const actor of this.actors.values()) {
      this.updateActor(actor, dt);
    }

    // Update Projectiles & Grenades
    this.updateProjectiles(dt);
    this.updateGrenades(dt);

    // Update Turrets & Traps
    this.updateTurretsAndTraps(dt);

    const stepGravity = ARENA_MAPS[this.config.map].gravity;

    // Update Particles with real terrain gravity & bounce
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vel.y -= stepGravity * 0.65 * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      const pGround = this.arena.groundHeightAt(pt.mesh.position.x, pt.mesh.position.z) + 0.08;
      if (pt.mesh.position.y < pGround) {
        pt.mesh.position.y = pGround;
        if (pt.vel.y < -0.6) pt.vel.y = Math.abs(pt.vel.y) * 0.35;
        else pt.vel.y = 0;
        pt.vel.x *= 0.8;
        pt.vel.z *= 0.8;
      }
      (pt.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, pt.life / pt.maxLife);
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      }
    }

    // Update Physics Debris Chunks (map-scaled gravity, terrain & collider bounce, angular settling)
    for (let i = this.debrisChunks.length - 1; i >= 0; i--) {
      const d = this.debrisChunks[i];
      d.life -= dt;
      d.vel.y -= stepGravity * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      let dFloor = this.arena.groundHeightAt(d.mesh.position.x, d.mesh.position.z);
      for (const c of this.arena.colliders) {
        if (c.destroyed) continue;
        if (
          d.mesh.position.x >= c.minX &&
          d.mesh.position.x <= c.maxX &&
          d.mesh.position.z >= c.minZ &&
          d.mesh.position.z <= c.maxZ &&
          d.mesh.position.y >= c.topY - 0.35
        ) {
          dFloor = Math.max(dFloor, c.topY);
        }
      }
      const restY = dFloor + 0.14;
      if (d.mesh.position.y < restY) {
        d.mesh.position.y = restY;
        if (Math.abs(d.vel.y) > 1.1) {
          d.vel.y = Math.abs(d.vel.y) * 0.42;
          d.rotVel.multiplyScalar(0.68);
        } else {
          d.vel.y = 0;
          d.rotVel.multiplyScalar(0.5);
        }
        d.vel.x *= 0.72;
        d.vel.z *= 0.72;
      }
      d.mesh.rotation.x += d.rotVel.x * dt;
      d.mesh.rotation.y += d.rotVel.y * dt;
      d.mesh.rotation.z += d.rotVel.z * dt;
      const alpha = Math.min(1, (d.life / d.maxLife) * 2.2);
      (d.mesh.material as THREE.MeshStandardMaterial).opacity = Math.max(0, alpha);
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        this.debrisChunks.splice(i, 1);
      }
    }

    // Update Expanding Shockwave Rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const t = 1 - Math.max(0, sw.life / sw.maxLife);
      const scale = 0.5 + t * sw.maxScale;
      sw.mesh.scale.setScalar(scale);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t) * 0.85);
      if (sw.life <= 0) {
        this.scene.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      }
    }

    // Update Blast Scorch Marks
    for (let i = this.scorchMarks.length - 1; i >= 0; i--) {
      const sm = this.scorchMarks[i];
      sm.life -= dt;
      (sm.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(
        0,
        (sm.life / sm.maxLife) * 0.62
      );
      if (sm.life <= 0) {
        this.scene.remove(sm.mesh);
        sm.mesh.geometry.dispose();
        (sm.mesh.material as THREE.Material).dispose();
        this.scorchMarks.splice(i, 1);
      }
    }

    // Respawn Destroyed Crates, Barrels, Barriers, Pillars & Reactors with physical drop-in gravity
    for (const c of this.arena.colliders) {
      if (c.destructible && c.destroyed && c.respawnTimer !== undefined) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c.destroyed = false;
          c.hp = c.maxHp ?? 70;
          c.dropOffsetY = 4.2;
          c.dropVelY = 0;
          if (c.mesh) {
            c.mesh.visible = true;
            c.mesh.rotation.set(0, c.mesh.rotation.y, 0);
            c.mesh.position.y = (c.bottomY ?? 0) + c.dropOffsetY;
          }
        }
      } else if (c.dropOffsetY !== undefined && c.dropOffsetY > 0 && c.mesh) {
        c.dropVelY = (c.dropVelY ?? 0) - stepGravity * dt;
        c.dropOffsetY += c.dropVelY * dt;
        const baseBottom = c.bottomY ?? 0;
        if (c.dropOffsetY <= 0) {
          c.dropOffsetY = 0;
          c.dropVelY = 0;
          c.mesh.position.y = baseBottom;
          const cx = (c.minX + c.maxX) * 0.5;
          const cz = (c.minZ + c.maxZ) * 0.5;
          _vecD.set(cx, baseBottom + 0.12, cz);
          this.spawnShockwave(_vecD, c.debrisColor ?? 0x38bdf8, 2.6);
          this.spawnTireDust(_vecD, 4, 3.0);
        } else {
          c.mesh.position.y = baseBottom + c.dropOffsetY;
        }
      }
    }

    // Update Transient Laser Beams, Lightning Bolts & Healing Tethers
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const bm = this.beams[i];
      bm.life -= dt;
      const alpha = Math.max(0, bm.life / bm.maxLife);
      const obj = bm.obj as THREE.Mesh | THREE.Line;
      (obj.material as THREE.Material & { opacity: number }).opacity = alpha;
      if (bm.life <= 0) {
        this.scene.remove(obj);
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
        this.beams.splice(i, 1);
      }
    }

    // Mode-specific objectives (offline or non-authoritative modes)
    if (!this.config.isMultiplayer) {
      this.updateModeObjectives(dt);
    }

    // Camera follow player
    this.updateCamera(dt);

    // Emit HUD at ~20Hz
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    // Send multiplayer network state at ~18Hz
    if (this.config.isMultiplayer && this.callbacks.onLocalStateSend) {
      this.netSendAccum += dt;
      if (this.netSendAccum >= 0.055) {
        this.netSendAccum = 0;
        const p = this.getPlayer();
        if (p) {
          this.callbacks.onLocalStateSend({
            x: p.pos.x,
            y: p.pos.y,
            z: p.pos.z,
            rotY: p.rotY,
            hp: p.hp,
            shield: p.shield,
            alive: p.alive,
            crouching: p.isCrouching,
            invisible: p.invisibleTimer > 0,
            skillActive: p.skillActiveTimer > 0,
            skillShieldHp: Math.round(p.skillShieldHp),
          });
        }
      }
    }
  }

  private updateActor(actor: ActorState, dt: number) {
    const cls = ROBOT_CLASSES[actor.classId];
    const pri = PRIMARY_WEAPON_PROFILES[actor.classId];
    const sec = SECONDARY_SIDEARMS[actor.classId];
    const mapCfg = ARENA_MAPS[this.config.map];

    if (!actor.alive) {
      actor.skillActiveTimer = 0;
      actor.skillShieldHp = 0;
      actor.invisibleTimer = 0;
      actor.shieldDomeTimer = 0;
      actor.skyDropping = false;

      // Apply real gravity to eliminated robots so airborne units fall solidly to terrain
      const deadTerrainY = this.arena.groundHeightAt(actor.pos.x, actor.pos.z);
      let deadFloorY = deadTerrainY;
      for (const c of this.arena.colliders) {
        if (c.destroyed) continue;
        if (
          actor.pos.x > c.minX - 0.5 &&
          actor.pos.x < c.maxX + 0.5 &&
          actor.pos.z > c.minZ - 0.5 &&
          actor.pos.z < c.maxZ + 0.5 &&
          actor.pos.y >= c.topY - 0.5
        ) {
          deadFloorY = Math.max(deadFloorY, c.topY);
        }
      }
      if (actor.pos.y > deadFloorY) {
        actor.vel.y -= mapCfg.gravity * dt;
        actor.pos.y += actor.vel.y * dt;
        actor.pos.x += actor.vel.x * 0.45 * dt;
        actor.pos.z += actor.vel.z * 0.45 * dt;
        if (actor.pos.y <= deadFloorY) {
          actor.pos.y = deadFloorY;
          if (actor.vel.y < -4) {
            this.spawnTireDust(actor.pos, 5, 3.2);
          }
          actor.vel.set(0, 0, 0);
        }
        actor.rig.root.position.copy(actor.pos);
      }

      actor.respawnTimer = Math.max(0, actor.respawnTimer - dt);
      if (
        !this.config.isMultiplayer &&
        actor.respawnTimer <= 0 &&
        !actor.isBoss &&
        this.config.mode !== 'lastbot' &&
        this.config.mode !== 'royale'
      ) {
        const teamSide: 'blue' | 'red' = actor.team === 'red' ? 'red' : 'blue';
        const sp = this.isTeamPrepMode
          ? this.selectSafeTeamSpawn(teamSide, actor.id)
          : (actor.team === 'blue' ? this.arena.blueSpawns : this.arena.redSpawns)[
              Math.floor(Math.random() * Math.max(1, (actor.team === 'blue' ? this.arena.blueSpawns : this.arena.redSpawns).length))
            ] ?? this.getTeamSquadSpawn(teamSide, 0);
        actor.pos.copy(sp);
        actor.pos.y = Math.max(sp.y, this.arena.groundHeightAt(sp.x, sp.z));
        actor.vel.set(0, 0, 0);
        actor.grounded = true;
        actor.suspensionCompress = 0;
        actor.prevVelY = 0;
        actor.hp = actor.maxHp;
        actor.shield = actor.maxShield;
        actor.alive = true;
        actor.isCrouching = false;
        actor.primaryAmmo = pri.magSize;
        actor.primaryReserve = pri.reserveMax;
        actor.secondaryAmmo = sec.magSize;
        actor.secondaryReserve = sec.reserveMax;
        actor.reloading = false;
        actor.reloadTimer = 0;
        actor.grenades = 2;
        actor.grenadeCooldown = 0;
        actor.isSprinting = false;
        actor.spawnProtectionTimer = 2.0;
        actor.recentAttackers.clear();
        actor.parts = {
          leftArmDamaged: false,
          rightArmDamaged: false,
          boosterDamaged: false,
          armorBroken: false,
        };
        if (actor.isPlayer) {
          this.eliminatedBy = null;
          this.scopeActive = false;
          this.scopeBlend = 0;
          this.camYaw = Math.atan2(sp.x, sp.z);
          this.targetCamYaw = this.camYaw;
          this.spawnShockwave(actor.pos, 0x22d3ee, 4.2);
          this.setBanner('RESPAWNED — 2s SPAWN PROTECTION ACTIVE', 1.8);
        }
      }
      animateRobotRig(actor.rig, {
        time: this.elapsed,
        dt,
        speedRatio: 0,
        turnRate: 0,
        hoverBase: cls.hoverHeight,
        groundY: deadFloorY,
        recoilLeft: 0,
        recoilRight: 0,
        hitFlash: 0,
        invisible: false,
        shieldActive: false,
        healingAuraActive: false,
        ultActive: false,
        classId: actor.classId,
        emoteTime: 0,
        alive: false,
      });
      return;
    }

    // Cooldowns & timers
    actor.fireCooldown = Math.max(0, actor.fireCooldown - dt);
    actor.secondaryCooldown = Math.max(0, actor.secondaryCooldown - dt);
    actor.abilityCooldown = Math.max(0, actor.abilityCooldown - dt);
    actor.grenadeCooldown = Math.max(0, actor.grenadeCooldown - dt);
    actor.spawnProtectionTimer = Math.max(0, actor.spawnProtectionTimer - dt);
    actor.recoilBloom = Math.max(0, actor.recoilBloom - dt * 5.2);
    actor.recoilLeft = Math.max(0, actor.recoilLeft - dt * 7);
    actor.recoilRight = Math.max(0, actor.recoilRight - dt * 7);
    actor.hitFlash = Math.max(0, actor.hitFlash - dt);
    actor.invisibleTimer = Math.max(0, actor.invisibleTimer - dt);
    actor.shieldDomeTimer = Math.max(0, actor.shieldDomeTimer - dt);
    actor.empSlowTimer = Math.max(0, actor.empSlowTimer - dt);
    actor.freezeTimer = Math.max(0, actor.freezeTimer - dt);
    actor.emoteTimer = Math.max(0, actor.emoteTimer - dt);
    actor.happyTimer = Math.max(0, actor.happyTimer - dt);
    actor.dashActiveTimer = Math.max(0, actor.dashActiveTimer - dt);
    actor.skillAnimTimer = Math.max(0, actor.skillAnimTimer - dt);
    actor.ramHitCooldown = Math.max(0, (actor.ramHitCooldown ?? 0) - dt);

    if (actor.skillActiveTimer > 0) {
      actor.skillActiveTimer = Math.max(0, actor.skillActiveTimer - dt);
      if (actor.classId === 'medic') {
        // Restore 15 HP/sec (max 75 HP per ally) to Medic and teammates within 5m radius
        const isTeamMode = GAME_MODES[this.config.mode].teamBased;
        for (const ally of this.actors.values()) {
          if (!ally.alive || (isTeamMode ? ally.team !== actor.team : ally.id !== actor.id)) continue;
          if (ally.pos.distanceTo(actor.pos) <= 5.0) {
            const alreadyHealed = actor.healingAuraPerTarget.get(ally.id) ?? 0;
            const room = Math.max(0, 75 - alreadyHealed);
            const missing = Math.max(0, ally.maxHp - ally.hp);
            const healAmount = Math.min(15 * dt, room, missing);
            if (healAmount > 0) {
              ally.hp += healAmount;
              actor.healingAuraPerTarget.set(ally.id, alreadyHealed + healAmount);
            }
          }
        }
      } else if (actor.classId === 'blaze') {
        const horizSpeed = Math.hypot(actor.vel.x, actor.vel.z);
        if (horizSpeed > 1.2) {
          actor.fireTrailTimer -= dt;
          if (actor.fireTrailTimer <= 0) {
            actor.fireTrailTimer = 0.055;
            const backPos = actor.pos
              .clone()
              .add(new THREE.Vector3(Math.sin(actor.rotY) * 0.5, 0.55, Math.cos(actor.rotY) * 0.5));
            this.spawnExplosion(backPos, Math.random() > 0.35 ? 0xf97316 : 0xfacc15, 2, 4.5);
          }
        }
      }
      if (actor.skillActiveTimer <= 0 && actor.classId === 'titan') {
        actor.skillShieldHp = 0;
        actor.shieldDomeTimer = 0;
      }
    }

    if (actor.reloading) {
      actor.reloadTimer -= dt;
      if (actor.reloadTimer <= 0) {
        this.finishReload(actor);
      }
    }

    // Player survivability: passive shield recharge + hull repair when briefly out of fire
    if (actor.isPlayer) {
      const sinceDmg = this.elapsed - (actor.lastDamageTime ?? -99);
      if (sinceDmg > 2.5 && actor.shield < actor.maxShield) {
        actor.shield = Math.min(actor.maxShield, actor.shield + 22 * dt);
      }
      if (sinceDmg > 4.2 && actor.hp < actor.maxHp) {
        actor.hp = Math.min(actor.maxHp, actor.hp + 6 * dt);
      }
    }

    if (actor.dashCharges < cls.dashCharges) {
      actor.dashCooldown -= dt;
      if (actor.dashCooldown <= 0) {
        actor.dashCharges += 1;
        actor.dashCooldown = actor.dashCharges < cls.dashCharges ? cls.dashCooldown : 0;
      }
    }

    if (actor.ultActive) {
      actor.ultTimer -= dt;
      actor.ultPulseTimer = (actor.ultPulseTimer ?? 0) - dt;
      if (actor.classId === 'titan' && actor.ultPulseTimer <= 0) {
        actor.ultPulseTimer = 1.2;
        this.applyRadialAoE(actor, 9.5, 28, true, false);
        this.spawnShockwave(actor.pos, 0x38bdf8, 9.5);
        this.spawnExplosion(actor.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 0x38bdf8, 12, 10);
      } else if (actor.classId === 'blaze' && actor.ultPulseTimer <= 0) {
        actor.ultPulseTimer = 0.16;
        this.spawnExplosion(actor.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0xf97316, 2, 4);
      }
      if (actor.ultTimer <= 0) actor.ultActive = false;
    }

    if (actor.activePowerUpTimer > 0) {
      actor.activePowerUpTimer -= dt;
      if (actor.activePowerUpTimer <= 0) actor.activePowerUp = null;
    }

    // Remote human players interpolate directly from network
    if (actor.isHumanRemote) {
      const remDt = Math.max(dt, 0.001);
      const remVx = (actor.pos.x - actor.rig.root.position.x) / remDt;
      const remVz = (actor.pos.z - actor.rig.root.position.z) / remDt;
      const remSpeedRatio = Math.min(1, Math.hypot(remVx, remVz) / Math.max(1, cls.moveSpeed));
      actor.rig.root.position.lerp(actor.pos, Math.min(1, dt * 16));
      actor.rig.root.rotation.y = actor.rotY + Math.PI;
      animateRobotRig(actor.rig, {
        time: this.elapsed,
        dt,
        speedRatio: remSpeedRatio,
        turnRate: 0,
        hoverBase: cls.hoverHeight,
        groundY: actor.pos.y,
        recoilLeft: actor.recoilLeft,
        recoilRight: actor.recoilRight,
        hitFlash: actor.hitFlash,
        invisible: actor.invisibleTimer > 0,
        shieldActive:
          actor.shieldDomeTimer > 0 ||
          (actor.classId === 'titan' && actor.skillActiveTimer > 0 && actor.skillShieldHp > 0),
        healingAuraActive: actor.classId === 'medic' && actor.skillActiveTimer > 0,
        ultActive: actor.ultActive,
        skillAnimTimer: actor.skillAnimTimer,
        classId: actor.classId,
        emoteTime: actor.emoteTimer,
        parts: actor.parts,
        alive: actor.alive,
        crouching: actor.isCrouching,
        reloading: actor.reloading,
        velX: remVx,
        velZ: remVz,
        actorYaw: actor.rotY,
        grounded: true,
      });
      if (actor.hpBarGroup && actor.hpFillMesh) {
        actor.hpBarGroup.visible = actor.invisibleTimer <= 0;
        actor.hpBarGroup.lookAt(this.camera.position);
        actor.hpFillMesh.scale.x = Math.max(0.001, actor.hp / actor.maxHp);
      }
      return;
    }

    // Input or AI steering
    let moveX = 0;
    let moveZ = 0;
    let desiredYaw = actor.rotY;
    const combatLocked = this.isCombatLockedForCountdown();

    if (actor.isPlayer) {
      const tSens = THREE.MathUtils.clamp(this.controls.touchSensitivity ?? 0.85, 0.2, 2.0);
      const scopeMult = THREE.MathUtils.lerp(1, this.controls.scopeSensitivity ?? 0.55, this.scopeBlend);
      const ySign = this.controls.invertY ? -1 : 1;
      if (this.touchAimDelta.x !== 0 || this.touchAimDelta.y !== 0) {
        const ax = THREE.MathUtils.clamp(this.touchAimDelta.x, -48, 48);
        const ay = THREE.MathUtils.clamp(this.touchAimDelta.y, -42, 42);
        const cx = Math.sign(ax) * Math.pow(Math.abs(ax), 1.08);
        const cy = Math.sign(ay) * Math.pow(Math.abs(ay), 1.06);
        this.targetCamYaw -= cx * 0.0022 * tSens * scopeMult;
        this.targetCamPitch = THREE.MathUtils.clamp(
          this.targetCamPitch + cy * 0.0019 * tSens * scopeMult * ySign,
          -0.18,
          0.92
        );
        this.touchAimDelta.x = 0;
        this.touchAimDelta.y = 0;
      }
      if (this.touchFireSteer.x !== 0 || this.touchFireSteer.y !== 0) {
        this.targetCamYaw -= this.touchFireSteer.x * dt * 0.85 * tSens * scopeMult;
        this.targetCamPitch = THREE.MathUtils.clamp(
          this.targetCamPitch + this.touchFireSteer.y * dt * 0.62 * tSens * scopeMult * ySign,
          -0.18,
          0.92
        );
      }

      if (!combatLocked) {
        const kb = this.controls.keyBindings;
        let fInput = 0;
        let rInput = 0;
        if (this.keys[kb.forward] || this.keys['ArrowUp']) fInput += 1;
        if (this.keys[kb.backward] || this.keys['ArrowDown']) fInput -= 1;
        if (this.keys[kb.right] || this.keys['ArrowRight']) rInput += 1;
        if (this.keys[kb.left] || this.keys['ArrowLeft']) rInput -= 1;

        fInput -= this.touchMove.y;
        rInput += this.touchMove.x;

        const sinY = Math.sin(this.camYaw);
        const cosY = Math.cos(this.camYaw);
        moveX = -sinY * fInput + cosY * rInput;
        moveZ = -cosY * fInput - sinY * rInput;
        const len = Math.hypot(moveX, moveZ);
        if (len > 1) {
          moveX /= len;
          moveZ /= len;
        }

        const holdingSprint =
          this.keys['ShiftLeft'] || this.keys['ShiftRight'] || fInput > 0.9;
        actor.isSprinting =
          holdingSprint &&
          !this.mouseDownLeft &&
          !this.touchFire &&
          !(actor.isPlayer && this.scopeActive) &&
          len > 0.25;
        if (actor.isSprinting && actor.isCrouching) {
          actor.isCrouching = false;
        }

        const shouldAutoFire = this.controls.autoFireOnLock && this.currentAimEnemyLocked;
        if (this.mouseDownLeft || this.touchFire || shouldAutoFire) {
          const aimDir = new THREE.Vector3(
            -Math.sin(this.camYaw) * Math.cos(this.camPitch),
            -Math.sin(this.camPitch) * 0.55,
            -Math.cos(this.camYaw) * Math.cos(this.camPitch)
          ).normalize();
          this.performPrimaryFire(actor, aimDir);
        }
      } else {
        actor.isSprinting = false;
      }

      desiredYaw = this.camYaw;
    } else {
      const aiMove = this.computeAIMovement(actor, dt);
      moveX = aiMove.moveX;
      moveZ = aiMove.moveZ;
      desiredYaw = aiMove.desiredYaw;
    }

    const prevYaw = actor.rotY;
    let diff = desiredYaw - actor.rotY;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    actor.rotY += diff * Math.min(1, dt * 12);
    actor.turnRate = (actor.rotY - prevYaw) / Math.max(dt, 0.001);

    const speedMult =
      (actor.skyDropping ? 1.48 : 1) *
      (actor.activePowerUp === 'speed_boost' ? 1.35 : 1) *
      (actor.classId === 'blaze' && actor.skillActiveTimer > 0 ? 1.32 : 1) *
      (actor.ultActive && actor.classId === 'shadow' ? 1.25 : 1) *
      (actor.isSprinting ? 1.16 : 1) *
      (actor.isCrouching ? 0.68 : 1) *
      (actor.isPlayer && this.scopeActive ? 0.78 : 1) *
      (actor.parts.boosterDamaged ? 0.65 : 1) *
      (actor.empSlowTimer > 0 ? 0.55 : 1) *
      (actor.freezeTimer > 0 ? 0.3 : 1);

    const maxSpeed = (actor.isBoss ? 6.8 : cls.moveSpeed) * speedMult;

    if (actor.dashActiveTimer <= 0) {
      const hasInput = Math.abs(moveX) > 0.01 || Math.abs(moveZ) > 0.01;
      const grip = actor.grounded ? (hasInput ? 13.5 : 20.0) : 5.5;
      const alpha = Math.min(1, dt * grip);
      actor.vel.x = THREE.MathUtils.lerp(actor.vel.x, moveX * maxSpeed, alpha);
      actor.vel.z = THREE.MathUtils.lerp(actor.vel.z, moveZ * maxSpeed, alpha);
      if (!hasInput && Math.hypot(actor.vel.x, actor.vel.z) < 0.08) {
        actor.vel.x = 0;
        actor.vel.z = 0;
      }
    }

    const moveSpeedNow = Math.hypot(actor.vel.x, actor.vel.z);
    if (actor.isPlayer && actor.grounded && !actor.skyDropping && moveSpeedNow > 2.4 && !combatLocked) {
      actor.footstepTimer -= dt;
      if (actor.footstepTimer <= 0) {
        actor.footstepTimer = actor.isSprinting ? 0.25 : 0.36;
        soundEngine.playFootstep(actor.isSprinting);
      }
    }

    // Sky-Drop descent OR Gravity & Ground/Platform collision
    const wasGrounded = actor.grounded;
    actor.prevVelY = actor.vel.y;
    actor.suspensionCompress = Math.max(0, actor.suspensionCompress - dt * 1.45);
    if (actor.skyDropping) {
      const fastDive = actor.isPlayer
        ? Boolean(
            this.keys['ShiftLeft'] ||
              this.keys['ShiftRight'] ||
              this.keys[this.controls.keyBindings.jump] ||
              this.touchDive
          )
        : actor.pos.y > 42;
      actor.vel.y = fastDive ? -23 : -12.5;
      actor.pos.addScaledVector(actor.vel, dt);
      actor.grounded = false;
    } else {
      actor.vel.y -= mapCfg.gravity * dt;
      actor.pos.addScaledVector(actor.vel, dt);
    }

    const terrainY = this.arena.groundHeightAt(actor.pos.x, actor.pos.z);
    let floorY = terrainY;
    const stepTolerance = actor.skyDropping ? 1.25 : 0.58;
    const actorHeadY = actor.pos.y + 1.85;
    for (const c of this.arena.colliders) {
      if (c.destroyed) continue;
      if (
        actor.pos.x > c.minX - 0.65 &&
        actor.pos.x < c.maxX + 0.65 &&
        actor.pos.z > c.minZ - 0.65 &&
        actor.pos.z < c.maxZ + 0.65
      ) {
        const cBottom = c.bottomY ?? 0;
        if (actor.pos.y >= c.topY - stepTolerance) {
          floorY = Math.max(floorY, c.topY);
        } else if (!actor.skyDropping && actorHeadY > cBottom + 0.08) {
          // Dashing through destructible props smashes them apart!
          if (actor.dashActiveTimer > 0 && c.destructible) {
            this.handleColliderHit(c, 999, actor.id);
            continue;
          }
          // Push horizontally out of obstacle
          const dx1 = actor.pos.x - (c.minX - 0.65);
          const dx2 = c.maxX + 0.65 - actor.pos.x;
          const dz1 = actor.pos.z - (c.minZ - 0.65);
          const dz2 = c.maxZ + 0.65 - actor.pos.z;
          const m = Math.min(dx1, dx2, dz1, dz2);
          if (m === dx1) actor.pos.x = c.minX - 0.65;
          else if (m === dx2) actor.pos.x = c.maxX + 0.65;
          else if (m === dz1) actor.pos.z = c.minZ - 0.65;
          else actor.pos.z = c.maxZ + 0.65;
        }
      }
    }

    // Dashing Robot-on-Robot Ramming Slam + Physical Robot Chaos Bumping
    if (!actor.skyDropping) {
      for (const other of this.actors.values()) {
        if (!other.alive || other.id === actor.id || other.skyDropping) continue;
        if (
          Math.abs(other.pos.x - actor.pos.x) > 2.6 ||
          Math.abs(other.pos.z - actor.pos.z) > 2.6
        ) {
          continue;
        }
        const dist = other.pos.distanceTo(actor.pos);
        const hostile = this.areHostile(actor, other);
        if (actor.dashActiveTimer > 0 && (actor.ramHitCooldown ?? 0) <= 0 && hostile && dist < 2.35) {
          actor.ramHitCooldown = 0.25;
          this.damageActor(other, 30, actor, 'Dash Slam', 'heavy');
          const push = other.pos.clone().sub(actor.pos).setY(0).normalize().multiplyScalar(23);
          push.y = 6.5;
          other.vel.add(push);
          this.spawnExplosion(other.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), 0xfacc15, 14, 13);
          this.spawnShockwave(other.pos, 0xf97316, 4.4);
          this.addCameraShake(0.32, other.pos);
          break;
        } else if (dist < 1.6 && dist > 0.01) {
          const pushDir = other.pos.clone().sub(actor.pos).setY(0).normalize();
          other.pos.addScaledVector(pushDir, 0.14);
          actor.pos.addScaledVector(pushDir, -0.14);
          if (Math.hypot(actor.vel.x, actor.vel.z) > 8 && hostile) {
            other.vel.addScaledVector(pushDir, 4.5);
            this.spawnExplosion(other.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xfbbf24, 3, 6);
          }
        }
      }
    }

    for (const mp of this.arena.movingPlatforms) {
      const px = mp.mesh.position.x;
      const pz = mp.mesh.position.z;
      const py = mp.mesh.position.y + mp.topOffset;
      if (
        Math.abs(actor.pos.x - px) < mp.halfW + 0.5 &&
        Math.abs(actor.pos.z - pz) < mp.halfD + 0.5 &&
        actor.pos.y >= py - 0.6
      ) {
        floorY = Math.max(floorY, py);
      }
    }

    if (actor.pos.y <= floorY) {
      actor.pos.y = floorY;
      const impactSpeed = Math.abs(actor.prevVelY);
      if (!wasGrounded && impactSpeed > 2.2) {
        actor.suspensionCompress = Math.min(0.28, impactSpeed * 0.017);
        if (impactSpeed > 4.5) {
          this.spawnTireDust(actor.pos, Math.min(7, Math.round(impactSpeed * 0.45)), 3.4);
          if (actor.isPlayer && impactSpeed > 8.5) {
            this.addCameraShake(Math.min(0.24, impactSpeed * 0.012));
          }
        }
      }
      actor.vel.y = 0;
      actor.grounded = true;
      if (actor.skyDropping) {
        actor.skyDropping = false;
        actor.spawnProtectionTimer = 1.5;
        if (actor.isPlayer || actor.pos.distanceTo(this.camera.position) < 42) {
          this.spawnShockwave(actor.pos, 0x38bdf8, 3.2);
          this.spawnTireDust(actor.pos, 8, 4.2);
        }
        if (actor.isPlayer) {
          soundEngine.playDash(actor.classId);
          this.setBanner('LANDED! ELIMINATE ALL OPPONENTS!', 2.2);
        }
      }
    } else if (actor.pos.y > floorY + 0.12) {
      actor.grounded = false;
    }

    // Clamp to Team Spawn Gate during Free Fire TDM Prep Phase OR prevent enemies entering protected spawn zone
    if (this.isTeamPrepMode && !actor.isBoss) {
      if (this.startZoneTimer > 0) {
        const gateCenter = actor.team === 'blue' ? this.blueZoneCenter : this.redZoneCenter;
        const dx = actor.pos.x - gateCenter.x;
        const dz = actor.pos.z - gateCenter.z;
        const gateMaxR = this.teamSpawnGateRadius - 0.72;
        const dist = Math.hypot(dx, dz);
        if (dist > gateMaxR && dist > 0.001) {
          const nx = dx / dist;
          const nz = dz / dist;
          actor.pos.x = gateCenter.x + nx * gateMaxR;
          actor.pos.z = gateCenter.z + nz * gateMaxR;
          const outwardVel = actor.vel.x * nx + actor.vel.z * nz;
          if (outwardVel > 0) {
            actor.vel.x -= outwardVel * nx;
            actor.vel.z -= outwardVel * nz;
          }
        }
      } else {
        const enemyGate = actor.team === 'blue' ? this.redZoneCenter : this.blueZoneCenter;
        const edx = actor.pos.x - enemyGate.x;
        const edz = actor.pos.z - enemyGate.z;
        const minSafeDist = this.teamSpawnGateRadius + 0.45;
        const eDist = Math.hypot(edx, edz);
        if (eDist < minSafeDist && eDist > 0.001) {
          const nx = edx / eDist;
          const nz = edz / eDist;
          actor.pos.x = enemyGate.x + nx * minSafeDist;
          actor.pos.z = enemyGate.z + nz * minSafeDist;
          const inwardVel = actor.vel.x * nx + actor.vel.z * nz;
          if (inwardVel < 0) {
            actor.vel.x -= inwardVel * nx;
            actor.vel.z -= inwardVel * nz;
          }
          if (actor.isPlayer && !this.statusBanner) {
            this.setBanner('ENEMY SPAWN PROTECTED — KEEP BACK!', 1.2);
          }
        }
      }
    }

    // Clamp to circular arena boundary
    const maxR = mapCfg.arenaRadius - 1.5;
    const distSq = actor.pos.x * actor.pos.x + actor.pos.z * actor.pos.z;
    if (distSq > maxR * maxR) {
      const d = Math.sqrt(distSq);
      actor.pos.x = (actor.pos.x / d) * maxR;
      actor.pos.z = (actor.pos.z / d) * maxR;
    }

    // Environmental Hazards
    for (const hz of this.arena.hazards) {
      const d = Math.hypot(actor.pos.x - hz.x, actor.pos.z - hz.z);
      if (d < hz.radius && actor.pos.y < terrainY + 1.0) {
        if (hz.kind === 'jump') {
          actor.vel.y = 18;
          actor.grounded = false;
          if (actor.isPlayer) soundEngine.playDash();
        } else if (hz.kind === 'conveyor' && hz.dirX !== undefined) {
          actor.pos.x += hz.dirX * dt;
        } else if (hz.kind === 'damage') {
          this.damageActor(actor, 14 * dt, null, mapCfg.hazardLabel);
        }
      }
    }

    // Repair stations
    for (const rs of this.arena.repairStations) {
      if (actor.pos.distanceTo(rs) < 2.2) {
        actor.hp = Math.min(actor.maxHp, actor.hp + 28 * dt);
        actor.shield = Math.min(actor.maxShield, actor.shield + 18 * dt);
        actor.parts = {
          leftArmDamaged: false,
          rightArmDamaged: false,
          boosterDamaged: false,
          armorBroken: false,
        };
      }
    }

    // Interactive switch
    if (
      actor.pos.distanceTo(this.arena.interactiveSwitch.pos) < 2.0 &&
      this.arena.interactiveSwitch.activeTimer <= 0
    ) {
      this.arena.interactiveSwitch.activeTimer = 12;
      actor.shield = Math.min(actor.maxShield + 50, actor.shield + 60);
      actor.ultCharge = Math.min(100, actor.ultCharge + 25);
      if (actor.isPlayer) {
        soundEngine.playPickup();
        this.setBanner('ARENA OVERCHARGE SWITCH ACTIVATED (+SHIELD & ULT)', 2.2);
      }
    }

    // Power-up collection
    for (const pu of this.arena.powerUps) {
      if (pu.cooldown <= 0 && Math.hypot(actor.pos.x - pu.x, actor.pos.z - pu.z) < 1.8) {
        pu.cooldown = 14;
        this.applyPowerUp(actor, pu.type);
      }
    }

    // Last Bot Standing & Sky Drop Royale outside safe zone storm damage
    if ((this.config.mode === 'lastbot' || this.config.mode === 'royale') && !actor.skyDropping) {
      const distCenter = Math.hypot(actor.pos.x, actor.pos.z);
      if (distCenter > this.zoneRadius) {
        const overDist = distCenter - this.zoneRadius;
        const dps = this.config.mode === 'royale' ? 14 + Math.min(26, overDist * 0.5) : 22;
        this.damageActor(actor, dps * dt, null, 'Plasma Storm');
      }
    }

    // Update 3D transform & rig animations (+PI aligns robot +Z face with forward aim)
    actor.rig.root.position.copy(actor.pos);
    actor.rig.root.rotation.y = actor.rotY + Math.PI;
    const localPlayer = this.getPlayer();
    const distToPlayer = localPlayer ? actor.pos.distanceTo(localPlayer.pos) : 0;
    const skipFarAnim =
      this.isRoyaleMode &&
      !actor.isPlayer &&
      !actor.isHumanRemote &&
      !actor.skyDropping &&
      distToPlayer > 56 &&
      this.simFrameIndex % 3 !== 0;

    // Grounded wheel dust kick-up directly behind spinning tires along movement path
    const horizVelMag = Math.hypot(actor.vel.x, actor.vel.z);
    const speedRatioNow = Math.min(1, horizVelMag / Math.max(1, maxSpeed));
    if (actor.grounded && !actor.skyDropping && speedRatioNow > 0.34 && distToPlayer < 42) {
      actor.tireDustTimer -= dt;
      if (actor.tireDustTimer <= 0) {
        actor.tireDustTimer = actor.isSprinting ? 0.09 : 0.14;
        const backX = -actor.vel.x / Math.max(0.1, horizVelMag);
        const backZ = -actor.vel.z / Math.max(0.1, horizVelMag);
        _vecE.set(
          actor.pos.x + backX * 0.52,
          actor.pos.y,
          actor.pos.z + backZ * 0.52
        );
        this.spawnTireDust(_vecE, actor.isSprinting ? 2 : 1, 2.0);
      }
    }

    // Terrain slope tilt for 4-wheel suspension when driving over hills
    let slopePitch = 0;
    let slopeRoll = 0;
    if (actor.grounded && !actor.skyDropping && floorY <= terrainY + 0.08) {
      const fx = -Math.sin(actor.rotY) * 0.75;
      const fz = -Math.cos(actor.rotY) * 0.75;
      const rx = Math.cos(actor.rotY) * 0.65;
      const rz = -Math.sin(actor.rotY) * 0.65;
      const hFront = this.arena.groundHeightAt(actor.pos.x + fx, actor.pos.z + fz);
      const hBack = this.arena.groundHeightAt(actor.pos.x - fx, actor.pos.z - fz);
      const hRight = this.arena.groundHeightAt(actor.pos.x + rx, actor.pos.z + rz);
      const hLeft = this.arena.groundHeightAt(actor.pos.x - rx, actor.pos.z - rz);
      slopePitch = Math.atan2(hBack - hFront, 1.5);
      slopeRoll = Math.atan2(hLeft - hRight, 1.3);
    }

    if (!skipFarAnim) {
      animateRobotRig(actor.rig, {
        time: this.elapsed,
        dt: this.isRoyaleMode && distToPlayer > 56 ? dt * 3 : dt,
        speedRatio: speedRatioNow,
        turnRate: actor.turnRate,
        hoverBase: actor.isBoss ? 2.8 : cls.hoverHeight,
        groundY: floorY,
        recoilLeft: actor.recoilLeft,
        recoilRight: actor.recoilRight,
        hitFlash: actor.hitFlash,
        invisible: actor.invisibleTimer > 0,
        shieldActive:
          actor.shieldDomeTimer > 0 ||
          actor.spawnProtectionTimer > 0 ||
          (actor.classId === 'titan' && actor.skillActiveTimer > 0 && actor.skillShieldHp > 0),
        healingAuraActive: actor.classId === 'medic' && actor.skillActiveTimer > 0,
        skyDropping: actor.skyDropping,
        ultActive: actor.ultActive,
        skillAnimTimer: actor.skillAnimTimer,
        classId: actor.classId,
        emoteTime: actor.emoteTimer,
        parts: actor.parts,
        alive: actor.alive,
        crouching: actor.isCrouching,
        reloading: actor.reloading,
        suspensionCompress: actor.suspensionCompress,
        slopePitch,
        slopeRoll,
        velX: actor.vel.x,
        velZ: actor.vel.z,
        actorYaw: actor.rotY,
        grounded: actor.grounded,
        expression:
          actor.hitFlash <= 0 && !actor.ultActive && actor.happyTimer > 0 ? 'happy' : undefined,
      });
    }

    if (actor.hpBarGroup && actor.hpFillMesh) {
      const showHpBar = actor.invisibleTimer <= 0 && (!this.isRoyaleMode || distToPlayer <= 38);
      actor.hpBarGroup.visible = showHpBar;
      if (showHpBar) {
        actor.hpBarGroup.lookAt(this.camera.position);
        actor.hpFillMesh.scale.x = Math.max(0.001, actor.hp / actor.maxHp);
      }
    }
  }

  private applyPowerUp(actor: ActorState, type: PowerUpType) {
    if (actor.isPlayer) {
      soundEngine.playPickup();
      this.setBanner(`POWER-UP: ${POWERUP_INFO[type].label.toUpperCase()}`, 1.8);
    }
    if (type === 'health_restore') {
      actor.hp = Math.min(actor.maxHp, actor.hp + 70);
    } else if (type === 'shield_bubble') {
      actor.shield = Math.min(actor.maxShield + 60, actor.shield + 100);
      actor.shieldDomeTimer = 6.0;
    } else if (type === 'ult_battery') {
      actor.ultCharge = Math.min(100, actor.ultCharge + 50);
    } else if (type === 'emp_charge') {
      this.applyRadialAoE(actor, 9, 35, false, true);
    } else {
      actor.activePowerUp = type;
      actor.activePowerUpTimer = 8.0;
    }
  }

  private computeAIMovement(
    actor: ActorState,
    dt: number
  ): { moveX: number; moveZ: number; desiredYaw: number } {
    const diffCfg = AI_DIFFICULTY_MULTIPLIERS[this.config.difficulty];
    actor.aiDecisionTimer -= dt;

    // During Free Fire TDM 5-Second Countdown: AI bots stand locked inside their spawn formation facing enemies
    if (this.isTeamPrepMode && this.startZoneTimer > 0 && !actor.isBoss) {
      const enemyCenter = actor.team === 'blue' ? this.redZoneCenter : this.blueZoneCenter;
      const toEnemyX = enemyCenter.x - actor.pos.x;
      const toEnemyZ = enemyCenter.z - actor.pos.z;
      const desiredYaw = Math.atan2(-toEnemyX, -toEnemyZ);
      return {
        moveX: 0,
        moveZ: 0,
        desiredYaw,
      };
    }

    // Sky-Drop gliding toward POIs before touchdown
    if (actor.skyDropping) {
      const distFromCenter = Math.hypot(actor.pos.x, actor.pos.z);
      const maxGlide = this.zoneRadius * 0.72;
      let gx = 0;
      let gz = 0;
      if (distFromCenter > maxGlide && distFromCenter > 0.01) {
        gx = -actor.pos.x / distFromCenter;
        gz = -actor.pos.z / distFromCenter;
      } else {
        const idxSeed = actor.name.charCodeAt(0) + actor.name.length * 7;
        gx = Math.cos(idxSeed);
        gz = Math.sin(idxSeed);
      }
      return {
        moveX: gx * 0.65,
        moveZ: gz * 0.65,
        desiredYaw: Math.atan2(-gx, -gz),
      };
    }

    // Pick closest visible hostile opponent
    let target: ActorState | null = null;
    let bestDist = 999;
    const maxAggro = this.isRoyaleMode ? 68 : 999;
    for (const other of this.actors.values()) {
      if (!other.alive || other.skyDropping || !this.areHostile(actor, other) || other.invisibleTimer > 0) {
        continue;
      }
      const dx = other.pos.x - actor.pos.x;
      const dz = other.pos.z - actor.pos.z;
      if (this.isRoyaleMode && (Math.abs(dx) > maxAggro || Math.abs(dz) > maxAggro)) continue;
      const d = Math.hypot(dx, dz);
      if (d < bestDist) {
        bestDist = d;
        target = other;
      }
    }

    // If low health, retreat toward nearest repair station
    const lowHp = actor.hp < actor.maxHp * 0.28;
    let goalPos: THREE.Vector3 | null = null;

    if (lowHp && this.arena.repairStations.length > 0) {
      let nearestRs = this.arena.repairStations[0];
      let nearestRsDist = nearestRs.distanceTo(actor.pos);
      for (let i = 1; i < this.arena.repairStations.length; i++) {
        const rs = this.arena.repairStations[i];
        const d = rs.distanceTo(actor.pos);
        if (d < nearestRsDist) {
          nearestRsDist = d;
          nearestRs = rs;
        }
      }
      if (nearestRsDist < 55 || !target) {
        goalPos = nearestRs;
      }
    } else if (this.config.mode === 'capture' && (actor.archetype === 'objective' || Math.random() < 0.35)) {
      goalPos = this.arena.capturePoint;
    } else if (actor.aiDecisionTimer <= 0) {
      actor.aiDecisionTimer = 0.7 + Math.random() * 0.8;
      actor.aiStrafeDir = Math.random() > 0.5 ? 1 : -1;
    }

    let moveX = 0;
    let moveZ = 0;
    let desiredYaw = actor.rotY;

    if (goalPos) {
      _vecA.copy(goalPos).sub(actor.pos).setY(0);
      if (_vecA.length() > 1.5) {
        _vecA.normalize();
        moveX = _vecA.x;
        moveZ = _vecA.z;
      }
    } else if (target) {
      _vecA.copy(target.pos).sub(actor.pos).setY(0);
      const dist = _vecA.length();
      _vecA.normalize();

      desiredYaw = Math.atan2(-_vecA.x, -_vecA.z);
      const preferredDist =
        actor.archetype === 'flanker' || actor.classId === 'shadow'
          ? 7.5
          : actor.classId === 'titan'
          ? 11
          : 12.5;

      const radial = dist > preferredDist + 2 ? 1 : dist < preferredDist - 2 ? -0.8 : 0;
      const strafeX = -_vecA.z * actor.aiStrafeDir;
      const strafeZ = _vecA.x * actor.aiStrafeDir;

      moveX = _vecA.x * radial + strafeX * 0.75;
      moveZ = _vecA.z * radial + strafeZ * 0.75;

      // Obstacle avoidance nudge (fast bounding rejection; ignore walkable stairs & overhead roofs)
      for (const c of this.arena.colliders) {
        if (c.destroyed) continue;
        const cBottom = c.bottomY ?? 0;
        if (c.topY <= actor.pos.y + 0.62 || cBottom >= actor.pos.y + 1.85) continue;
        const cx = (c.minX + c.maxX) * 0.5;
        const cz = (c.minZ + c.maxZ) * 0.5;
        const dx = actor.pos.x - cx;
        if (dx > 4.4 || dx < -4.4) continue;
        const dz = actor.pos.z - cz;
        if (dz > 4.4 || dz < -4.4) continue;
        const d = Math.hypot(dx, dz);
        if (d < 4.2 && d > 0.01) {
          moveX += (dx / d) * 0.9;
          moveZ += (dz / d) * 0.9;
        }
      }

      // Training bots only shoot back gently
      const canShoot = this.config.mode !== 'training' || bestDist < 18;
      if (canShoot && Math.random() < diffCfg.fireProb && bestDist < 42) {
        const aimDir = target.pos
          .clone()
          .add(new THREE.Vector3(0, 1.3, 0))
          .sub(actor.pos.clone().add(new THREE.Vector3(0, 1.3, 0)))
          .normalize();
        aimDir.x += (Math.random() - 0.5) * diffCfg.aimError;
        aimDir.z += (Math.random() - 0.5) * diffCfg.aimError;
        aimDir.normalize();
        this.performPrimaryFire(actor, aimDir);

        if (
          actor.grenades > 0 &&
          actor.grenadeCooldown <= 0 &&
          bestDist > 8 &&
          bestDist < 22 &&
          Math.random() < diffCfg.abilityProb * dt * 0.45
        ) {
          this.throwGrenade(actor, aimDir);
        }
        if (actor.abilityCooldown <= 0 && Math.random() < diffCfg.abilityProb * dt * 2) {
          this.performAbility(actor);
        }
        if (actor.ultCharge >= 100 && Math.random() < diffCfg.abilityProb * dt * 2) {
          this.performUltimate(actor);
        }
      }
    } else if (this.isRoyaleMode) {
      // Roam inward toward center / nearby POIs when no opponent is within aggro range
      const toCenter = Math.hypot(actor.pos.x, actor.pos.z);
      if (toCenter > 14) {
        moveX = (-actor.pos.x / toCenter) * 0.75 + Math.cos(this.elapsed * 0.5 + actor.aiStrafeDir) * 0.35;
        moveZ = (-actor.pos.z / toCenter) * 0.75 + Math.sin(this.elapsed * 0.5 + actor.aiStrafeDir) * 0.35;
        desiredYaw = Math.atan2(-moveX, -moveZ);
      }
    }

    // Royale / LastBot: steer inward strongly if near or outside shrinking storm ring
    if (this.config.mode === 'royale' || this.config.mode === 'lastbot') {
      const distCenter = Math.hypot(actor.pos.x, actor.pos.z);
      if (distCenter > this.zoneRadius * 0.86 && distCenter > 0.01) {
        moveX += (-actor.pos.x / distCenter) * 2.2;
        moveZ += (-actor.pos.z / distCenter) * 2.2;
      }
    }

    // Anti-spawn-camp: steer AI back toward mid-arena if near enemy spawn area
    if (this.isTeamPrepMode && !actor.isBoss) {
      const enemySpawn = actor.team === 'blue' ? this.redZoneCenter : this.blueZoneCenter;
      const sx = actor.pos.x - enemySpawn.x;
      const sz = actor.pos.z - enemySpawn.z;
      const spawnDist = Math.hypot(sx, sz);
      if (spawnDist < 10.8 && spawnDist > 0.01) {
        moveX += (sx / spawnDist) * 1.8;
        moveZ += (sz / spawnDist) * 1.8;
      }
    }

    const mLen = Math.hypot(moveX, moveZ);
    if (mLen > 1) {
      moveX /= mLen;
      moveZ /= mLen;
    }

    return { moveX, moveZ, desiredYaw };
  }

  private updateProjectiles(dt: number) {
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      if (p.kind === 'blade' || p.kind === 'slash') {
        p.mesh.rotation.z += dt * 18;
      }

      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      // Block projectiles hitting Spawn Gate barriers OR hostile shots entering protected Team Bases
      if (this.isTeamPrepMode) {
        const dBlue = Math.hypot(p.pos.x - this.blueZoneCenter.x, p.pos.z - this.blueZoneCenter.z);
        const dRed = Math.hypot(p.pos.x - this.redZoneCenter.x, p.pos.z - this.redZoneCenter.z);
        const hitPrepWall =
          this.startZoneTimer > 0 &&
          (Math.abs(dBlue - this.teamSpawnGateRadius) < 0.85 ||
            Math.abs(dRed - this.teamSpawnGateRadius) < 0.85);
        const hitEnemyBase =
          (p.ownerTeam === 'red' && dBlue < this.teamSpawnGateRadius - 0.15) ||
          (p.ownerTeam === 'blue' && dRed < this.teamSpawnGateRadius - 0.15);
        if (hitPrepWall || hitEnemyBase) {
          p.active = false;
          p.mesh.visible = false;
          this.spawnExplosion(p.pos, dBlue < dRed ? 0x38bdf8 : 0xef4444, 4, 6);
          continue;
        }
      }

      // Check obstacle / destructible crate / terrain collision
      let hitWall = false;
      for (const c of this.arena.colliders) {
        if (c.destroyed) continue;
        if (
          p.pos.x >= c.minX &&
          p.pos.x <= c.maxX &&
          p.pos.z >= c.minZ &&
          p.pos.z <= c.maxZ &&
          p.pos.y <= c.topY &&
          p.pos.y >= (c.bottomY ?? 0)
        ) {
          hitWall = true;
          this.handleColliderHit(c, p.damage, p.ownerId);
          break;
        }
      }
      if (!hitWall && p.pos.y <= this.arena.groundHeightAt(p.pos.x, p.pos.z) + 0.06) {
        hitWall = true;
      }
      if (hitWall) {
        const hitCol =
          p.kind === 'electric'
            ? 0x22d3ee
            : p.kind === 'blade'
            ? 0x2dd4bf
            : p.kind === 'slash'
            ? 0xa855f7
            : p.kind === 'rivet'
            ? 0x10b981
            : p.kind === 'rail'
            ? 0x38bdf8
            : 0xfbbf24;
        this.spawnExplosion(p.pos, hitCol, p.kind === 'concussion' || p.kind === 'rocket' ? 12 : 6, 9);
        this.spawnDebris(p.pos, 0x94a3b8, 2, 7);
        if (p.kind === 'concussion' || p.kind === 'rocket') {
          const splashRad = p.kind === 'concussion' ? 5.8 : 3.6;
          this.spawnShockwave(p.pos, hitCol, splashRad);
          this.damageNearbyProps(p.pos, splashRad, p.damage * 1.15, p.ownerId);
        }
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      // Check actor collision with realistic Headshot Zone check (scales when crouched)
      for (const actor of this.actors.values()) {
        if (!actor.alive || !this.isProjectileHostile(p.ownerId, p.ownerTeam, actor)) continue;
        if (
          Math.abs(p.pos.x - actor.pos.x) > 3.2 ||
          Math.abs(p.pos.z - actor.pos.z) > 3.2
        ) {
          continue;
        }
        const bodyCenterY = actor.isBoss ? 2.6 : actor.isCrouching ? 0.85 : 1.1;
        const hitRadius = (actor.isBoss ? 2.4 : actor.isCrouching ? 0.88 : 0.96) + p.radius;
        _vecB.copy(actor.pos).add(new THREE.Vector3(0, bodyCenterY, 0));
        if (p.pos.distanceTo(_vecB) <= hitRadius) {
          const attacker = this.actors.get(p.ownerId) || null;
          if (attacker) attacker.shotsHit += 1;
          if (p.kind === 'freeze') actor.freezeTimer = 2.0;
          if (p.kind === 'electric') {
            actor.empSlowTimer = Math.max(actor.empSlowTimer, 0.45);
            this.spawnLightningArc(
              p.pos,
              actor.pos.clone().add(new THREE.Vector3(0, 1.25, 0)),
              0x22d3ee,
              0.15
            );
          }

          const headHeightThreshold = actor.pos.y + (actor.isCrouching ? 1.02 : 1.32);
          const isHeadshot = !actor.isBoss && p.pos.y >= headHeightThreshold;
          const dealtDmg = isHeadshot ? Math.round(p.damage * 1.75) : p.damage;

          this.damageActor(
            actor,
            dealtDmg,
            attacker,
            p.weaponLabel || (attacker ? ROBOT_CLASSES[attacker.classId].primaryName : 'Plasma'),
            p.kind as ShotSoundKind,
            isHeadshot
          );

          if (p.kind === 'concussion' || p.kind === 'rocket') {
            const splashRad = p.kind === 'concussion' ? 5.8 : 3.6;
            const splashDmg = p.kind === 'concussion' ? 28 : 16;
            for (const other of this.actors.values()) {
              if (
                !other.alive ||
                !this.isProjectileHostile(p.ownerId, p.ownerTeam, other) ||
                other.id === actor.id
              ) {
                continue;
              }
              if (other.pos.distanceTo(p.pos) <= splashRad) {
                this.damageActor(other, splashDmg, attacker, 'Blast Splash', p.kind as ShotSoundKind);
                if (p.kind === 'concussion') {
                  const push = other.pos.clone().sub(p.pos).setY(0).normalize().multiplyScalar(15);
                  other.vel.add(push);
                }
              }
            }
            if (p.kind === 'concussion') {
              const push = actor.pos.clone().sub(p.pos).setY(0).normalize().multiplyScalar(16);
              actor.vel.add(push);
            }
            this.damageNearbyProps(p.pos, splashRad, splashDmg * 1.4, p.ownerId);
            this.spawnShockwave(p.pos, p.kind === 'concussion' ? 0xfacc15 : 0xfb923c, splashRad);
          }

          const impactCol =
            isHeadshot
              ? 0xfacc15
              : p.kind === 'electric'
              ? 0x22d3ee
              : p.kind === 'blade'
              ? 0x2dd4bf
              : p.kind === 'slash'
              ? 0xa855f7
              : p.kind === 'rivet'
              ? 0x10b981
              : p.kind === 'heavy' || p.kind === 'rocket'
              ? 0xf97316
              : p.kind === 'concussion'
              ? 0xfacc15
              : 0x38bdf8;
          this.spawnExplosion(p.pos, impactCol, isHeadshot || p.kind === 'concussion' ? 12 : 7, 9);
          if (!p.piercing) {
            p.active = false;
            p.mesh.visible = false;
          }
          break;
        }
      }
    }
  }

  private updateGrenades(dt: number) {
    const mapCfg = ARENA_MAPS[this.config.map];
    for (let i = this.grenadesList.length - 1; i >= 0; i--) {
      const g = this.grenadesList[i];
      g.fuse -= dt;
      g.vel.y -= mapCfg.gravity * 0.92 * dt;
      g.pos.addScaledVector(g.vel, dt);

      let gFloorY = this.arena.groundHeightAt(g.pos.x, g.pos.z) + 0.24;
      for (const c of this.arena.colliders) {
        if (c.destroyed) continue;
        if (
          g.pos.x >= c.minX - 0.12 &&
          g.pos.x <= c.maxX + 0.12 &&
          g.pos.z >= c.minZ - 0.12 &&
          g.pos.z <= c.maxZ + 0.12 &&
          g.pos.y >= c.topY - 0.36
        ) {
          gFloorY = Math.max(gFloorY, c.topY + 0.24);
        }
      }

      if (g.pos.y <= gFloorY) {
        g.pos.y = gFloorY;
        if (Math.abs(g.vel.y) > 2.2) {
          g.vel.y = Math.abs(g.vel.y) * 0.52;
          g.vel.x *= 0.78;
          g.vel.z *= 0.78;
          soundEngine.playGrenadeBounce();
        } else {
          g.vel.y = 0;
          g.vel.x *= 0.88;
          g.vel.z *= 0.88;
        }
      }

      // Bounce horizontally off solid obstacles
      for (const c of this.arena.colliders) {
        if (c.destroyed) continue;
        if (
          g.pos.x >= c.minX - 0.24 &&
          g.pos.x <= c.maxX + 0.24 &&
          g.pos.z >= c.minZ - 0.24 &&
          g.pos.z <= c.maxZ + 0.24 &&
          g.pos.y < c.topY - 0.18 &&
          g.pos.y > (c.bottomY ?? 0) - 0.12
        ) {
          g.vel.x *= -0.55;
          g.vel.z *= -0.55;
          g.pos.addScaledVector(g.vel, dt * 2);
          break;
        }
      }

      g.mesh.position.copy(g.pos);
      g.mesh.rotation.x += dt * 10;
      g.mesh.rotation.z += dt * 8;

      if (g.fuse <= 0) {
        const blastRad = 8.4;
        const attacker = this.actors.get(g.ownerId) || null;
        this.spawnExplosion(g.pos, 0xf97316, 32, 18);
        this.spawnDebris(g.pos, 0xfacc15, 14, 15);
        this.spawnShockwave(g.pos, 0xf97316, blastRad);
        this.spawnShockwave(g.pos, 0xfacc15, blastRad * 0.65);
        this.spawnScorchMark(g.pos, 3.6, 0x111827);
        this.addCameraShake(0.55, g.pos);
        soundEngine.playExplosion();

        for (const target of this.actors.values()) {
          if (!target.alive || !this.isProjectileHostile(g.ownerId, g.ownerTeam, target)) continue;
          const dist = target.pos.distanceTo(g.pos);
          if (dist <= blastRad) {
            const falloff = Math.max(0.28, 1 - dist / blastRad);
            this.damageActor(target, Math.round(96 * falloff), attacker, 'Frag Grenade', 'rocket');
            const push = target.pos.clone().sub(g.pos).setY(0);
            if (push.lengthSq() > 0.01) {
              push.normalize().multiplyScalar(20 * falloff);
              push.y = 6.5 * falloff;
              target.vel.add(push);
            }
          }
        }
        this.damageNearbyProps(g.pos, blastRad, 145, g.ownerId);

        this.scene.remove(g.mesh);
        g.mesh.geometry.dispose();
        (g.mesh.material as THREE.Material).dispose();
        this.grenadesList.splice(i, 1);
      }
    }
  }

  private handleColliderHit(c: ArenaBoxCollider, dmg: number, ownerId: string) {
    if (!c.destructible || c.hp === undefined || c.destroyed) return;
    c.hp -= dmg;
    const player = this.getPlayer();
    if (player && ownerId === player.id) {
      this.crosshairHitTimer = 0.12;
    }

    // Progressive damage feedback on surviving prop
    if (c.hp > 0 && c.mesh && c.maxHp) {
      const dmgRatio = 1 - c.hp / c.maxHp;
      c.mesh.rotation.z = (Math.random() - 0.5) * 0.28 * (0.4 + dmgRatio);
      c.mesh.rotation.x = (Math.random() - 0.5) * 0.2 * (0.4 + dmgRatio);
      const center = new THREE.Vector3(
        (c.minX + c.maxX) * 0.5,
        c.topY * 0.5,
        (c.minZ + c.maxZ) * 0.5
      );
      this.spawnDebris(center, c.debrisColor ?? 0x64748b, 3, 8);
      if (dmgRatio > 0.4) {
        this.spawnExplosion(center, c.explosive ? 0xf97316 : (c.debrisColor ?? 0x38bdf8), 4, 6);
      }
      return;
    }

    if (c.hp <= 0) {
      c.destroyed = true;
      c.respawnTimer = 14;
      if (c.mesh) c.mesh.visible = false;
      if (player && ownerId === player.id) {
        this.objectsDestroyed += 1;
        player.ultCharge = Math.min(100, player.ultCharge + 6);
        if (this.objectsDestroyed % 5 === 0) {
          this.setBanner(`ARENA CHAOS: ${this.objectsDestroyed} OBJECTS SHATTERED!`, 1.8);
        }
      }

      const center = new THREE.Vector3(
        (c.minX + c.maxX) * 0.5,
        c.topY * 0.5,
        (c.minZ + c.maxZ) * 0.5
      );
      const fxColor = c.debrisColor ?? (c.explosive ? 0xef4444 : 0x38bdf8);
      this.spawnExplosion(center, fxColor, c.explosive ? 34 : 22, 17);
      this.spawnDebris(center, fxColor, c.isBarrier || c.isReactor ? 16 : 12, 15);
      this.spawnShockwave(center, fxColor, c.isReactor ? 12.2 : c.explosive ? 10.2 : 5.4);
      soundEngine.playExplosion();

      if (c.explosive) {
        const blastRad = c.isReactor ? 11.5 : 9.5;
        const blastDmg = c.isReactor ? 75 : 82;
        this.spawnScorchMark(center, c.isReactor ? 4.4 : 3.5, c.isReactor ? 0x1e1b4b : 0x1f2937);
        this.addCameraShake(c.isReactor ? 0.58 : 0.48, center);
        const attacker = this.actors.get(ownerId) || null;
        for (const actor of this.actors.values()) {
          if (actor.alive && actor.pos.distanceTo(center) < blastRad) {
            this.damageActor(
              actor,
              blastDmg,
              attacker,
              c.isReactor ? 'Energy Reactor' : 'Plasma Barrel'
            );
            const push = actor.pos.clone().sub(center).setY(0);
            if (push.lengthSq() > 0.01) {
              push.normalize().multiplyScalar(c.isReactor ? 22 : 18);
              push.y = 7.5;
              actor.vel.add(push);
            }
            if (c.isReactor) {
              actor.empSlowTimer = Math.max(actor.empSlowTimer, 1.8);
            }
          }
        }
        // Chain-detonate nearby destructible props
        for (const other of this.arena.colliders) {
          if (other === c || other.destroyed || !other.destructible) continue;
          const ox = (other.minX + other.maxX) * 0.5;
          const oz = (other.minZ + other.maxZ) * 0.5;
          if (Math.hypot(ox - center.x, oz - center.z) < blastRad + 1.0) {
            this.handleColliderHit(other, 999, ownerId);
          }
        }
      }
    }
  }

  private updateTurretsAndTraps(dt: number) {
    const turretGrav = ARENA_MAPS[this.config.map].gravity;
    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const t = this.turrets[i];
      t.life -= dt;
      t.fireTimer -= dt;
      const tGround = this.arena.groundHeightAt(t.pos.x, t.pos.z) + 0.24;
      if (t.pos.y > tGround) {
        t.velY -= turretGrav * dt;
        t.pos.y = Math.max(tGround, t.pos.y + t.velY * dt);
        if (t.pos.y <= tGround) t.velY = 0;
        t.mesh.position.y = t.pos.y;
      }
      if (t.fireTimer <= 0) {
        t.fireTimer = 0.65;
        let closest: ActorState | null = null;
        let best = 24;
        for (const a of this.actors.values()) {
          if (!a.alive || !this.isProjectileHostile(t.ownerId, t.team, a) || a.invisibleTimer > 0) continue;
          const d = a.pos.distanceTo(t.pos);
          if (d < best) {
            best = d;
            closest = a;
          }
        }
        if (closest) {
          _vecC
            .copy(closest.pos)
            .add(new THREE.Vector3(0, 1.3, 0))
            .sub(t.pos.clone().add(new THREE.Vector3(0, 0.7, 0)))
            .normalize();
          t.mesh.lookAt(closest.pos.x, t.pos.y + 0.25, closest.pos.z);
          this.spawnProjectile({
            ownerId: t.ownerId,
            ownerTeam: t.team,
            origin: t.pos.clone().add(new THREE.Vector3(0, 0.7, 0)),
            dir: _vecC,
            speed: 44,
            damage: 14,
            kind: 'rivet',
            color: 0x10b981,
          });
          if (t.ownerId === (this.config.localPlayerId || 'local_player')) {
            soundEngine.playShot('turret');
          }
        }
      }
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        this.turrets.splice(i, 1);
      }
    }

    for (let i = this.traps.length - 1; i >= 0; i--) {
      const tr = this.traps[i];
      tr.life -= dt;
      tr.mesh.rotation.z += dt * 3;
      let triggered = false;
      for (const a of this.actors.values()) {
        if (!a.alive || !this.isProjectileHostile(tr.ownerId, tr.team, a)) continue;
        if (a.pos.distanceTo(tr.pos) < 2.1) {
          const attacker = this.actors.get(tr.ownerId) || null;
          this.damageActor(a, 44, attacker, 'Magnetic Trap', 'electric');
          a.empSlowTimer = 2.4;
          this.spawnLightningArc(
            tr.pos,
            a.pos.clone().add(new THREE.Vector3(0, 1.4, 0)),
            0x22d3ee,
            0.28
          );
          this.spawnShockwave(tr.pos, 0x22d3ee, 4.5);
          this.spawnExplosion(tr.pos, 0x22d3ee, 14, 11);
          if (attacker?.isPlayer || a.isPlayer) soundEngine.playAbility('emp');
          triggered = true;
          break;
        }
      }
      if (triggered || tr.life <= 0) {
        this.scene.remove(tr.mesh);
        this.traps.splice(i, 1);
      }
    }
  }

  private updateModeObjectives(dt: number) {
    if (this.matchEnded) return;

    if (this.config.mode === 'capture') {
      let blueIn = 0;
      let redIn = 0;
      for (const a of this.actors.values()) {
        if (!a.alive) continue;
        if (Math.hypot(a.pos.x, a.pos.z) < 5.4) {
          if (a.team === 'blue') blueIn++;
          else if (a.team === 'red') redIn++;
        }
      }
      if (blueIn > redIn) {
        this.captureProgress = Math.min(100, this.captureProgress + 18 * dt);
      } else if (redIn > blueIn) {
        this.captureProgress = Math.max(-100, this.captureProgress - 18 * dt);
      }
      if (this.captureProgress >= 60) this.captureOwner = 'blue';
      else if (this.captureProgress <= -60) this.captureOwner = 'red';

      if (this.captureOwner === 'blue') this.blueScore = Math.min(100, this.blueScore + 6.5 * dt);
      if (this.captureOwner === 'red') this.redScore = Math.min(100, this.redScore + 6.5 * dt);

      const mat = this.arena.captureRingMesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(
        this.captureOwner === 'blue' ? 0x38bdf8 : this.captureOwner === 'red' ? 0xef4444 : 0xfacc15
      );

      if (this.blueScore >= 100 || this.redScore >= 100) {
        const localTeam = this.config.localTeam || 'blue';
        const won = localTeam === 'blue' ? this.blueScore >= 100 : this.redScore >= 100;
        this.startMatchEndCinematic(won ? 'victory' : 'defeat');
      }
    } else if (this.config.mode === 'lastbot' || this.config.mode === 'royale') {
      const aliveList = Array.from(this.actors.values()).filter((a) => a.alive);
      const player = this.getPlayer();
      if (player && !player.alive) {
        if (this.config.mode === 'royale' && this.placementRank === null) {
          this.placementRank = aliveList.length + 1;
        }
        this.startMatchEndCinematic('defeat');
      } else if (aliveList.length <= 1 && aliveList[0]?.isPlayer) {
        if (this.config.mode === 'royale') this.placementRank = 1;
        this.startMatchEndCinematic('victory');
      }
    } else if (this.config.mode === 'rush') {
      const player = this.getPlayer();
      if (player && player.alive) {
        const cp = this.arena.rushCheckpoints[this.rushCheckpointIdx];
        if (cp && Math.hypot(player.pos.x - cp.x, player.pos.z - cp.z) < 3.4) {
          this.arena.checkpointMeshes[this.rushCheckpointIdx].visible = false;
          this.rushCheckpointIdx += 1;
          soundEngine.playPickup();
          if (this.rushCheckpointIdx >= this.arena.rushCheckpoints.length) {
            this.startMatchEndCinematic('victory');
          } else {
            this.arena.checkpointMeshes[this.rushCheckpointIdx].visible = true;
            this.setBanner(
              `CHECKPOINT ${this.rushCheckpointIdx} / ${this.arena.rushCheckpoints.length}`,
              1.4
            );
          }
        }
      }
    }
  }

  private resolveTimeExpired() {
    if (this.config.mode === 'training') return;
    if (this.config.mode === 'bosshunt' || this.config.mode === 'rush') {
      this.startMatchEndCinematic('defeat');
      return;
    }
    const localTeam = this.config.localTeam || 'blue';
    if (GAME_MODES[this.config.mode].teamBased) {
      const b = Math.round(this.blueScore);
      const r = Math.round(this.redScore);
      if (b === r) {
        if (!this.overtimeActivated) {
          this.overtimeActivated = true;
          this.timeRemaining = 60;
          this.setBanner('TIE SCORE! 60-SECOND OVERTIME!', 3.2);
          soundEngine.playBattleStart();
          return;
        }
        this.startMatchEndCinematic('draw');
        return;
      }
      const won = localTeam === 'blue' ? b > r : r > b;
      this.startMatchEndCinematic(won ? 'victory' : 'defeat');
    } else {
      const player = this.getPlayer();
      const maxKills = Math.max(...Array.from(this.actors.values()).map((a) => a.kills));
      this.startMatchEndCinematic((player?.kills ?? 0) >= maxKills ? 'victory' : 'defeat');
    }
  }

  private startMatchEndCinematic(outcome: MatchOutcome) {
    if (this.combatFrozen || this.matchEnded) return;
    this.combatFrozen = true;
    this.matchOutcome = outcome;
    this.endCinematicTimer = 2.6;
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.touchFire = false;
    if (document.pointerLockElement) document.exitPointerLock?.();
    for (const p of this.projectiles) {
      p.active = false;
      p.mesh.visible = false;
    }
    soundEngine.playMatchEnd(outcome === 'victory');
    this.emitHud();
  }

  private finishMatch(outcome: MatchOutcome) {
    if (this.matchEnded) return;
    this.matchEnded = true;
    this.combatFrozen = true;
    this.matchOutcome = outcome;
    const victory = outcome === 'victory';
    if (document.pointerLockElement) document.exitPointerLock?.();

    const player = this.getPlayer();
    const kills = player?.kills ?? 0;
    const deaths = player?.deaths ?? 0;
    const assists = player?.assists ?? 0;
    const headshots = player?.headshots ?? 0;
    const shotsFired = player?.shotsFired ?? 0;
    const shotsHit = player?.shotsHit ?? 0;
    const accuracy = shotsFired > 0 ? Math.min(100, Math.round((shotsHit / shotsFired) * 100)) : 0;
    const dmg = Math.round(player?.damageDealt ?? 0);
    const durationPlayed = Math.max(
      1,
      Math.round(this.initialDurationSeconds - this.timeRemaining + (this.overtimeActivated ? 60 : 0))
    );

    const scoreboard: SquadMemberSummary[] = Array.from(this.actors.values())
      .map((a) => ({
        id: a.id,
        name: a.name,
        classId: a.classId,
        team: a.team,
        isPlayer: a.isPlayer,
        hp: Math.round(a.hp),
        maxHp: a.maxHp,
        alive: a.alive,
        respawnTimer: a.respawnTimer,
        kills: a.kills,
        deaths: a.deaths,
        assists: a.assists,
        headshots: a.headshots,
        damageDealt: Math.round(a.damageDealt),
        shotsFired: a.shotsFired,
        shotsHit: a.shotsHit,
      }))
      .sort((a, b) => b.kills - a.kills || b.assists - a.assists || b.damageDealt - a.damageDealt);

    const mvpPlayerId = scoreboard[0]?.id ?? player?.id ?? 'local_player';

    const destructionBonusCoins = this.objectsDestroyed * 8;
    const xpEarned = (victory ? 180 + kills * 25 : 75 + kills * 18) + this.objectsDestroyed * 10;
    const coinsEarned = victory ? 120 + kills * 15 : 45 + kills * 10;
    const mmrDelta =
      this.config.mode === 'training' ? 0 : victory ? 24 + kills * 2 : outcome === 'draw' ? 4 : -14;

    const aliveSurvivors = Array.from(this.actors.values()).filter((a) => a.alive).length;
    const finalPlacement =
      this.config.mode === 'royale'
        ? this.placementRank ?? (victory ? 1 : Math.max(2, aliveSurvivors))
        : undefined;

    this.callbacks.onMatchEnd(
      {
        victory,
        outcome,
        mode: this.config.mode,
        map: this.config.map,
        robotClass: this.config.playerClass,
        kills,
        deaths,
        assists,
        headshots,
        accuracy,
        damageDealt: dmg,
        objectsDestroyed: this.objectsDestroyed,
        destructionBonusCoins,
        objectivesCompleted:
          this.config.mode === 'rush' ? this.rushCheckpointIdx : Math.round(this.blueScore),
        durationPlayed,
        xpEarned,
        coinsEarned,
        mmrDelta,
        blueScore: Math.round(this.blueScore),
        redScore: Math.round(this.redScore),
        mvpPlayerId,
        scoreboard,
        isMultiplayer: this.config.isMultiplayer,
        placementRank: finalPlacement,
        totalCombatants: this.isRoyaleMode ? this.actors.size : undefined,
      },
      this.abilitiesUsed
    );
  }

  private updateCamera(dt: number) {
    const player = this.getPlayer();
    if (!player) return;

    this.pitchRecoilOffset = Math.max(0, this.pitchRecoilOffset - dt * 0.16);

    // End Cinematic Orbital Camera on Winning Team MVP
    if (this.combatFrozen && this.matchOutcome) {
      const localTeam = this.config.localTeam || 'blue';
      const winTeam =
        this.matchOutcome === 'victory'
          ? localTeam
          : this.matchOutcome === 'defeat'
          ? localTeam === 'blue'
            ? 'red'
            : 'blue'
          : null;
      const winTeamCandidates = winTeam
        ? Array.from(this.actors.values())
            .filter((a) => a.team === winTeam)
            .sort((a, b) => b.kills - a.kills || b.damageDealt - a.damageDealt)
        : [];
      const focusTarget =
        winTeamCandidates[0] ??
        Array.from(this.actors.values())
          .filter((a) => a.alive)
          .sort((a, b) => b.kills - a.kills)[0] ??
        player;
      focusTarget.emoteTimer = Math.max(focusTarget.emoteTimer, 2.2);
      const orbitAngle = this.elapsed * 0.72;
      const orbitDist = 7.8;
      const desiredPos = new THREE.Vector3(
        focusTarget.pos.x + Math.sin(orbitAngle) * orbitDist,
        focusTarget.pos.y + 3.4,
        focusTarget.pos.z + Math.cos(orbitAngle) * orbitDist
      );
      this.camera.position.lerp(desiredPos, Math.min(1, dt * 6));
      this.camera.lookAt(focusTarget.pos.x, focusTarget.pos.y + 1.45, focusTarget.pos.z);
      if (this.aimReticleMesh) this.aimReticleMesh.visible = false;
      if (this.aimArrowMesh) this.aimArrowMesh.visible = false;
      if (this.aimGuideLine) this.aimGuideLine.visible = false;
      return;
    }

    // Spectator Camera when eliminated during 3s respawn
    if (!player.alive) {
      const aliveAlly = Array.from(this.actors.values()).find(
        (a) => a.alive && a.team === player.team && !a.isPlayer
      );
      const specCenter = aliveAlly ? aliveAlly.pos : player.pos;
      const specYaw = this.elapsed * 0.55;
      const desiredSpec = new THREE.Vector3(
        specCenter.x + Math.sin(specYaw) * 7.2,
        specCenter.y + 3.6,
        specCenter.z + Math.cos(specYaw) * 7.2
      );
      this.camera.position.lerp(desiredSpec, Math.min(1, dt * 5));
      this.camera.lookAt(specCenter.x, specCenter.y + 1.4, specCenter.z);
      if (this.aimReticleMesh) this.aimReticleMesh.visible = false;
      if (this.aimArrowMesh) this.aimArrowMesh.visible = false;
      if (this.aimGuideLine) this.aimGuideLine.visible = false;
      return;
    }

    // Smooth exponential aim damping for steady, controllable camera feel
    const aimSmooth = Math.min(1, dt * 28);
    this.camYaw = THREE.MathUtils.lerp(this.camYaw, this.targetCamYaw, aimSmooth);
    this.camPitch = THREE.MathUtils.lerp(this.camPitch, this.targetCamPitch, aimSmooth);

    if (player.skyDropping || this.combatFrozen) {
      this.scopeActive = false;
    }
    this.scopeBlend = THREE.MathUtils.lerp(
      this.scopeBlend,
      this.scopeActive ? 1 : 0,
      Math.min(1, dt * 12)
    );

    const presets: Record<CameraModeId, { dist: number; height: number; shoulder: number; fov: number }> = {
      chase: { dist: 6.2, height: 2.25, shoulder: 0.55, fov: 68 },
      shoulder: { dist: 3.55, height: 1.85, shoulder: 1.05, fov: 58 },
      tactical: { dist: 11.4, height: 6.1, shoulder: 0.0, fov: 74 },
    };
    const preset = presets[this.cameraMode];
    const introRatio =
      this.isTeamPrepMode && this.elapsed < 1.6 ? Math.pow(1 - this.elapsed / 1.6, 2) : 0;
    const crouchDrop = player.isCrouching ? 0.38 : 0;
    const baseDist =
      preset.dist + (player.dashActiveTimer > 0 ? 1.1 : 0) + introRatio * 5.6;
    const baseHeight = preset.height - crouchDrop + introRatio * 2.2;
    const baseFov =
      preset.fov +
      (player.isSprinting ? 4 : 0) +
      (player.classId === 'blaze' && player.skillActiveTimer > 0 ? 5 : 0) +
      (player.dashActiveTimer > 0 || player.ultActive ? 6 : 0);

    const targetDist = THREE.MathUtils.lerp(baseDist, 3.15, this.scopeBlend);
    const targetHeight = THREE.MathUtils.lerp(baseHeight, 1.72 - crouchDrop * 0.65, this.scopeBlend);
    const targetShoulder = THREE.MathUtils.lerp(preset.shoulder, 0.92, this.scopeBlend);
    const targetFov = THREE.MathUtils.lerp(baseFov, 36, this.scopeBlend);

    const smooth = Math.min(1, dt * 12);
    this.camDistCurrent = THREE.MathUtils.lerp(this.camDistCurrent, targetDist, smooth);
    this.camHeightCurrent = THREE.MathUtils.lerp(this.camHeightCurrent, targetHeight, smooth);
    this.camShoulderCurrent = THREE.MathUtils.lerp(this.camShoulderCurrent, targetShoulder, smooth);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dt * 12);
    this.camera.updateProjectionMatrix();

    const effPitch = THREE.MathUtils.clamp(this.camPitch - this.pitchRecoilOffset, -0.25, 0.95);
    const cosPitch = Math.cos(effPitch);
    const camForward = _vecA.set(
      -Math.sin(this.camYaw) * cosPitch,
      -Math.sin(effPitch),
      -Math.cos(this.camYaw) * cosPitch
    ).normalize();

    const camRight = _vecB.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).normalize();

    const pivot = _vecC.set(
      player.pos.x + camRight.x * this.camShoulderCurrent,
      player.pos.y + this.camHeightCurrent,
      player.pos.z + camRight.z * this.camShoulderCurrent
    );

    let pullbackT = 1.0;
    const rawCamX = pivot.x - camForward.x * this.camDistCurrent;
    const rawCamY = pivot.y - camForward.y * this.camDistCurrent;
    const rawCamZ = pivot.z - camForward.z * this.camDistCurrent;
    // Third-person indoor wall-clip protection (smooth pullback inside buildings/containers)
    for (let s = 2; s <= 8; s++) {
      const t = s / 8;
      const sx = THREE.MathUtils.lerp(pivot.x, rawCamX, t);
      const sy = THREE.MathUtils.lerp(pivot.y, rawCamY, t);
      const sz = THREE.MathUtils.lerp(pivot.z, rawCamZ, t);
      let blocked = false;
      for (const c of this.arena.colliders) {
        if (c.destroyed) continue;
        if (c.topY - (c.bottomY ?? 0) < 0.75) continue;
        if (
          sx >= c.minX - 0.18 &&
          sx <= c.maxX + 0.18 &&
          sz >= c.minZ - 0.18 &&
          sz <= c.maxZ + 0.18 &&
          sy >= (c.bottomY ?? 0) - 0.12 &&
          sy <= c.topY + 0.16
        ) {
          blocked = true;
          break;
        }
      }
      if (blocked) {
        pullbackT = Math.max(0.28, (s - 1) / 8);
        break;
      }
    }

    const camGroundMin =
      this.arena.groundHeightAt(
        THREE.MathUtils.lerp(pivot.x, rawCamX, pullbackT),
        THREE.MathUtils.lerp(pivot.z, rawCamZ, pullbackT)
      ) + 0.72;
    const desiredPos = new THREE.Vector3(
      THREE.MathUtils.lerp(pivot.x, rawCamX, pullbackT),
      Math.max(camGroundMin, THREE.MathUtils.lerp(pivot.y, rawCamY, pullbackT)),
      THREE.MathUtils.lerp(pivot.z, rawCamZ, pullbackT)
    );

    if (!this.camPosInitialized) {
      this.camera.position.copy(desiredPos);
      this.camPosInitialized = true;
    } else {
      this.camera.position.lerp(desiredPos, Math.min(1, dt * 15));
    }

    if (this.cameraShake > 0.004) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.7;
      this.camera.position.z += (Math.random() - 0.5) * this.cameraShake;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.9);
    } else {
      this.cameraShake = 0;
    }

    const lookTarget = new THREE.Vector3(
      pivot.x + camForward.x * 36,
      pivot.y + camForward.y * 36,
      pivot.z + camForward.z * 36
    );
    this.camera.lookAt(lookTarget);

    this.updateFrontAimPoint(player, camForward);
  }

  private updateFrontAimPoint(player: ActorState, camForward: THREE.Vector3) {
    const rayOrigin = this.camera.position;
    let bestT = 65;
    let lockedOnTarget = false;
    let lockedOnEnemy = false;

    for (const other of this.actors.values()) {
      if (!other.alive || !this.areHostile(player, other) || other.invisibleTimer > 0) continue;
      const center = new THREE.Vector3(
        other.pos.x,
        other.pos.y + (other.isBoss ? 2.6 : 1.1),
        other.pos.z
      );
      const toCenter = center.clone().sub(rayOrigin);
      const proj = toCenter.dot(camForward);
      if (proj < 4.0 || proj > bestT) continue;
      const closest = rayOrigin.clone().addScaledVector(camForward, proj);
      const hitRad = other.isBoss ? 2.45 : 1.15;
      if (closest.distanceTo(center) <= hitRad) {
        bestT = proj;
        lockedOnTarget = true;
        lockedOnEnemy = true;
      }
    }

    for (const c of this.arena.colliders) {
      if (c.destroyed) continue;
      const cx = (c.minX + c.maxX) * 0.5;
      const cy = ((c.bottomY ?? 0) + c.topY) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      const center = new THREE.Vector3(cx, cy, cz);
      const toC = center.sub(rayOrigin);
      const proj = toC.dot(camForward);
      if (proj < 3.5 || proj > bestT) continue;
      const sample = rayOrigin.clone().addScaledVector(camForward, proj);
      if (
        sample.x >= c.minX - 0.15 &&
        sample.x <= c.maxX + 0.15 &&
        sample.z >= c.minZ - 0.15 &&
        sample.z <= c.maxZ + 0.15 &&
        sample.y >= (c.bottomY ?? 0) - 0.15 &&
        sample.y <= c.topY + 0.25
      ) {
        bestT = proj;
        if (c.destructible) lockedOnTarget = true;
      }
    }

    if (camForward.y < -0.02) {
      for (let t = 4.0; t < bestT; t += 2.2) {
        const sx = rayOrigin.x + camForward.x * t;
        const sy = rayOrigin.y + camForward.y * t;
        const sz = rayOrigin.z + camForward.z * t;
        if (sy <= this.arena.groundHeightAt(sx, sz)) {
          bestT = t;
          break;
        }
      }
    }

    this.currentAimPoint.copy(rayOrigin).addScaledVector(camForward, bestT);
    this.currentAimLocked = lockedOnTarget;
    this.currentAimEnemyLocked = lockedOnEnemy;

    if (this.aimReticleMesh && this.aimGuideLine && this.aimArrowMesh) {
      const showGuide = player.alive && !this.matchEnded && !this.combatFrozen;
      this.aimReticleMesh.visible = showGuide;
      this.aimArrowMesh.visible = showGuide;
      this.aimGuideLine.visible = showGuide;
      if (showGuide) {
        const aimColor = lockedOnTarget ? 0xf59e0b : 0x38bdf8;
        this.aimReticleMesh.position.copy(this.currentAimPoint);
        const s = Math.max(0.55, Math.min(1.6, bestT * 0.025));
        this.aimReticleMesh.scale.setScalar(lockedOnTarget ? s * 1.35 : s);
        (this.aimReticleMesh.material as THREE.MeshBasicMaterial).color.setHex(aimColor);

        const frontOrigin = new THREE.Vector3(
          player.pos.x - Math.sin(player.rotY) * 0.72,
          player.pos.y + ROBOT_CLASSES[player.classId].hoverHeight,
          player.pos.z - Math.cos(player.rotY) * 0.72
        );
        const arrowDir = this.currentAimPoint.clone().sub(frontOrigin);
        const arrowLen = arrowDir.length();
        if (arrowLen > 0.2) {
          arrowDir.normalize();
          const tipPos = this.currentAimPoint.clone().addScaledVector(arrowDir, -0.45);
          this.aimArrowMesh.position.copy(tipPos);
          this.aimArrowMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), arrowDir);
          this.aimArrowMesh.scale.setScalar(Math.max(0.75, Math.min(1.5, s * 1.1)));
          (this.aimArrowMesh.material as THREE.MeshBasicMaterial).color.setHex(aimColor);
        }

        const posAttr = this.aimGuideLine.geometry.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, frontOrigin.x, frontOrigin.y, frontOrigin.z);
        posAttr.setXYZ(1, this.currentAimPoint.x, this.currentAimPoint.y, this.currentAimPoint.z);
        posAttr.needsUpdate = true;
        (this.aimGuideLine.material as THREE.LineBasicMaterial).color.setHex(aimColor);
      }
    }
  }

  private emitHud() {
    const player = this.getPlayer();
    if (!player) return;
    const cls = ROBOT_CLASSES[player.classId];
    const modeCfg = GAME_MODES[this.config.mode];
    const spec = this.getWeaponSpecs(player);
    const boss = this.actors.get('boss_omega');
    const aliveBots = Array.from(this.actors.values()).filter((a) => a.alive);
    const humanCount = Array.from(this.actors.values()).filter(
      (a) => a.isPlayer || a.isHumanRemote
    ).length;

    const ammoInMag = player.weaponSlot === 'primary' ? player.primaryAmmo : player.secondaryAmmo;
    const reserveAmmo = player.weaponSlot === 'primary' ? player.primaryReserve : player.secondaryReserve;
    const reloadProgress =
      player.reloading && player.reloadDuration > 0
        ? Math.min(1, Math.max(0, 1 - player.reloadTimer / player.reloadDuration))
        : 0;
    const intensityWarning =
      this.config.mode !== 'training' &&
      !this.combatFrozen &&
      (this.overtimeActivated ||
        (modeCfg.teamBased &&
          (this.blueScore >= modeCfg.scoreToWin * 0.8 ||
            this.redScore >= modeCfg.scoreToWin * 0.8)) ||
        (this.isRoyaleMode && aliveBots.length <= 5) ||
        (this.timeRemaining <= 30 && this.timeRemaining > 0));

    const summaryActors =
      this.actors.size > 24
        ? Array.from(this.actors.values())
            .sort((a, b) => Number(b.isPlayer) - Number(a.isPlayer) || b.kills - a.kills)
            .slice(0, 12)
        : Array.from(this.actors.values());

    const allRanked = Array.from(this.actors.values()).sort(
      (a, b) => b.kills - a.kills || b.assists - a.assists || b.damageDealt - a.damageDealt
    );
    const overallRank = Math.max(1, allRanked.findIndex((a) => a.id === player.id) + 1);
    const teamActors = modeCfg.teamBased
      ? allRanked.filter((a) => a.team === player.team)
      : allRanked;
    const teamRank = Math.max(1, teamActors.findIndex((a) => a.id === player.id) + 1);
    const teamSize = Math.max(1, teamActors.length);

    this.callbacks.onHudUpdate({
      hp: Math.round(player.hp),
      maxHp: player.maxHp,
      shield: Math.round(player.shield),
      maxShield: player.maxShield,
      energy: Math.round(player.energy),
      maxEnergy: player.maxEnergy,
      ultCharge: Math.round(player.ultCharge),
      ultActive: player.ultActive,
      ultRemaining: player.ultTimer,
      abilityCooldown: player.abilityCooldown,
      abilityMaxCooldown: cls.abilityCooldown,
      skillName: cls.abilityName,
      skillActive: player.skillActiveTimer > 0,
      skillActiveRemaining: player.skillActiveTimer,
      skillMaxDuration: player.skillMaxDuration || cls.abilityDuration,
      skillShieldHp: Math.round(player.skillShieldHp),
      skillMaxShieldHp: player.skillMaxShieldHp,
      secondaryCooldown: player.secondaryCooldown,
      secondaryMaxCooldown: cls.secondaryCooldown,
      dashCharges: player.dashCharges,
      maxDashCharges: cls.dashCharges,
      dashCooldown: player.dashCooldown,
      kills: player.kills,
      deaths: player.deaths,
      assists: player.assists,
      headshots: player.headshots,
      damageDealt: Math.round(player.damageDealt),
      blueScore: Math.round(this.blueScore),
      redScore: Math.round(this.redScore),
      scoreToWin: modeCfg.scoreToWin,
      timeRemaining: this.timeRemaining,
      overtimeActive: this.overtimeActivated,
      intensityWarning,
      weaponSlot: player.weaponSlot,
      weaponName: spec.name,
      ammoInMag,
      magSize: spec.magSize,
      reserveAmmo,
      reloading: player.reloading,
      reloadProgress,
      grenades: player.grenades,
      grenadeCooldown: player.grenadeCooldown,
      isSprinting: player.isSprinting,
      isCrouching: player.isCrouching,
      spawnProtection: Number(player.spawnProtectionTimer.toFixed(1)),
      teamRank,
      teamSize,
      overallRank,
      tdmDurationSeconds: this.initialDurationSeconds,
      spreadDegrees: this.getActorSpreadDeg(player),
      activePowerUp: player.activePowerUp,
      activePowerUpTimer: player.activePowerUpTimer,
      parts: { ...player.parts },
      captureProgress: this.captureProgress,
      captureOwner: this.captureOwner,
      bossHp: boss ? Math.round(boss.hp) : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
      rushCheckpoints: this.rushCheckpointIdx,
      rushTotalCheckpoints: this.arena.rushCheckpoints.length,
      zoneRadius: this.zoneRadius,
      aliveCount: aliveBots.length,
      totalCount: this.actors.size,
      skyDropping: player.skyDropping,
      skyAltitude: Math.max(0, Math.round(player.pos.y)),
      placementRank: this.placementRank,
      battleRoyaleCount: this.isRoyaleMode ? (this.royaleTotal === 50 ? 50 : 100) : undefined,
      crosshairHit: this.crosshairHitTimer > 0 || this.currentAimLocked,
      headshotHit: this.headshotHitTimer > 0,
      damageFlashTimer: this.damageFlashTimer,
      damageDirectionDeg: this.damageDirectionDeg,
      cameraMode: this.cameraMode,
      playerClass: player.classId,
      startZoneRemaining: this.startZoneTimer,
      isTeamPrepActive: this.isTeamPrepMode && this.startZoneTimer > 0,
      battleStartFlash: this.battleStartFlash,
      killAnnouncement: this.killAnnouncement,
      eliminatedBy: this.eliminatedBy,
      matchOutcome: this.matchOutcome,
      squadMembers: summaryActors.map((a) => ({
        id: a.id,
        name: a.name,
        classId: a.classId,
        team: a.team,
        isPlayer: a.isPlayer,
        hp: Math.round(a.hp),
        maxHp: a.maxHp,
        alive: a.alive,
        respawnTimer: a.alive ? 0 : Math.max(0, a.respawnTimer),
        kills: a.kills,
        deaths: a.deaths,
        assists: a.assists,
        headshots: a.headshots,
        damageDealt: Math.round(a.damageDealt),
        shotsFired: a.shotsFired,
        shotsHit: a.shotsHit,
      })),
      respawnTimer: player.alive ? 0 : player.respawnTimer,
      statusBanner: this.statusBanner,
      minimapActors: Array.from(this.actors.values())
        .filter(
          (a) =>
            a.isPlayer ||
            a.isHumanRemote ||
            (a.alive &&
              (modeCfg.teamBased && a.team === player.team
                ? true
                : a.invisibleTimer <= 0 &&
                  (!this.isRoyaleMode ||
                    Math.hypot(a.pos.x - player.pos.x, a.pos.z - player.pos.z) <= 95)))
        )
        .map((a) => ({
          id: a.id,
          x: a.pos.x,
          z: a.pos.z,
          team: a.team,
          isPlayer: a.isPlayer,
          isBoss: a.isBoss,
          alive: a.alive,
        })),
      minimapPowerUps: this.arena.powerUps
        .filter((pu) => pu.cooldown <= 0)
        .map((pu) => ({ x: pu.x, z: pu.z, type: pu.type })),
      killFeed: [...this.killFeed],
      isMultiplayer: this.config.isMultiplayer,
      connectedHumans: humanCount,
      isScoped: this.scopeActive,
      scopeZoom: Number((1 + this.scopeBlend * 0.9).toFixed(1)),
    });
  }

  // Server-authoritative multiplayer handlers
  public applyServerMatchSync(payload: {
    blueScore: number;
    redScore: number;
    timeRemaining: number;
    overtimeActive?: boolean;
    combatants?: Array<{
      id: string;
      hp: number;
      shield: number;
      alive: boolean;
      kills: number;
      deaths: number;
      assists: number;
      headshots: number;
      damageDealt: number;
      spawnProtectionSec?: number;
      respawnTimerSec?: number;
    }>;
  }) {
    this.blueScore = payload.blueScore;
    this.redScore = payload.redScore;
    this.timeRemaining = payload.timeRemaining;
    if (payload.overtimeActive && !this.overtimeActivated) {
      this.overtimeActivated = true;
      this.setBanner('TIE SCORE! 60-SECOND OVERTIME!', 3.2);
      soundEngine.playBattleStart();
    }
    if (payload.combatants) {
      for (const sc of payload.combatants) {
        const actor = this.actors.get(sc.id);
        if (!actor) continue;
        actor.hp = sc.hp;
        actor.shield = sc.shield;
        actor.alive = sc.alive;
        actor.kills = sc.kills;
        actor.deaths = sc.deaths;
        actor.assists = sc.assists;
        actor.headshots = sc.headshots;
        actor.damageDealt = sc.damageDealt;
        if (typeof sc.spawnProtectionSec === 'number') {
          actor.spawnProtectionTimer = sc.spawnProtectionSec;
        }
        if (!sc.alive && typeof sc.respawnTimerSec === 'number') {
          actor.respawnTimer = sc.respawnTimerSec;
        }
      }
    }
  }

  public setHostClient(isHost: boolean) {
    this.config.isHostClient = isHost;
  }

  public applyServerDamage(payload: {
    attackerId: string;
    targetId: string;
    damage: number;
    hp: number;
    shield: number;
    isHeadshot?: boolean;
  }) {
    const victim = this.actors.get(payload.targetId);
    const attacker = this.actors.get(payload.attackerId) || null;
    if (victim) {
      victim.hp = payload.hp;
      victim.shield = payload.shield;
      victim.hitFlash = 0.18;
      victim.lastDamageTime = this.elapsed;
      if (victim.isPlayer && payload.damage >= 3) {
        this.damageFlashTimer = 0.52;
        if (attacker) {
          const dx = attacker.pos.x - victim.pos.x;
          const dz = attacker.pos.z - victim.pos.z;
          const worldAngle = Math.atan2(-dx, -dz);
          let rel = ((worldAngle - this.camYaw) * 180) / Math.PI;
          while (rel > 180) rel -= 360;
          while (rel < -180) rel += 360;
          this.damageDirectionDeg = rel;
        }
      }
    }
    if (attacker?.isPlayer) {
      this.crosshairHitTimer = 0.16;
      if (payload.isHeadshot) this.headshotHitTimer = 0.28;
    }
  }

  public applyServerKill(payload: {
    killerId: string;
    killerName: string;
    victimId: string;
    victimName: string;
    weapon: string;
    isHeadshot?: boolean;
    blueScore: number;
    redScore: number;
    respawnSeconds?: number;
  }) {
    this.blueScore = payload.blueScore;
    this.redScore = payload.redScore;
    const victim = this.actors.get(payload.victimId);
    const killer = this.actors.get(payload.killerId) || null;
    if (victim) {
      victim.alive = false;
      victim.hp = 0;
      victim.isCrouching = false;
      victim.deaths += 1;
      victim.reloading = false;
      victim.respawnTimer = payload.respawnSeconds ?? 3.0;
      if (victim.isPlayer) {
        this.eliminatedBy = {
          killerName: payload.killerName,
          weapon: payload.weapon,
          isHeadshot: Boolean(payload.isHeadshot),
        };
      }
      const deathPos = victim.pos.clone().add(new THREE.Vector3(0, 1.3, 0));
      const accentHex = new THREE.Color(ROBOT_CLASSES[victim.classId].accentColor).getHex();
      this.spawnExplosion(deathPos, 0xf97316, 28, 16);
      this.spawnDebris(deathPos, accentHex, 14, 15);
      this.spawnShockwave(victim.pos, victim.team === 'blue' ? 0x38bdf8 : 0xf97316, 8.2);
      this.spawnScorchMark(victim.pos, 2.8, 0x0f172a);
      this.addCameraShake(0.42, victim.pos);
      soundEngine.playExplosion();
    }
    if (killer) {
      killer.kills += 1;
      killer.happyTimer = 1.6;
      if (payload.isHeadshot) killer.headshots += 1;
      if (killer.isPlayer) {
        killer.hp = Math.min(killer.maxHp, killer.hp + 50);
        killer.shield = Math.min(killer.maxShield, killer.shield + 35);
        this.setKillAnnouncement(payload.isHeadshot ? 'HEADSHOT ELIMINATION!' : 'ELIMINATION +1', 2.0);
      }
    }
    this.killFeed.unshift({
      id: `${Date.now()}_${Math.random()}`,
      killer: payload.killerName,
      victim: payload.victimName,
      weapon: payload.weapon,
      killerTeam: killer ? killer.team : 'blue',
      victimTeam: victim ? victim.team : 'red',
      isHeadshot: Boolean(payload.isHeadshot),
      timestamp: this.elapsed,
    });
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  public applyServerRespawn(payload: {
    playerId: string;
    hp: number;
    shield: number;
    spawnProtectionSec?: number;
  }) {
    const actor = this.actors.get(payload.playerId);
    if (!actor) return;
    const pri = PRIMARY_WEAPON_PROFILES[actor.classId];
    const sec = SECONDARY_SIDEARMS[actor.classId];
    const teamSide: 'blue' | 'red' = actor.team === 'red' ? 'red' : 'blue';
    const sp = this.isTeamPrepMode
      ? this.selectSafeTeamSpawn(teamSide, actor.id)
      : this.getTeamSquadSpawn(teamSide, 0);
    actor.pos.copy(sp);
    actor.pos.y = Math.max(sp.y, this.arena.groundHeightAt(sp.x, sp.z));
    actor.vel.set(0, 0, 0);
    actor.grounded = true;
    actor.hp = payload.hp;
    actor.shield = payload.shield;
    actor.alive = true;
    actor.isCrouching = false;
    actor.reloading = false;
    actor.primaryAmmo = pri.magSize;
    actor.secondaryAmmo = sec.magSize;
    actor.grenades = 2;
    actor.spawnProtectionTimer = payload.spawnProtectionSec ?? 2.0;
    if (actor.isPlayer) {
      this.eliminatedBy = null;
      this.scopeActive = false;
      this.scopeBlend = 0;
      this.camYaw = Math.atan2(sp.x, sp.z);
      this.targetCamYaw = this.camYaw;
      this.spawnShockwave(actor.pos, 0x22d3ee, 4.2);
      this.setBanner('RESPAWNED — 2s SPAWN PROTECTION ACTIVE', 1.8);
    }
  }

  public applyServerPlayerLeft(payload: { playerId: string; name?: string }) {
    const actor = this.actors.get(payload.playerId);
    if (!actor || actor.isPlayer) return;
    actor.isHumanRemote = false;
    actor.name = `${actor.name.replace(/ \[BOT\]$/, '')} [BOT]`;
    this.setBanner(`${payload.name || actor.name} DISCONNECTED — AI TAKEOVER ACTIVE`, 2.2);
  }

  public applyServerMatchEnd(payload: {
    winnerTeam: 'blue' | 'red' | 'draw';
    blueScore: number;
    redScore: number;
    durationPlayed?: number;
    mvpPlayerId?: string;
    combatants?: Array<{
      id: string;
      kills: number;
      deaths: number;
      assists: number;
      headshots: number;
      damageDealt: number;
    }>;
  }) {
    this.blueScore = payload.blueScore;
    this.redScore = payload.redScore;
    if (payload.combatants) {
      for (const sc of payload.combatants) {
        const actor = this.actors.get(sc.id);
        if (!actor) continue;
        actor.kills = sc.kills;
        actor.deaths = sc.deaths;
        actor.assists = sc.assists;
        actor.headshots = sc.headshots;
        actor.damageDealt = sc.damageDealt;
      }
    }
    const localTeam = this.config.localTeam || 'blue';
    const outcome: MatchOutcome =
      payload.winnerTeam === 'draw'
        ? 'draw'
        : payload.winnerTeam === localTeam
        ? 'victory'
        : 'defeat';
    this.startMatchEndCinematic(outcome);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDownBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    this.renderer.domElement.removeEventListener('wheel', this.onWheelBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenuBound);
    window.removeEventListener('resize', this.onResizeBound);

    this.disposeEnv();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
        const m = obj as THREE.Mesh | THREE.Line;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material?.dispose();
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
