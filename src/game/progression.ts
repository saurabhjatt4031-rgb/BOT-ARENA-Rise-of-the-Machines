import {
  DEFAULT_CUSTOMIZATIONS,
  INITIAL_ACHIEVEMENTS,
  INITIAL_MISSIONS,
  SEASON_PASS_TIERS,
} from './constants';
import {
  ControlsConfig,
  CrestStyle,
  GameModeId,
  MatchResult,
  PlayerProgression,
  RobotClassId,
  SpecificGameIds,
} from './types';

const STORAGE_KEY = 'bot_arena_rise_of_machines_v1';

export function createDefaultControls(): ControlsConfig {
  return {
    mode: 'auto',
    mouseSensitivity: 0.75,
    touchSensitivity: 0.85,
    scopeSensitivity: 0.55,
    invertY: false,
    touchLeftHanded: false,
    touchButtonSize: 'medium',
    touchOpacity: 0.62,
    hudOpacity: 0.78,
    touchScales: {},
    touchOpacities: {},
    touchHidden: {},
    autoFireOnLock: false,
    requireLandscapeOnMobile: true,
    keyBindings: {
      forward: 'KeyW',
      backward: 'KeyS',
      left: 'KeyA',
      right: 'KeyD',
      jump: 'Space',
      crouch: 'KeyZ',
      dash: 'ShiftLeft',
      ability: 'KeyQ',
      ultimate: 'KeyE',
      camera: 'KeyC',
      scope: 'KeyV',
      emote: 'KeyF',
    },
    touchPositions: {
      move: { x: 11, y: 74 },
      fire: { x: 88, y: 72 },
      scope: { x: 75, y: 66 },
      alt: { x: 77, y: 82 },
      skill: { x: 76, y: 51 },
      dash: { x: 91, y: 50 },
      fly: { x: 94, y: 81 },
      crouch: { x: 85, y: 88 },
      ult: { x: 84, y: 37 },
      camera: { x: 93, y: 26 },
      swap: { x: 24, y: 85 },
      reload: { x: 67, y: 84 },
      grenade: { x: 23, y: 68 },
    },
  };
}

export function formatKeyCodeLabel(code: string): string {
  if (!code) return '?';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift';
  if (code === 'ControlLeft' || code === 'ControlRight') return 'Ctrl';
  if (code === 'AltLeft' || code === 'AltRight') return 'Alt';
  if (code === 'Space') return 'Space';
  if (code.startsWith('Arrow')) return code.slice(5);
  return code;
}

export function xpForLevel(level: number): number {
  return 300 + (level - 1) * 150;
}

export function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function sanitizeCallsign(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
  return cleaned.length >= 2 ? cleaned : 'Pilot';
}

export function sanitizeSpecificId(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_\-# ]/g, '')
    .trim()
    .slice(0, 32);
}

export function sanitizeBio(raw: string): string {
  return String(raw || '')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, 140);
}

export function sanitizeRegion(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .trim()
    .slice(0, 32);
  return cleaned.length >= 2 ? cleaned : 'Global';
}

