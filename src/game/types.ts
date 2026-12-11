export type RobotClassId = 'shadow' | 'titan' | 'blaze' | 'medic';

export type MapId =
  | 'iron_dome'
  | 'bermuda_factory'
  | 'desert_ruins'
  | 'hangar_07'
  | 'neon_city'
  | 'shipyard'
  | 'sky_island'
  | 'cyber_lab'
  | 'kitchen_chaos'
  | 'toxic_jungle'
  | 'space_station'
  | 'toy_factory'
  | 'taj_courtyard'
  | 'jaipur_fort'
  | 'varanasi_ghats'
  | 'mumbai_skyline';

export type GameModeId =
  | '1v1'
  | '2v2'
  | '4v4'
  | 'ffa'
  | 'royale'
  | 'capture'
  | 'lastbot'
  | 'bosshunt'
  | 'rush'
  | 'training';

export type AIDifficulty = 'easy' | 'normal' | 'hard' | 'expert';

export type AIArchetype =
  | 'attacker'
  | 'defender'
  | 'sniper'
  | 'support'
  | 'flanker'
  | 'objective';

export type PowerUpType =
  | 'mega_laser'
  | 'freeze_bomb'
  | 'speed_boost'
  | 'shield_bubble'
  | 'emp_charge'
  | 'health_restore'
  | 'double_damage'
  | 'ult_battery';

export type CrestStyle = 'crest_shadow' | 'crest_titan' | 'crest_blaze' | 'crest_medic';
export type PaintFinish = 'classic_white' | 'titanium_silver' | 'obsidian_stealth' | 'solar_gold' | 'cobalt_blue' | 'crimson_strike';
export type WeaponSkin = 'factory_chrome' | 'carbon_orange' | 'neon_cobalt' | 'gold_champion';
export type EmoteId = 'spin_cheer' | 'wave_salute' | 'hover_flip' | 'spark_flex';

export interface RobotCustomization {
  crest: CrestStyle;
  eyeColor: string;
  paint: PaintFinish;
  boosterColor: string;
  weaponSkin: WeaponSkin;
  selectedEmote: EmoteId;
}

export interface RobotClassConfig {
  id: RobotClassId;
  name: string;
  codename: string;
  role: string;
  description: string;
  maxHp: number;
  maxShield: number;
  moveSpeed: number;
  dashCharges: number;
  dashCooldown: number;
  primaryName: string;
  primaryDamage: number;
  primaryFireRate: number; // shots per second
  primarySpeed: number;
  primaryRange: number;
  secondaryName: string;
  secondaryDamage: number;
  secondaryCooldown: number;
  abilityName: string;
  abilityDescription: string;
  abilityDuration: number;
  abilityCooldown: number;
  ultimateName: string;
  ultimateDescription: string;
  ultimateDuration: number;
  accentColor: string;
  visorColor: string;
  armorReduction: number;
  hoverHeight: number;
  bodyScale: number;
}

export interface MapConfig {
  id: MapId;
  name: string;
  subtitle: string;
  region: 'TDM Arenas' | 'Battle Royale' | 'Sci-Fi' | 'Miniature' | 'India';
  description: string;
  gravity: number;
  ambientSky: string;
  skyTopColor: string;
  fogColor: string;
  floorColor: string;
  accentColor: string;
  sunColor: string;
  wallPrimary: string;
  wallSecondary: string;
  floorStyle: 'hex' | 'tile' | 'circuit' | 'metal' | 'marble' | 'sandstone';
  hazardLabel: string;
  arenaRadius: number;
}

export interface GameModeConfig {
  id: GameModeId;
  name: string;
  shortDesc: string;
  teamBased: boolean;
  playersPerTeam: number;
  botCount: number;
  durationSeconds: number;
  scoreToWin: number;
  supportsMultiplayer: boolean;
}

export interface DestructiblePartsState {
  leftArmDamaged: boolean;
  rightArmDamaged: boolean;
  boosterDamaged: boolean;
  armorBroken: boolean;
}

export interface MinimapActor {
  id: string;
  x: number;
  z: number;
  team: 'blue' | 'red' | 'boss' | 'neutral';
  isPlayer: boolean;
  isBoss?: boolean;
  alive: boolean;
}

export interface KillFeedItem {
  id: string;
  killer: string;
  victim: string;
  weapon: string;
  killerTeam: 'blue' | 'red' | 'boss';
  victimTeam: 'blue' | 'red' | 'boss';
  isHeadshot?: boolean;
  timestamp: number;
}

export type CameraModeId = 'chase' | 'shoulder' | 'tactical';
export type WeaponSlotId = 'primary' | 'secondary';
export type MatchOutcome = 'victory' | 'defeat' | 'draw';

