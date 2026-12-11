import crypto from 'crypto';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_ROOMS = 400;
const ROOM_IDLE_MS = 2 * 60 * 60 * 1000;

const VALID_MODES = new Set(['1v1', '2v2', '4v4', 'ffa', 'royale', 'capture', 'bosshunt']);
const TEAM_MODES = new Set(['1v1', '2v2', '4v4', 'capture', 'bosshunt']);
const VALID_MAPS = new Set([
  'iron_dome',
  'bermuda_factory',
  'desert_ruins',
  'hangar_07',
  'neon_city',
  'shipyard',
  'sky_island',
  'cyber_lab',
  'taj_courtyard',
  'jaipur_fort',
  'varanasi_ghats',
  'mumbai_skyline',
  'kitchen_chaos',
  'toxic_jungle',
  'space_station',
  'toy_factory',
]);
const VALID_CLASSES = new Set(['shadow', 'titan', 'blaze', 'medic']);
const CLASS_STATS: Record<string, { maxHp: number; maxShield: number }> = {
  shadow: { maxHp: 240, maxShield: 90 },
  titan: { maxHp: 380, maxShield: 140 },
  blaze: { maxHp: 255, maxShield: 95 },
  medic: { maxHp: 280, maxShield: 105 },
};
const MODE_RULES: Record<string, { scoreToWin: number; durationSec: number; playersPerTeam: number; totalSlots: number }> = {
  '1v1': { scoreToWin: 5, durationSec: 180, playersPerTeam: 1, totalSlots: 2 },
  '2v2': { scoreToWin: 10, durationSec: 210, playersPerTeam: 2, totalSlots: 4 },
  '4v4': { scoreToWin: 40, durationSec: 420, playersPerTeam: 4, totalSlots: 8 },
  ffa: { scoreToWin: 12, durationSec: 210, playersPerTeam: 1, totalSlots: 6 },
  royale: { scoreToWin: 1, durationSec: 720, playersPerTeam: 1, totalSlots: 100 },
  capture: { scoreToWin: 100, durationSec: 240, playersPerTeam: 3, totalSlots: 6 },
  bosshunt: { scoreToWin: 1, durationSec: 300, playersPerTeam: 4, totalSlots: 4 },
};
const VALID_DIFFICULTIES = new Set(['easy', 'normal', 'hard', 'expert']);
const VALID_CRESTS = new Set([
  'crest_shadow',
  'crest_titan',
  'crest_blaze',
  'crest_medic',
]);
const VALID_PAINTS = new Set([
  'classic_white',
  'titanium_silver',
  'obsidian_stealth',
  'solar_gold',
  'cobalt_blue',
  'crimson_strike',
]);
const VALID_SKINS = new Set([
  'factory_chrome',
  'carbon_orange',
  'neon_cobalt',
  'gold_champion',
]);
const VALID_EMOTES = new Set(['spin_cheer', 'wave_salute', 'hover_flip', 'spark_flex']);
const VALID_PROJECTILE_KINDS = new Set([
  'plasma',
  'heavy',
  'rail',
  'electric',
  'blade',
  'rivet',
  'rocket',
  'concussion',
  'slash',
  'freeze',
]);

interface RoomPlayer {
  id: string;
  name: string;
  gameId?: string;
  mmr: number;
  level: number;
  robotClass: string;
  team: 'blue' | 'red';
  ready: boolean;
  isHost: boolean;
  customization: Record<string, unknown>;
  ws: WebSocket;
}

interface MatchCombatant {
  id: string;
  name: string;
  team: 'blue' | 'red';
  robotClass: string;
  isBot: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  alive: boolean;
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  damageDealt: number;
  respawnAt: number;
  spawnProtectionUntil: number;
  skillShieldHp: number;
  recentAttackers: Map<string, number>;
}

interface ServerMatchState {
  startedAt: number;
  prepEndsAt: number;
  timeRemaining: number;
  overtimeActive: boolean;
  scoreToWin: number;
  blueScore: number;
  redScore: number;
  ended: boolean;
  combatants: Map<string, MatchCombatant>;
  tickTimer?: ReturnType<typeof setInterval>;
}

interface Room {
  code: string;
  mode: string;
  map: string;
  brCount: 50 | 100;
  tdmDurationMinutes: 5 | 7 | 10;
  region: string;
  fillWithBots: boolean;
  botDifficulty: string;
  destructibleParts: boolean;
  isPrivate: boolean;
  locked: boolean;
  status: 'lobby' | 'playing' | 'ended';
  countdownSeconds: number | null;
  countdownTimer?: ReturnType<typeof setInterval>;
  match?: ServerMatchState;
  lastActivity: number;
  players: Map<string, RoomPlayer>;
}

interface PresenceEntry {
  gameId: string;
  name: string;
  mmr: number;
  level: number;
  region: string;
}

interface RateBucket {
  windowStart: number;
  count: number;
  roomOpStart: number;
  roomOpCount: number;
}

const rooms = new Map<string, Room>();
const clientRoom = new Map<WebSocket, { roomCode: string; playerId: string }>();
const socketRates = new Map<WebSocket, RateBucket>();
const socketPresence = new Map<WebSocket, PresenceEntry>();
const onlineByGameId = new Map<string, Set<WebSocket>>();
const lobbyListSubscribers = new Set<WebSocket>();

function sanitizePlayerName(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F<>"'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
  return cleaned || 'Pilot';
}