export function generatePlayerGameId(): string {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

export function isValidGameIdFormat(id: string): boolean {
  return /^[0-9]{9}$/.test(String(id || '').trim());
}

export function createDefaultSpecificGameIds(gameId: string): SpecificGameIds {
  const shortTail = gameId.slice(-4);
  return {
    tdmId: `TDM-${shortTail}`,
    royaleId: `SKY-${shortTail}`,
    competitiveId: '',
    externalId: '',
    squadTag: 'BOT',
  };
}

export function getOnlineDisplayName(prog: PlayerProgression): string {
  if (prog.privacy?.anonymousOnlineName) {
    return `Pilot-${Math.floor(1000 + (prog.level * 137 + prog.mmr) % 8999)}`;
  }
  return sanitizeCallsign(prog.playerName);
}

export function lockPermanentPlayerName(
  prev: PlayerProgression,
  desiredRaw: string
): { next: PlayerProgression; lockedNow: boolean; error?: string } {
  if (prev.nameCustomized) {
    return {
      next: prev,
      lockedNow: false,
      error: 'Player name can only be customized once per profile.',
    };
  }
  const clean = String(desiredRaw || '')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
  if (clean.length < 2) {
    return {
      next: prev,
      lockedNow: false,
      error: 'Enter 2 to 20 characters using letters, numbers, spaces, _ or -.',
    };
  }
  const next: PlayerProgression = {
    ...prev,
    playerName: clean,
    nameCustomized: true,
    nameCustomizedAt: new Date().toISOString(),
  };
  saveProgression(next);
  return { next, lockedNow: true };
}

export function mergeLocalAndCloudProgression(
  local: PlayerProgression,
  cloud: PlayerProgression
): PlayerProgression {
  const unlockedPaints = Array.from(
    new Set([...cloud.unlockedPaints, ...local.unlockedPaints])
  );
  const unlockedWeaponSkins = Array.from(
    new Set([...cloud.unlockedWeaponSkins, ...local.unlockedWeaponSkins])
  );
  const unlockedEmotes = Array.from(
    new Set([...cloud.unlockedEmotes, ...local.unlockedEmotes])
  );
  const claimedPassTiers = Array.from(
    new Set([...cloud.claimedPassTiers, ...local.claimedPassTiers])
  );

  // Preserve cloud's one-time name lock if already used; otherwise allow local's locked name
  const cloudLocked = cloud.nameCustomized;
  const localLocked = !cloudLocked && local.nameCustomized;

  const mergedMissions = cloud.missions.map((cm) => {
    const lm = local.missions.find((m) => m.id === cm.id);
    if (!lm) return cm;
    return {
      ...cm,
      progress: Math.min(cm.target, Math.max(cm.progress, lm.progress)),
      claimed: cm.claimed || lm.claimed,
    };
  });

  const mergedAchs = cloud.achievements.map((ca) => {
    const la = local.achievements.find((a) => a.id === ca.id);
    return la ? { ...ca, unlocked: ca.unlocked || la.unlocked } : ca;
  });

  return {
    ...cloud,
    playerName: cloudLocked
      ? cloud.playerName
      : localLocked
      ? local.playerName
      : cloud.playerName,
    nameCustomized: cloud.nameCustomized || local.nameCustomized,
    nameCustomizedAt: cloud.nameCustomizedAt ?? local.nameCustomizedAt,
    xp: Math.max(cloud.xp, local.xp),
    level: Math.max(cloud.level, local.level),
    coins: cloud.coins + (local.totalMatches > 0 ? local.coins : 0),
    mmr: Math.max(cloud.mmr, local.mmr),
    seasonXp: Math.max(cloud.seasonXp, local.seasonXp),
    totalWins: cloud.totalWins + local.totalWins,
    totalKills: cloud.totalKills + local.totalKills,
    totalMatches: cloud.totalMatches + local.totalMatches,
    totalDamage: cloud.totalDamage + local.totalDamage,
    totalDestroyedObjects: cloud.totalDestroyedObjects + local.totalDestroyedObjects,
    unlockedPaints,
    unlockedWeaponSkins,
    unlockedEmotes,
    claimedPassTiers,
    missions: mergedMissions,
    achievements: mergedAchs,
    specificGameIds: {
      tdmId: cloud.specificGameIds.tdmId || local.specificGameIds.tdmId,
      royaleId: cloud.specificGameIds.royaleId || local.specificGameIds.royaleId,
      competitiveId: cloud.specificGameIds.competitiveId || local.specificGameIds.competitiveId,
      externalId: cloud.specificGameIds.externalId || local.specificGameIds.externalId,
      squadTag: cloud.specificGameIds.squadTag || local.specificGameIds.squadTag,
    },
    controls: local.controls,
    showTouchControls: local.showTouchControls,
  };
}

export function createInitialProgression(): PlayerProgression {
  const gameId = generatePlayerGameId();
  return {
    gameId,
    playerName: 'Pilot-' + Math.floor(100 + Math.random() * 899),
    nameCustomized: false,
    nameCustomizedAt: null,
    profileBio: 'Ready for arena combat.',
    profileRegion: 'India',
    favoriteMode: '4v4' as GameModeId,
    specificGameIds: createDefaultSpecificGameIds(gameId),
    linkedAccountUid: null,
    linkedAccountEmail: null,
    linkedProviders: [],
    lastCloudSyncAt: null,
    xp: 0,
    level: 1,
    coins: 550,
    mmr: 1000,
    seasonXp: 0,
    claimedPassTiers: [],
    lastDailyClaimDate: null,
    loginStreak: 0,
    totalWins: 0,
    totalKills: 0,
    totalMatches: 0,
    totalDamage: 0,
    totalDestroyedObjects: 0,
    unlockedPaints: ['classic_white'],
    unlockedWeaponSkins: ['factory_chrome'],
    unlockedEmotes: ['spin_cheer'],
    missions: INITIAL_MISSIONS.map((m) => ({ ...m })),
    achievements: INITIAL_ACHIEVEMENTS.map((a) => ({ ...a })),
    customization: JSON.parse(JSON.stringify(DEFAULT_CUSTOMIZATIONS)),
    selectedClass: 'blaze',
    destructiblePartsEnabled: false,
    graphicsQuality: 'high',
    soundVolume: 0.45,
    muted: false,
    showTouchControls:
      typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0),
    controls: createDefaultControls(),
    privacy: {
      anonymousOnlineName: false,
      streamerMode: false,
      allowPublicMatchmaking: true,
      blockedNames: [],
    },
  };
}