export interface SquadMemberSummary {
  id: string;
  name: string;
  classId: RobotClassId;
  team: 'blue' | 'red' | 'boss';
  isPlayer: boolean;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  damageDealt: number;
  shotsFired: number;
  shotsHit: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  energy: number;
  maxEnergy: number;
  ultCharge: number;
  ultActive: boolean;
  ultRemaining: number;
  abilityCooldown: number;
  abilityMaxCooldown: number;
  secondaryCooldown: number;
  secondaryMaxCooldown: number;
  dashCharges: number;
  maxDashCharges: number;
  dashCooldown: number;
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  damageDealt: number;
  blueScore: number;
  redScore: number;
  scoreToWin: number;
  timeRemaining: number;
  overtimeActive: boolean;
  intensityWarning: boolean;
  weaponSlot: WeaponSlotId;
  weaponName: string;
  ammoInMag: number;
  magSize: number;
  reserveAmmo: number;
  reloading: boolean;
  reloadProgress: number;
  grenades: number;
  grenadeCooldown: number;
  isSprinting: boolean;
  spreadDegrees: number;
  skillName: string;
  skillActive: boolean;
  skillActiveRemaining: number;
  skillMaxDuration: number;
  skillShieldHp: number;
  skillMaxShieldHp: number;
  activePowerUp: PowerUpType | null;
  activePowerUpTimer: number;
  parts: DestructiblePartsState;
  captureProgress: number; // -100 (red) to +100 (blue)
  captureOwner: 'blue' | 'red' | 'neutral';
  bossHp: number;
  bossMaxHp: number;
  rushCheckpoints: number;
  rushTotalCheckpoints: number;
  zoneRadius: number;
  aliveCount: number;
  totalCount: number;
  skyDropping: boolean;
  skyAltitude: number;
  placementRank: number | null;
  battleRoyaleCount?: 50 | 100;
  crosshairHit: boolean;
  headshotHit: boolean;
  damageFlashTimer: number;
  damageDirectionDeg: number;
  cameraMode: CameraModeId;
  playerClass: RobotClassId;
  startZoneRemaining: number;
  isTeamPrepActive: boolean;
  battleStartFlash: number;
  killAnnouncement: string | null;
  eliminatedBy: { killerName: string; weapon: string; isHeadshot: boolean } | null;
  matchOutcome: MatchOutcome | null;
  squadMembers: SquadMemberSummary[];
  respawnTimer: number;
  statusBanner: string | null;
  minimapActors: MinimapActor[];
  minimapPowerUps: { x: number; z: number; type: PowerUpType }[];
  killFeed: KillFeedItem[];
  isMultiplayer: boolean;
  connectedHumans: number;
  isScoped: boolean;
  scopeZoom: number;
  spawnProtection: number;
  isCrouching: boolean;
  teamRank: number;
  teamSize: number;
  overallRank: number;
  tdmDurationSeconds: number;
}

export interface MatchResult {
  victory: boolean;
  outcome: MatchOutcome;
  mode: GameModeId;
  map: MapId;
  robotClass: RobotClassId;
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  accuracy: number;
  damageDealt: number;
  objectsDestroyed: number;
  destructionBonusCoins: number;
  objectivesCompleted: number;
  durationPlayed: number;
  xpEarned: number;
  coinsEarned: number;
  mmrDelta: number;
  blueScore: number;
  redScore: number;
  mvpPlayerId: string;
  scoreboard: SquadMemberSummary[];
  isMultiplayer: boolean;
  placementRank?: number;
  totalCombatants?: number;
}

export type RankTier =
  | 'Sepoy (Sipahi)'
  | 'Lance Naik'
  | 'Naik'
  | 'Havildar'
  | 'Naib Subedar'
  | 'Subedar'
  | 'Subedar Major'
  | 'Lieutenant'
  | 'Captain'
  | 'Major'
  | 'Lieutenant Colonel'
  | 'Colonel'
  | 'Brigadier'
  | 'Major General'
  | 'Lieutenant General'
  | 'General'
  | 'Field Marshal';

export interface DailyMission {
  id: string;
  title: string;
  target: number;
  progress: number;
  rewardCoins: number;
  rewardXp: number;
  claimed: boolean;
  metric: 'kills' | 'matches' | 'wins' | 'damage' | 'abilities' | 'destroy';
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  rewardCoins: number;
}

export interface SeasonPassTier {
  tier: number;
  xpRequired: number;
  label: string;
  rewardType: 'coins' | 'paint' | 'weaponSkin' | 'emote';
  rewardCoins?: number;
  paintId?: PaintFinish;
  weaponSkinId?: WeaponSkin;
  emoteId?: EmoteId;
}

export interface PrivacySettings {
  anonymousOnlineName: boolean;
  streamerMode: boolean;
  allowPublicMatchmaking: boolean;
  blockedNames: string[];
}

export type ControlSchemeMode = 'auto' | 'touch' | 'desktop';
export type TouchButtonSize = 'compact' | 'medium' | 'large';
export type TouchControlId =
  | 'move'
  | 'fire'
  | 'scope'
  | 'alt'
  | 'skill'
  | 'dash'
  | 'fly'
  | 'crouch'
  | 'ult'
  | 'camera'
  | 'swap'
  | 'reload'
  | 'grenade';