function sanitizeRegion(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .trim()
    .slice(0, 32);
  return cleaned.length >= 2 ? cleaned : 'Global';
}

function sanitizeChatText(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

function sanitizeGameId(raw: unknown): string | undefined {
  const val = String(raw ?? '').replace(/[^0-9]/g, '');
  return /^[0-9]{9}$/.test(val) ? val : undefined;
}

function sanitizeHexColor(raw: unknown, fallback: string): string {
  const val = String(raw ?? '').trim();
  return /^#[0-9A-Fa-f]{6}$/.test(val) ? val : fallback;
}

function sanitizeCustomization(raw: unknown): Record<string, unknown> {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    crest: VALID_CRESTS.has(String(src.crest)) ? String(src.crest) : 'crest_blaze',
    eyeColor: sanitizeHexColor(src.eyeColor, '#FF6B00'),
    paint: VALID_PAINTS.has(String(src.paint)) ? String(src.paint) : 'classic_white',
    boosterColor: sanitizeHexColor(src.boosterColor, '#06B6D4'),
    weaponSkin: VALID_SKINS.has(String(src.weaponSkin)) ? String(src.weaponSkin) : 'factory_chrome',
    selectedEmote: VALID_EMOTES.has(String(src.selectedEmote))
      ? String(src.selectedEmote)
      : 'spin_cheer',
  };
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function getRoomMaxPlayers(mode: string): number {
  return mode === 'royale' ? 24 : 8;
}

function getRoomAvgMmr(room: Room): number {
  if (room.players.size === 0) return 1000;
  let sum = 0;
  for (const p of room.players.values()) {
    sum += p.mmr;
  }
  return Math.round(sum / room.players.size);
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function clearRoomCountdown(room: Room) {
  if (room.countdownTimer) {
    clearInterval(room.countdownTimer);
    room.countdownTimer = undefined;
  }
  room.countdownSeconds = null;
}

function clearRoomMatchTimer(room: Room) {
  if (room.match?.tickTimer) {
    clearInterval(room.match.tickTimer);
    room.match.tickTimer = undefined;
  }
}

function sanitizeTdmMinutes(raw: unknown): 5 | 7 | 10 {
  const n = Number(raw);
  if (n === 5 || n === 10) return n;
  return 7;
}

function serializeRoom(room: Room) {
  return {
    code: room.code,
    mode: room.mode,
    map: room.map,
    brCount: room.brCount,
    tdmDurationMinutes: room.tdmDurationMinutes,
    region: room.region,
    avgMmr: getRoomAvgMmr(room),
    countdownSeconds: room.countdownSeconds,
    fillWithBots: room.fillWithBots,
    botDifficulty: room.botDifficulty,
    destructibleParts: room.destructibleParts,
    isPrivate: room.isPrivate,
    locked: room.locked,
    status: room.status,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      gameId: p.gameId,
      mmr: p.mmr,
      level: p.level,
      robotClass: p.robotClass,
      team: p.team,
      ready: p.ready,
      isHost: p.isHost,
      customization: p.customization,
    })),
  };
}

function getPublicLobbyListings() {
  pruneStaleRooms();
  return Array.from(rooms.values())
    .filter((r) => !r.isPrivate && !r.locked && r.status === 'lobby')
    .sort((a, b) => b.players.size - a.players.size || b.lastActivity - a.lastActivity)
    .slice(0, 30)
    .map((r) => {
      const host = Array.from(r.players.values()).find((p) => p.isHost);
      return {
        code: r.code,
        mode: r.mode,
        map: r.map,
        brCount: r.brCount,
        tdmDurationMinutes: r.tdmDurationMinutes,
        region: r.region,
        avgMmr: getRoomAvgMmr(r),
        players: r.players.size,
        maxPlayers: getRoomMaxPlayers(r.mode),
        hostName: host?.name || 'Host',
      };
    });
}

function broadcastPublicLobbies() {
  if (lobbyListSubscribers.size === 0) return;
  const payload = JSON.stringify({ type: 'rooms:list', rooms: getPublicLobbyListings() });
  for (const ws of lobbyListSubscribers) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    } else {
      lobbyListSubscribers.delete(ws);
    }
  }
}

function broadcastRoom(room: Room, type: string, extra?: Record<string, unknown>) {
  const payload = JSON.stringify({ type, room: serializeRoom(room), ...extra });
  for (const p of room.players.values()) {
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(payload);
    }
  }
}

function broadcastAllInRoom(room: Room, msg: Record<string, unknown>) {
  const payload = JSON.stringify(msg);
  for (const p of room.players.values()) {
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(payload);
    }
  }
}

function endServerMatch(room: Room) {
  const match = room.match;
  if (!match || match.ended) return;
  match.ended = true;
  clearRoomMatchTimer(room);
  room.status = 'ended';

  let winnerTeam: 'blue' | 'red' | 'draw' = 'draw';
  if (match.blueScore > match.redScore) winnerTeam = 'blue';
  else if (match.redScore > match.blueScore) winnerTeam = 'red';

  const combatantsList = Array.from(match.combatants.values()).sort(
    (a, b) => b.kills - a.kills || b.damageDealt - a.damageDealt || a.deaths - b.deaths
  );
  const mvpPlayerId = combatantsList[0]?.id;
  const durationPlayed = Math.max(1, Math.round((Date.now() - match.prepEndsAt) / 1000));

  broadcastAllInRoom(room, {
    type: 'match:end',
    winnerTeam,
    blueScore: match.blueScore,
    redScore: match.redScore,
    durationPlayed,
    mvpPlayerId,
    combatants: combatantsList.map((c) => ({
      id: c.id,
      kills: c.kills,
      deaths: c.deaths,
      assists: c.assists,
      headshots: c.headshots,
      damageDealt: c.damageDealt,
    })),
  });
  if (!room.isPrivate) broadcastPublicLobbies();
}