export function loadProgression(): PlayerProgression {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProgression();
    const parsed = JSON.parse(raw) as Partial<PlayerProgression>;
    const base = createInitialProgression();

    // Ensure any newly added missions/achievements are merged cleanly
    const existingMissionIds = new Set((parsed.missions || []).map((m) => m.id));
    const mergedMissions = [
      ...(parsed.missions || []),
      ...base.missions.filter((m) => !existingMissionIds.has(m.id)),
    ];

    const existingAchIds = new Set((parsed.achievements || []).map((a) => a.id));
    const mergedAchs = [
      ...(parsed.achievements || []),
      ...base.achievements.filter((a) => !existingAchIds.has(a.id)),
    ];

    const mapLegacyClass = (rawClass: unknown): RobotClassId => {
      const val = String(rawClass ?? '');
      if (val === 'shadow' || val === 'phantom') return 'shadow';
      if (val === 'titan' || val === 'tank') return 'titan';
      if (val === 'medic' || val === 'engineer') return 'medic';
      return 'blaze';
    };
    const mapLegacyCrest = (rawCrest: unknown, fallback: CrestStyle): CrestStyle => {
      const val = String(rawCrest ?? '');
      if (val === 'crest_shadow' || val === 'hood_phantom') return 'crest_shadow';
      if (val === 'crest_titan' || val === 'horned_titan') return 'crest_titan';
      if (val === 'crest_medic' || val === 'rack_engineer') return 'crest_medic';
      if (val === 'crest_blaze' || val === 'standard' || val === 'fin_sniper' || val === 'coil_volt') {
        return 'crest_blaze';
      }
      return fallback;
    };

    const safeSelectedClass = mapLegacyClass(parsed.selectedClass);
    const parsedCust = (parsed.customization || {}) as Record<string, Partial<PlayerProgression['customization']['blaze']>>;
    const normalizedCustomization = {
      shadow: {
        ...base.customization.shadow,
        ...(parsedCust.shadow || parsedCust.phantom || {}),
        crest: mapLegacyCrest((parsedCust.shadow || parsedCust.phantom)?.crest, base.customization.shadow.crest),
      },
      titan: {
        ...base.customization.titan,
        ...(parsedCust.titan || parsedCust.tank || {}),
        crest: mapLegacyCrest((parsedCust.titan || parsedCust.tank)?.crest, base.customization.titan.crest),
      },
      blaze: {
        ...base.customization.blaze,
        ...(parsedCust.blaze || parsedCust.scout || {}),
        crest: mapLegacyCrest((parsedCust.blaze || parsedCust.scout)?.crest, base.customization.blaze.crest),
      },
      medic: {
        ...base.customization.medic,
        ...(parsedCust.medic || parsedCust.engineer || {}),
        crest: mapLegacyCrest((parsedCust.medic || parsedCust.engineer)?.crest, base.customization.medic.crest),
      },
    };

    const parsedControls = parsed.controls;
    const stableGameId = isValidGameIdFormat(String(parsed.gameId || ''))
      ? String(parsed.gameId)
      : base.gameId;
    const defaultIds = createDefaultSpecificGameIds(stableGameId);
    const parsedIds = (parsed.specificGameIds || {}) as Partial<SpecificGameIds>;
    return {
      ...base,
      ...parsed,
      gameId: stableGameId,
      selectedClass: safeSelectedClass,
      playerName: sanitizeCallsign(parsed.playerName ?? base.playerName),
      nameCustomized: Boolean(parsed.nameCustomized),
      nameCustomizedAt: parsed.nameCustomizedAt ?? null,
      profileBio: sanitizeBio(parsed.profileBio ?? base.profileBio),
      profileRegion: sanitizeRegion(parsed.profileRegion ?? base.profileRegion),
      favoriteMode: parsed.favoriteMode || base.favoriteMode,
      specificGameIds: {
        tdmId: sanitizeSpecificId(parsedIds.tdmId ?? defaultIds.tdmId) || defaultIds.tdmId,
        royaleId: sanitizeSpecificId(parsedIds.royaleId ?? defaultIds.royaleId) || defaultIds.royaleId,
        competitiveId: sanitizeSpecificId(parsedIds.competitiveId ?? ''),
        externalId: sanitizeSpecificId(parsedIds.externalId ?? ''),
        squadTag: sanitizeSpecificId(parsedIds.squadTag ?? defaultIds.squadTag) || defaultIds.squadTag,
      },
      linkedAccountUid: parsed.linkedAccountUid ?? null,
      linkedAccountEmail: parsed.linkedAccountEmail ?? null,
      linkedProviders: Array.isArray(parsed.linkedProviders) ? parsed.linkedProviders.slice(0, 4) : [],
      lastCloudSyncAt: parsed.lastCloudSyncAt ?? null,
      customization: normalizedCustomization,
      controls: {
        ...base.controls,
        ...(parsedControls || {}),
        mouseSensitivity: Math.max(0.2, Math.min(2.0, Number(parsedControls?.mouseSensitivity ?? base.controls.mouseSensitivity))),
        touchSensitivity: Math.max(0.2, Math.min(2.0, Number(parsedControls?.touchSensitivity ?? base.controls.touchSensitivity))),
        scopeSensitivity: Math.max(0.2, Math.min(1.5, Number(parsedControls?.scopeSensitivity ?? base.controls.scopeSensitivity))),
        touchOpacity: Math.max(0.15, Math.min(1.0, Number(parsedControls?.touchOpacity ?? base.controls.touchOpacity))),
        hudOpacity: Math.max(0.2, Math.min(1.0, Number(parsedControls?.hudOpacity ?? base.controls.hudOpacity ?? 0.78))),
        touchScales: {
          ...(parsedControls?.touchScales || {}),
        },
        touchOpacities: {
          ...(parsedControls?.touchOpacities || {}),
        },
        touchHidden: {
          ...(parsedControls?.touchHidden || {}),
        },
        keyBindings: {
          ...base.controls.keyBindings,
          ...(parsedControls?.keyBindings || {}),
        },
        touchPositions: {
          ...base.controls.touchPositions,
          ...(parsedControls?.touchPositions || {}),
        },
      },
      privacy: {
        ...base.privacy,
        ...(parsed.privacy || {}),
        blockedNames: Array.isArray(parsed.privacy?.blockedNames)
          ? parsed.privacy.blockedNames.slice(0, 50).map((n) => sanitizeCallsign(n))
          : [],
      },
      missions: mergedMissions.length ? mergedMissions : base.missions,
      achievements: mergedAchs.length ? mergedAchs : base.achievements,
      claimedPassTiers: Array.isArray(parsed.claimedPassTiers) ? parsed.claimedPassTiers : [],
    };
  } catch {
    return createInitialProgression();
  }
}