export interface TouchButtonPos {
  x: number;
  y: number;
}

export interface KeyBindings {
  forward: string;
  backward: string;
  left: string;
  right: string;
  jump: string;
  crouch: string;
  dash: string;
  ability: string;
  ultimate: string;
  camera: string;
  scope: string;
  emote: string;
}

export interface ControlsConfig {
  mode: ControlSchemeMode;
  mouseSensitivity: number;
  touchSensitivity: number;
  scopeSensitivity: number;
  invertY: boolean;
  touchLeftHanded: boolean;
  touchButtonSize: TouchButtonSize;
  touchOpacity: number;
  hudOpacity?: number;
  touchScales?: Partial<Record<TouchControlId, number>>;
  touchOpacities?: Partial<Record<TouchControlId, number>>;
  touchHidden?: Partial<Record<TouchControlId, boolean>>;
  autoFireOnLock: boolean;
  requireLandscapeOnMobile: boolean;
  keyBindings: KeyBindings;
  touchPositions: Record<TouchControlId, TouchButtonPos>;
}

export interface SpecificGameIds {
  tdmId: string;
  royaleId: string;
  competitiveId: string;
  externalId: string;
  squadTag: string;
}

export interface PlayerProgression {
  gameId: string;
  playerName: string;
  nameCustomized: boolean;
  nameCustomizedAt: string | null;
  profileBio: string;
  profileRegion: string;
  favoriteMode: GameModeId;
  specificGameIds: SpecificGameIds;
  linkedAccountUid: string | null;
  linkedAccountEmail: string | null;
  linkedProviders: string[];
  lastCloudSyncAt: string | null;
  xp: number;
  level: number;
  coins: number;
  mmr: number;
  seasonXp: number;
  claimedPassTiers: number[];
  lastDailyClaimDate: string | null;
  loginStreak: number;
  totalWins: number;
  totalKills: number;
  totalMatches: number;
  totalDamage: number;
  totalDestroyedObjects: number;
  unlockedPaints: PaintFinish[];
  unlockedWeaponSkins: WeaponSkin[];
  unlockedEmotes: EmoteId[];
  missions: DailyMission[];
  achievements: Achievement[];
  customization: Record<RobotClassId, RobotCustomization>;
  selectedClass: RobotClassId;
  destructiblePartsEnabled: boolean;
  graphicsQuality: 'low' | 'medium' | 'high';
  soundVolume: number;
  muted: boolean;
  showTouchControls: boolean;
  controls: ControlsConfig;
  privacy: PrivacySettings;
}

export interface MultiplayerPlayer {
  id: string;
  name: string;
  gameId?: string;
  mmr?: number;
  level?: number;
  robotClass: RobotClassId;
  team: 'blue' | 'red';
  ready: boolean;
  isHost: boolean;
  customization: RobotCustomization;
  x?: number;
  y?: number;
  z?: number;
  rotY?: number;
  hp?: number;
  shield?: number;
  alive?: boolean;
  kills?: number;
  deaths?: number;
}

export interface MultiplayerRoomState {
  code: string;
  mode: GameModeId;
  map: MapId;
  brCount?: 50 | 100;
  tdmDurationMinutes?: 5 | 7 | 10;
  region?: string;
  avgMmr?: number;
  countdownSeconds?: number | null;
  fillWithBots: boolean;
  botDifficulty: AIDifficulty;
  destructibleParts: boolean;
  isPrivate: boolean;
  locked: boolean;
  status: 'lobby' | 'playing' | 'ended';
  players: MultiplayerPlayer[];
}

export interface PublicLobbyListing {
  code: string;
  mode: GameModeId;
  map: MapId;
  brCount: 50 | 100;
  tdmDurationMinutes?: 5 | 7 | 10;
  region: string;
  avgMmr: number;
  players: number;
  maxPlayers: number;
  hostName: string;
}

export interface LobbyChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  ts: number;
}

export interface FriendSnapshot {
  uid: string;
  gameId: string;
  playerName: string;
  level: number;
  mmr: number;
  selectedClass: RobotClassId;
  region: string;
}

export interface FriendRequestRecord {
  requestId: string;
  fromUid: string;
  fromGameId: string;
  fromName: string;
  fromLevel: number;
  fromMmr: number;
  fromClass: RobotClassId;
  fromRegion: string;
  toUid: string;
  toGameId: string;
  toName: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: string;
  updatedAt?: string;
}

export interface FriendshipRecord {
  pairId: string;
  users: [string, string];
  friend: FriendSnapshot;
  requestId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface FriendPresenceInfo {
  gameId: string;
  status: 'offline' | 'online' | 'in_lobby' | 'in_match';
  roomCode?: string;
  mode?: GameModeId;
  map?: MapId;
  roomLocked?: boolean;
}

export interface IncomingRoomInvite {
  id: string;
  fromGameId: string;
  fromName: string;
  roomCode: string;
  mode: GameModeId;
  map: MapId;
  receivedAt: number;
}