function broadcastMatchSync(room: Room) {
  const match = room.match;
  if (!match || match.ended) return;
  const now = Date.now();
  broadcastAllInRoom(room, {
    type: 'match:sync',
    timeRemaining: match.timeRemaining,
    overtimeActive: match.overtimeActive,
    blueScore: match.blueScore,
    redScore: match.redScore,
    combatants: Array.from(match.combatants.values()).map((c) => ({
      id: c.id,
      hp: Math.round(c.hp),
      shield: Math.round(c.shield),
      alive: c.alive,
      kills: c.kills,
      deaths: c.deaths,
      assists: c.assists,
      headshots: c.headshots,
      damageDealt: Math.round(c.damageDealt),
      spawnProtectionSec: Math.max(0, (c.spawnProtectionUntil - now) / 1000),
      respawnTimerSec: !c.alive && c.respawnAt > now ? Math.max(0, (c.respawnAt - now) / 1000) : 0,
    })),
  });
}

function startRoomMatch(room: Room) {
  clearRoomCountdown(room);
  clearRoomMatchTimer(room);
  room.status = 'playing';

  const rules = MODE_RULES[room.mode] ?? MODE_RULES['4v4'];
  const durationSec = room.mode === '4v4' ? room.tdmDurationMinutes * 60 : rules.durationSec;
  const now = Date.now();
  const isPrepMode = TEAM_MODES.has(room.mode);
  const prepEndsAt = now + (isPrepMode ? 5000 : 0);
  const spawnProtectionUntil = prepEndsAt + 2000;

  const combatants = new Map<string, MatchCombatant>();
  for (const p of room.players.values()) {
    const st = CLASS_STATS[p.robotClass] ?? CLASS_STATS.blaze;
    combatants.set(p.id, {
      id: p.id,
      name: p.name,
      team: p.team,
      robotClass: p.robotClass,
      isBot: false,
      hp: st.maxHp,
      maxHp: st.maxHp,
      shield: st.maxShield,
      maxShield: st.maxShield,
      alive: true,
      kills: 0,
      deaths: 0,
      assists: 0,
      headshots: 0,
      damageDealt: 0,
      respawnAt: 0,
      spawnProtectionUntil,
      skillShieldHp: 0,
      recentAttackers: new Map(),
    });
  }

  if (room.fillWithBots) {
    const targetTotal = room.mode === 'royale' ? room.brCount : rules.totalSlots;
    const botsNeeded = Math.max(0, targetTotal - room.players.size);
    const botClasses = ['shadow', 'titan', 'blaze', 'medic'];
    const blueNames = ['Aarav', 'Vikram', 'Rohan', 'Kabir'];
    const redNames = ['Vex', 'Kael', 'Nyx', 'Drago'];
    let blueBotIdx = 0;
    let redBotIdx = 0;

    for (let i = 0; i < botsNeeded; i++) {
      let team: 'blue' | 'red' = 'red';
      if (room.mode === 'bosshunt') {
        team = 'blue';
      } else if (TEAM_MODES.has(room.mode)) {
        let curBlue = 0;
        for (const c of combatants.values()) {
          if (c.team === 'blue') curBlue += 1;
        }
        team = curBlue < rules.playersPerTeam ? 'blue' : 'red';
      }
      const cls = botClasses[(i + 1) % botClasses.length];
      const st = CLASS_STATS[cls] ?? CLASS_STATS.blaze;
      const name =
        room.mode === 'royale'
          ? `Bot-${String(i + 1).padStart(2, '0')} ${redNames[i % redNames.length]}`
          : team === 'blue'
          ? blueNames[blueBotIdx++ % blueNames.length]
          : redNames[redBotIdx++ % redNames.length];
      const id = `bot_${i}`;
      combatants.set(id, {
        id,
        name,
        team,
        robotClass: cls,
        isBot: true,
        hp: st.maxHp,
        maxHp: st.maxHp,
        shield: st.maxShield,
        maxShield: st.maxShield,
        alive: true,
        kills: 0,
        deaths: 0,
        assists: 0,
        headshots: 0,
        damageDealt: 0,
        respawnAt: 0,
        spawnProtectionUntil,
        skillShieldHp: 0,
        recentAttackers: new Map(),
      });
    }
  }

  const match: ServerMatchState = {
    startedAt: now,
    prepEndsAt,
    timeRemaining: durationSec,
    overtimeActive: false,
    scoreToWin: rules.scoreToWin,
    blueScore: 0,
    redScore: 0,
    ended: false,
    combatants,
  };

  match.tickTimer = setInterval(() => {
    if (!rooms.has(room.code) || room.status !== 'playing' || match.ended) {
      clearRoomMatchTimer(room);
      return;
    }
    const tickNow = Date.now();
    // Automatic 3s respawns
    for (const c of match.combatants.values()) {
      if (!c.alive && c.respawnAt > 0 && tickNow >= c.respawnAt) {
        c.alive = true;
        c.hp = c.maxHp;
        c.shield = c.maxShield;
        c.respawnAt = 0;
        c.spawnProtectionUntil = tickNow + 2000;
        c.recentAttackers.clear();
        broadcastAllInRoom(room, {
          type: 'match:respawn',
          playerId: c.id,
          hp: c.hp,
          shield: c.shield,
          spawnProtectionSec: 2.0,
        });
      }
    }

    if (tickNow >= match.prepEndsAt && room.mode !== 'royale') {
      match.timeRemaining = Math.max(0, match.timeRemaining - 1);
      if (match.timeRemaining <= 0) {
        if (TEAM_MODES.has(room.mode) && match.blueScore === match.redScore && !match.overtimeActive) {
          match.overtimeActive = true;
          match.timeRemaining = 60;
        } else {
          endServerMatch(room);
          return;
        }
      }
    }

    broadcastMatchSync(room);
  }, 1000);

  room.match = match;
  broadcastRoom(room, 'match:start');
  if (!room.isPrivate) broadcastPublicLobbies();
}