export function saveProgression(prog: PlayerProgression): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prog));
  } catch {
    // ignore quota errors
  }
}

export function resetLocalProgression(): PlayerProgression {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  const fresh = createInitialProgression();
  saveProgression(fresh);
  return fresh;
}

export function claimDailySupplyCrate(prev: PlayerProgression): {
  next: PlayerProgression;
  coinsAwarded: number;
  xpAwarded: number;
} {
  const today = getTodayKey();
  if (prev.lastDailyClaimDate === today) {
    return { next: prev, coinsAwarded: 0, xpAwarded: 0 };
  }
  const streak = prev.loginStreak + 1;
  const coinsAwarded = 150 + Math.min(5, streak) * 50;
  const xpAwarded = 120 + Math.min(5, streak) * 30;

  const next: PlayerProgression = {
    ...prev,
    coins: prev.coins + coinsAwarded,
    xp: prev.xp + xpAwarded,
    seasonXp: prev.seasonXp + xpAwarded,
    loginStreak: streak,
    lastDailyClaimDate: today,
  };
  while (next.xp >= xpForLevel(next.level)) {
    next.xp -= xpForLevel(next.level);
    next.level += 1;
    next.coins += 120;
  }
  saveProgression(next);
  return { next, coinsAwarded, xpAwarded };
}

export function claimSeasonPassTier(
  prev: PlayerProgression,
  tierNumber: number
): PlayerProgression {
  const tierDef = SEASON_PASS_TIERS.find((t) => t.tier === tierNumber);
  if (!tierDef) return prev;
  if (prev.seasonXp < tierDef.xpRequired || prev.claimedPassTiers.includes(tierNumber)) {
    return prev;
  }
  const next: PlayerProgression = JSON.parse(JSON.stringify(prev));
  next.claimedPassTiers.push(tierNumber);
  if (tierDef.rewardType === 'coins' && tierDef.rewardCoins) {
    next.coins += tierDef.rewardCoins;
  } else if (tierDef.rewardType === 'paint' && tierDef.paintId) {
    if (!next.unlockedPaints.includes(tierDef.paintId)) {
      next.unlockedPaints.push(tierDef.paintId);
    }
  } else if (tierDef.rewardType === 'weaponSkin' && tierDef.weaponSkinId) {
    if (!next.unlockedWeaponSkins.includes(tierDef.weaponSkinId)) {
      next.unlockedWeaponSkins.push(tierDef.weaponSkinId);
    }
  } else if (tierDef.rewardType === 'emote' && tierDef.emoteId) {
    if (!next.unlockedEmotes.includes(tierDef.emoteId)) {
      next.unlockedEmotes.push(tierDef.emoteId);
    }
  }
  saveProgression(next);
  return next;
}

export function applyMatchRewards(
  prev: PlayerProgression,
  result: MatchResult,
  abilitiesUsed: number
): PlayerProgression {
  const next: PlayerProgression = JSON.parse(JSON.stringify(prev));
  next.totalMatches += 1;
  next.totalKills += result.kills;
  next.totalDamage += Math.round(result.damageDealt);
  next.totalDestroyedObjects += result.objectsDestroyed;
  if (result.victory) next.totalWins += 1;

  next.coins += result.coinsEarned + result.destructionBonusCoins;
  next.xp += result.xpEarned;
  next.seasonXp += result.xpEarned;
  next.mmr = Math.max(500, next.mmr + result.mmrDelta);

  while (next.xp >= xpForLevel(next.level)) {
    next.xp -= xpForLevel(next.level);
    next.level += 1;
    next.coins += 120;
  }

  for (const m of next.missions) {
    if (m.claimed) continue;
    if (m.metric === 'kills') m.progress = Math.min(m.target, m.progress + result.kills);
    if (m.metric === 'wins' && result.victory) m.progress = Math.min(m.target, m.progress + 1);
    if (m.metric === 'matches') m.progress = Math.min(m.target, m.progress + 1);
    if (m.metric === 'damage')
      m.progress = Math.min(m.target, m.progress + Math.round(result.damageDealt));
    if (m.metric === 'abilities') m.progress = Math.min(m.target, m.progress + abilitiesUsed);
    if (m.metric === 'destroy')
      m.progress = Math.min(m.target, m.progress + result.objectsDestroyed);
  }

  for (const ach of next.achievements) {
    if (ach.unlocked) continue;
    if (ach.id === 'ach_first_blood' && next.totalKills >= 1) {
      ach.unlocked = true;
      next.coins += ach.rewardCoins;
    }
    if (ach.id === 'ach_victor' && next.totalWins >= 1) {
      ach.unlocked = true;
      next.coins += ach.rewardCoins;
    }
    if (ach.id === 'ach_veteran' && next.totalKills >= 25) {
      ach.unlocked = true;
      next.coins += ach.rewardCoins;
    }
    if (ach.id === 'ach_demolition' && next.totalDestroyedObjects >= 15) {
      ach.unlocked = true;
      next.coins += ach.rewardCoins;
    }
  }

  saveProgression(next);
  return next;
}