function syncRoomCountdownState(room: Room) {
  if (room.status !== 'lobby') {
    clearRoomCountdown(room);
    return;
  }
  const players = Array.from(room.players.values());
  const allReady = players.length >= 2 && players.every((p) => p.ready);
  if (!allReady) {
    if (room.countdownSeconds !== null || room.countdownTimer) {
      clearRoomCountdown(room);
    }
    return;
  }
  if (room.countdownTimer) return;

  room.countdownSeconds = 5;
  room.countdownTimer = setInterval(() => {
    const activePlayers = Array.from(room.players.values());
    if (
      room.status !== 'lobby' ||
      activePlayers.length < 2 ||
      !activePlayers.every((p) => p.ready)
    ) {
      clearRoomCountdown(room);
      broadcastRoom(room, 'room:updated');
      return;
    }

    if ((room.countdownSeconds ?? 0) <= 1) {
      startRoomMatch(room);
      return;
    }

    room.countdownSeconds = (room.countdownSeconds ?? 5) - 1;
    broadcastRoom(room, 'room:updated');
  }, 1000);
}

function broadcastMatchMessage(room: Room, senderId: string, msg: Record<string, unknown>) {
  const payload = JSON.stringify(msg);
  for (const p of room.players.values()) {
    if (p.id !== senderId && p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(payload);
    }
  }
}

function assignBalancedTeamForJoin(room: Room): 'blue' | 'red' {
  let blueCount = 0;
  let redCount = 0;
  let blueMmr = 0;
  let redMmr = 0;
  for (const p of room.players.values()) {
    if (p.team === 'blue') {
      blueCount += 1;
      blueMmr += p.mmr;
    } else {
      redCount += 1;
      redMmr += p.mmr;
    }
  }
  if (blueCount !== redCount) return blueCount < redCount ? 'blue' : 'red';
  return blueMmr <= redMmr ? 'blue' : 'red';
}

function rebalanceRoomTeamsByMmr(room: Room) {
  const sorted = Array.from(room.players.values()).sort((a, b) => b.mmr - a.mmr);
  sorted.forEach((p, idx) => {
    const cycle = idx % 4;
    p.team = cycle === 0 || cycle === 3 ? 'blue' : 'red';
  });
}

function removePresence(ws: WebSocket) {
  const prev = socketPresence.get(ws);
  if (!prev) return;
  socketPresence.delete(ws);
  const set = onlineByGameId.get(prev.gameId);
  if (set) {
    set.delete(ws);
    if (set.size === 0) onlineByGameId.delete(prev.gameId);
  }
}

function getFriendsPresenceStatuses(gameIds: string[]) {
  return gameIds.slice(0, 50).map((rawId) => {
    const gid = sanitizeGameId(rawId);
    if (!gid) return null;
    const sockets = onlineByGameId.get(gid);
    if (!sockets || sockets.size === 0) {
      return { gameId: gid, status: 'offline' as const };
    }
    for (const sock of sockets) {
      if (sock.readyState !== WebSocket.OPEN) continue;
      const meta = clientRoom.get(sock);
      if (meta) {
        const r = rooms.get(meta.roomCode);
        if (r) {
          if (r.status === 'playing') {
            return { gameId: gid, status: 'in_match' as const, mode: r.mode, map: r.map };
          }
          return {
            gameId: gid,
            status: 'in_lobby' as const,
            roomCode: !r.locked ? r.code : undefined,
            mode: r.mode,
            map: r.map,
            roomLocked: r.locked,
          };
        }
      }
    }
    return { gameId: gid, status: 'online' as const };
  }).filter(Boolean);
}

function removeClientFromRoom(ws: WebSocket) {
  const meta = clientRoom.get(ws);
  if (!meta) return;
  clientRoom.delete(ws);

  const room = rooms.get(meta.roomCode);
  if (!room) return;
  const leaving = room.players.get(meta.playerId);
  room.players.delete(meta.playerId);
  room.lastActivity = Date.now();

  if (room.players.size === 0) {
    clearRoomCountdown(room);
    clearRoomMatchTimer(room);
    rooms.delete(room.code);
    if (!room.isPrivate) broadcastPublicLobbies();
    return;
  }

  if (leaving?.isHost) {
    const nextHost = room.players.values().next().value;
    if (nextHost) nextHost.isHost = true;
  }

  if (room.status === 'playing' && room.match) {
    const combatant = room.match.combatants.get(meta.playerId);
    if (combatant) {
      combatant.isBot = true;
      combatant.name = `${combatant.name} [BOT]`;
    }
    broadcastAllInRoom(room, {
      type: 'match:playerLeft',
      playerId: meta.playerId,
      name: leaving?.name,
    });
  }

  syncRoomCountdownState(room);
  broadcastRoom(room, 'room:updated');
  if (!room.isPrivate) broadcastPublicLobbies();
}

function pruneStaleRooms() {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (room.players.size === 0 || now - room.lastActivity > ROOM_IDLE_MS) {
      clearRoomCountdown(room);
      clearRoomMatchTimer(room);
      rooms.delete(code);
    }
  }
}

function checkRateLimit(ws: WebSocket, isRoomOp: boolean): boolean {
  const now = Date.now();
  let bucket = socketRates.get(ws);
  if (!bucket) {
    bucket = { windowStart: now, count: 0, roomOpStart: now, roomOpCount: 0 };
    socketRates.set(ws, bucket);
  }
  if (now - bucket.windowStart > 1000) {
    bucket.windowStart = now;
    bucket.count = 0;
  }
  bucket.count += 1;
  if (bucket.count > 75) return false;

  if (isRoomOp) {
    if (now - bucket.roomOpStart > 10000) {
      bucket.roomOpStart = now;
      bucket.roomOpCount = 0;
    }
    bucket.roomOpCount += 1;
    if (bucket.roomOpCount > 16) return false;
  }
  return true;
}

function isOriginAllowed(req: http.IncomingMessage): boolean {
  const originHeader = req.headers.origin;
  if (!originHeader || originHeader === 'null' || originHeader.startsWith('capacitor://') || originHeader.startsWith('app://')) {
    return true;
  }
  try {
    const originHost = new URL(originHeader).hostname.toLowerCase();
    const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    const serverHost = rawHost.split(',')[0].trim().split(':')[0].toLowerCase();
    if (!serverHost) return true;
    return (
      originHost === serverHost ||
      originHost === 'localhost' ||
      originHost === '127.0.0.1'
    );
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    next();
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 16 * 1024,
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getPublicLobbyListings() });
  });

  wss.on('connection', (ws, req) => {
    if (!isOriginAllowed(req)) {
      ws.close(1008, 'Origin not allowed');
      return;
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

        const isRoomOp =
          msg.type === 'room:create' ||
          msg.type === 'room:matchmake' ||
          msg.type === 'room:join' ||
          msg.type === 'friend:invite' ||
          msg.type === 'room:chat';
        if (!checkRateLimit(ws, isRoomOp)) {
          ws.send(JSON.stringify({ type: 'room:error', message: 'Rate limit exceeded. Slow down.' }));
          return;
        }

        if (msg.type === 'ping') {
          const ts = typeof msg.ts === 'number' && Number.isFinite(msg.ts) ? msg.ts : Date.now();
          ws.send(JSON.stringify({ type: 'pong', ts }));
          return;
        }

        if (msg.type === 'presence:identify') {
          const gameId = sanitizeGameId(msg.gameId);
          if (!gameId) return;
          removePresence(ws);
          const entry: PresenceEntry = {
            gameId,
            name: sanitizePlayerName(msg.playerName),
            mmr: Math.round(clampNum(msg.mmr, 0, 100000, 1000)),
            level: Math.round(clampNum(msg.level, 1, 9999, 1)),
            region: sanitizeRegion(msg.region),
          };
          socketPresence.set(ws, entry);
          let set = onlineByGameId.get(gameId);
          if (!set) {
            set = new Set();
            onlineByGameId.set(gameId, set);
          }
          set.add(ws);
          return;
        }

        if (msg.type === 'presence:query') {
          const rawIds = Array.isArray(msg.gameIds) ? msg.gameIds : [];
          const statuses = getFriendsPresenceStatuses(rawIds.map(String));
          ws.send(JSON.stringify({ type: 'presence:friends', statuses }));
          return;
        }

        if (msg.type === 'rooms:list') {
          lobbyListSubscribers.add(ws);
          ws.send(JSON.stringify({ type: 'rooms:list', rooms: getPublicLobbyListings() }));
          return;
        }

        if (msg.type === 'rooms:unsubscribe') {
          lobbyListSubscribers.delete(ws);
          return;
        }

        if (msg.type === 'friend:invite') {
          const meta = clientRoom.get(ws);
          if (!meta) {
            ws.send(JSON.stringify({ type: 'room:error', message: 'Join or create a lobby first before inviting friends.' }));
            return;
          }
          const room = rooms.get(meta.roomCode);
          const sender = room?.players.get(meta.playerId);
          if (!room || !sender) return;
          if (room.locked || room.status !== 'lobby') {
            ws.send(JSON.stringify({ type: 'room:error', message: 'Unlock the lobby before sending room invites.' }));
            return;
          }
          const targetGameId = sanitizeGameId(msg.targetGameId);
          if (!targetGameId) return;
          const targetSockets = onlineByGameId.get(targetGameId);
          let delivered = false;
          if (targetSockets && targetSockets.size > 0) {
            const payload = JSON.stringify({
              type: 'friend:inviteReceived',
              invite: {
                id: crypto.randomUUID().slice(0, 10),
                fromGameId: sender.gameId || socketPresence.get(ws)?.gameId || '000000000',
                fromName: sender.name,
                roomCode: room.code,
                mode: room.mode,
                map: room.map,
                receivedAt: Date.now(),
              },
            });
            for (const sock of targetSockets) {
              if (sock.readyState === WebSocket.OPEN && sock !== ws) {
                sock.send(payload);
                delivered = true;
              }
            }
          }
          ws.send(
            JSON.stringify({
              type: 'friend:inviteAck',
              targetGameId,
              delivered,
            })
          );
          return;
        }

        if (msg.type === 'room:create' || msg.type === 'room:matchmake') {
          pruneStaleRooms();
          removeClientFromRoom(ws);

          const isMatchmake = msg.type === 'room:matchmake';
          const reqMode = VALID_MODES.has(String(msg.mode)) ? String(msg.mode) : '4v4';
          const reqMap = VALID_MAPS.has(String(msg.map))
            ? String(msg.map)
            : reqMode === 'royale'
            ? 'sky_island'
            : 'iron_dome';
          const reqBrCount: 50 | 100 = Number(msg.brCount) === 50 ? 50 : 100;
          const reqTdmMinutes = sanitizeTdmMinutes(msg.tdmDurationMinutes);
          const reqDiff = VALID_DIFFICULTIES.has(String(msg.botDifficulty))
            ? String(msg.botDifficulty)
            : 'normal';
          const reqClass = VALID_CLASSES.has(String(msg.robotClass))
            ? String(msg.robotClass)
            : 'blaze';
          const reqRegion = sanitizeRegion(msg.region);
          const reqMmr = Math.round(clampNum(msg.mmr, 0, 100000, 1000));
          const reqLevel = Math.round(clampNum(msg.level, 1, 9999, 1));
          const reqGameId = sanitizeGameId(msg.gameId) || socketPresence.get(ws)?.gameId;

          let targetRoom: Room | undefined;
          if (isMatchmake) {
            let bestScore = Infinity;
            for (const r of rooms.values()) {
              const cap = getRoomMaxPlayers(r.mode);
              const sizeMatches = r.mode !== 'royale' || !msg.brCount || r.brCount === reqBrCount;
              if (
                !r.isPrivate &&
                !r.locked &&
                r.status === 'lobby' &&
                r.mode === reqMode &&
                sizeMatches &&
                r.players.size < cap
              ) {
                const mmrPenalty = Math.abs(getRoomAvgMmr(r) - reqMmr) / 50;
                const regionPenalty =
                  r.region !== reqRegion && reqRegion !== 'Global' && r.region !== 'Global'
                    ? 40
                    : 0;
                const fillBonus = -r.players.size * 15;
                const mapBonus = r.map === reqMap ? -8 : 0;
                const score = mmrPenalty + regionPenalty + fillBonus + mapBonus;
                if (score < bestScore) {
                  bestScore = score;
                  targetRoom = r;
                }
              }
            }
          }

          if (!targetRoom) {
            if (rooms.size >= MAX_ROOMS) {
              ws.send(JSON.stringify({ type: 'room:error', message: 'Server room capacity reached. Try again shortly.' }));
              return;
            }
            const code = generateRoomCode();
            targetRoom = {
              code,
              mode: reqMode,
              map: reqMap,
              brCount: reqBrCount,
              tdmDurationMinutes: reqTdmMinutes,
              region: reqRegion,
              fillWithBots: msg.fillWithBots !== false,
              botDifficulty: reqDiff,
              destructibleParts: Boolean(msg.destructibleParts),
              isPrivate: !isMatchmake,
              locked: false,
              status: 'lobby',
              countdownSeconds: null,
              lastActivity: Date.now(),
              players: new Map(),
            };
            rooms.set(code, targetRoom);
          }

          const playerId = `p_${crypto.randomUUID().slice(0, 12)}`;
          const team = assignBalancedTeamForJoin(targetRoom);
          targetRoom.lastActivity = Date.now();
          targetRoom.players.set(playerId, {
            id: playerId,
            name: sanitizePlayerName(msg.playerName),
            gameId: reqGameId,
            mmr: reqMmr,
            level: reqLevel,
            robotClass: reqClass,
            team,
            ready: false,
            isHost: targetRoom.players.size === 0,
            customization: sanitizeCustomization(msg.customization),
            ws,
          });
          clientRoom.set(ws, { roomCode: targetRoom.code, playerId });
          syncRoomCountdownState(targetRoom);
          ws.send(
            JSON.stringify({
              type: 'room:joined',
              playerId,
              room: serializeRoom(targetRoom),
            })
          );
          broadcastRoom(targetRoom, 'room:updated');
          if (!targetRoom.isPrivate) broadcastPublicLobbies();
          return;
        }

        if (msg.type === 'room:join') {
          const code = String(msg.code || '')
            .replace(/[^A-Za-z0-9]/g, '')
            .trim()
            .toUpperCase()
            .slice(0, 8);
          const room = rooms.get(code);
          if (!room) {
            ws.send(JSON.stringify({ type: 'room:error', message: 'Room code not found.' }));
            return;
          }
          if (room.locked) {
            ws.send(JSON.stringify({ type: 'room:error', message: 'This room is locked by the host.' }));
            return;
          }
          if (room.status !== 'lobby') {
            ws.send(JSON.stringify({ type: 'room:error', message: 'This match has already started.' }));
            return;
          }
          const maxPlayers = getRoomMaxPlayers(room.mode);
          if (room.players.size >= maxPlayers) {
            ws.send(JSON.stringify({ type: 'room:error', message: 'Room is full.' }));
            return;
          }
          removeClientFromRoom(ws);

          const playerId = `p_${crypto.randomUUID().slice(0, 12)}`;
          const reqClass = VALID_CLASSES.has(String(msg.robotClass))
            ? String(msg.robotClass)
            : 'blaze';
          const reqMmr = Math.round(clampNum(msg.mmr, 0, 100000, 1000));
          const reqLevel = Math.round(clampNum(msg.level, 1, 9999, 1));
          const reqGameId = sanitizeGameId(msg.gameId) || socketPresence.get(ws)?.gameId;
          const team = assignBalancedTeamForJoin(room);

          room.lastActivity = Date.now();
          room.players.set(playerId, {
            id: playerId,
            name: sanitizePlayerName(msg.playerName),
            gameId: reqGameId,
            mmr: reqMmr,
            level: reqLevel,
            robotClass: reqClass,
            team,
            ready: false,
            isHost: false,
            customization: sanitizeCustomization(msg.customization),
            ws,
          });
          clientRoom.set(ws, { roomCode: room.code, playerId });
          syncRoomCountdownState(room);
          ws.send(
            JSON.stringify({
              type: 'room:joined',
              playerId,
              room: serializeRoom(room),
            })
          );
          broadcastRoom(room, 'room:updated');
          if (!room.isPrivate) broadcastPublicLobbies();
          return;
        }

        const meta = clientRoom.get(ws);
        if (!meta) return;
        const room = rooms.get(meta.roomCode);
        if (!room) return;
        const player = room.players.get(meta.playerId);
        if (!player) return;

        room.lastActivity = Date.now();

        if (msg.type === 'room:leave') {
          removeClientFromRoom(ws);
          return;
        }

        if (msg.type === 'room:chat') {
          const text = sanitizeChatText(msg.text);
          if (!text) return;
          const chatPayload = JSON.stringify({
            type: 'room:chat',
            message: {
              id: crypto.randomUUID().slice(0, 10),
              senderId: player.id,
              senderName: player.name,
              text,
              ts: Date.now(),
            },
          });
          for (const p of room.players.values()) {
            if (p.ws.readyState === WebSocket.OPEN) {
              p.ws.send(chatPayload);
            }
          }
          return;
        }

        if (msg.type === 'room:balanceTeams' && player.isHost) {
          if (TEAM_MODES.has(room.mode)) {
            rebalanceRoomTeamsByMmr(room);
            broadcastRoom(room, 'room:updated');
          }
          return;
        }

        if (msg.type === 'room:updatePlayer') {
          if (typeof msg.ready === 'boolean') player.ready = msg.ready;
          if (VALID_CLASSES.has(String(msg.robotClass))) player.robotClass = String(msg.robotClass);
          if (msg.team === 'blue' || msg.team === 'red') player.team = msg.team;
          if (msg.customization) player.customization = sanitizeCustomization(msg.customization);
          syncRoomCountdownState(room);
          broadcastRoom(room, 'room:updated');
          return;
        }

        if (msg.type === 'room:updateSettings' && player.isHost) {
          if (VALID_MODES.has(String(msg.mode))) room.mode = String(msg.mode);
          if (VALID_MAPS.has(String(msg.map))) room.map = String(msg.map);
          if (Number(msg.brCount) === 50 || Number(msg.brCount) === 100) {
            room.brCount = Number(msg.brCount) as 50 | 100;
          }
          if (msg.tdmDurationMinutes !== undefined) {
            room.tdmDurationMinutes = sanitizeTdmMinutes(msg.tdmDurationMinutes);
          }
          if (typeof msg.fillWithBots === 'boolean') room.fillWithBots = msg.fillWithBots;
          if (typeof msg.locked === 'boolean') room.locked = msg.locked;
          if (VALID_DIFFICULTIES.has(String(msg.botDifficulty))) {
            room.botDifficulty = String(msg.botDifficulty);
          }
          if (typeof msg.destructibleParts === 'boolean') {
            room.destructibleParts = msg.destructibleParts;
          }
          syncRoomCountdownState(room);
          broadcastRoom(room, 'room:updated');
          if (!room.isPrivate) broadcastPublicLobbies();
          return;
        }

        if (msg.type === 'room:kick' && player.isHost) {
          const targetId = String(msg.targetPlayerId || '');
          if (!targetId || targetId === player.id) return;
          const target = room.players.get(targetId);
          if (!target) return;
          clientRoom.delete(target.ws);
          room.players.delete(targetId);
          if (target.ws.readyState === WebSocket.OPEN) {
            target.ws.send(
              JSON.stringify({ type: 'room:kicked', message: 'You were removed from the room by the host.' })
            );
          }
          syncRoomCountdownState(room);
          broadcastRoom(room, 'room:updated');
          if (!room.isPrivate) broadcastPublicLobbies();
          return;
        }

        if (msg.type === 'room:start' && player.isHost) {
          startRoomMatch(room);
          return;
        }

        if (msg.type === 'match:state' && msg.state && typeof msg.state === 'object') {
          const s = msg.state as Record<string, unknown>;
          const combatant = room.match?.combatants.get(player.id);
          const skillShieldHp = clampNum(s.skillShieldHp, 0, 150, 0);
          if (combatant) {
            combatant.skillShieldHp = skillShieldHp;
          }
          broadcastMatchMessage(room, player.id, {
            type: 'match:state',
            playerId: player.id,
            state: {
              x: clampNum(s.x, -260, 260, 0),
              y: clampNum(s.y, -10, 180, 0),
              z: clampNum(s.z, -260, 260, 0),
              rotY: clampNum(s.rotY, -100, 100, 0),
              hp: combatant ? Math.round(combatant.hp) : clampNum(s.hp, 0, 500, 100),
              shield: combatant ? Math.round(combatant.shield) : clampNum(s.shield, 0, 400, 0),
              alive: combatant ? combatant.alive : Boolean(s.alive),
              crouching: Boolean(s.crouching),
              invisible: Boolean(s.invisible),
              skillActive: Boolean(s.skillActive),
              skillShieldHp,
            },
          });
          return;
        }

        if (msg.type === 'match:hit') {
          const match = room.match;
          if (!match || match.ended || room.status !== 'playing') return;
          const now = Date.now();
          if (now < match.prepEndsAt) return;

          const reqAttackerId = String(msg.attackerId || player.id);
          const reqTargetId = String(msg.targetId || '');
          const attacker = match.combatants.get(reqAttackerId);
          const target = match.combatants.get(reqTargetId);
          if (!attacker || !target || !attacker.alive || !target.alive) return;
          // Only allow reports for yourself or for bots controlled by the host
          if (reqAttackerId !== player.id && !(attacker.isBot && player.isHost)) return;
          if (TEAM_MODES.has(room.mode) && attacker.team === target.team) return;
          if (now < target.spawnProtectionUntil) return;

          let dmg = clampNum(msg.damage, 1, 145, 16);
          const rawDmg = dmg;
          if (target.skillShieldHp > 0) {
            const absorbed = Math.min(target.skillShieldHp, dmg);
            target.skillShieldHp -= absorbed;
            dmg -= absorbed;
          }
          if (target.shield > 0 && dmg > 0) {
            const absorbed = Math.min(target.shield, dmg);
            target.shield -= absorbed;
            dmg -= absorbed;
          }
          target.hp = Math.max(0, target.hp - dmg);
          attacker.damageDealt += rawDmg;
          target.recentAttackers.set(attacker.id, now);

          const isHeadshot = Boolean(msg.isHeadshot);
          const weapon = sanitizeChatText(msg.weapon || 'Pulse Rifle').slice(0, 32) || 'Pulse Rifle';

          broadcastAllInRoom(room, {
            type: 'match:damage',
            attackerId: attacker.id,
            targetId: target.id,
            damage: Math.round(rawDmg),
            hp: Math.round(target.hp),
            shield: Math.round(target.shield),
            isHeadshot,
          });

          if (target.hp <= 0) {
            target.alive = false;
            target.deaths += 1;
            const respawnSec = room.mode === 'royale' ? 999 : 3.0;
            target.respawnAt = room.mode === 'royale' ? 0 : now + 3000;

            attacker.kills += 1;
            if (isHeadshot) attacker.headshots += 1;
            for (const [assisterId, hitAt] of target.recentAttackers.entries()) {
              if (assisterId !== attacker.id && now - hitAt <= 8000) {
                const assister = match.combatants.get(assisterId);
                if (assister && assister.team === attacker.team) {
                  assister.assists += 1;
                }
              }
            }
            target.recentAttackers.clear();

            if (attacker.team === 'blue') match.blueScore += 1;
            else match.redScore += 1;

            broadcastAllInRoom(room, {
              type: 'match:kill',
              killerId: attacker.id,
              killerName: attacker.name,
              victimId: target.id,
              victimName: target.name,
              weapon,
              isHeadshot,
              blueScore: match.blueScore,
              redScore: match.redScore,
              respawnSeconds: respawnSec,
            });

            if (match.blueScore >= match.scoreToWin || match.redScore >= match.scoreToWin) {
              endServerMatch(room);
            } else if (
              match.overtimeActive &&
              match.blueScore !== match.redScore
            ) {
              endServerMatch(room);
            }
          }
          return;
        }

        if (msg.type === 'match:skill') {
          const classId = VALID_CLASSES.has(String(msg.classId))
            ? String(msg.classId)
            : player.robotClass;
          broadcastMatchMessage(room, player.id, {
            type: 'match:skill',
            playerId: player.id,
            classId,
          });
          return;
        }

        if (msg.type === 'match:fire' && msg.payload && typeof msg.payload === 'object') {
          const p = msg.payload as Record<string, unknown>;
          if (!Array.isArray(p.origin) || p.origin.length !== 3) return;
          if (!Array.isArray(p.dir) || p.dir.length !== 3) return;
          const dx = clampNum(p.dir[0], -1, 1, 0);
          const dy = clampNum(p.dir[1], -1, 1, 0);
          const dz = clampNum(p.dir[2], -1, 1, -1);
          const len = Math.hypot(dx, dy, dz);
          if (len < 0.001) return;

          broadcastMatchMessage(room, player.id, {
            type: 'match:fire',
            playerId: player.id,
            payload: {
              origin: [
                clampNum(p.origin[0], -260, 260, 0),
                clampNum(p.origin[1], -10, 180, 1.3),
                clampNum(p.origin[2], -260, 260, 0),
              ],
              dir: [dx / len, dy / len, dz / len],
              kind: VALID_PROJECTILE_KINDS.has(String(p.kind)) ? String(p.kind) : 'plasma',
              damage: clampNum(p.damage, 1, 145, 18),
            },
          });
          return;
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      socketRates.delete(ws);
      lobbyListSubscribers.delete(ws);
      removePresence(ws);
      removeClientFromRoom(ws);
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`BOT ARENA server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
