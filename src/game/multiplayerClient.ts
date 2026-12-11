import {
  AIDifficulty,
  FriendPresenceInfo,
  GameModeId,
  IncomingRoomInvite,
  LobbyChatMessage,
  MapId,
  MultiplayerRoomState,
  PublicLobbyListing,
  RobotClassId,
  RobotCustomization,
} from './types';

export interface MultiplayerClientHandlers {
  onConnectionChange?: (connected: boolean) => void;
  onPing?: (ms: number) => void;
  onRoomUpdate?: (room: MultiplayerRoomState | null, playerId: string | null) => void;
  onMatchStart?: (room: MultiplayerRoomState) => void;
  onPublicLobbies?: (rooms: PublicLobbyListing[]) => void;
  onLobbyChat?: (message: LobbyChatMessage) => void;
  onFriendPresence?: (statuses: FriendPresenceInfo[]) => void;
  onFriendInvite?: (invite: IncomingRoomInvite) => void;
  onInviteAck?: (targetGameId: string, delivered: boolean) => void;
  onRemoteState?: (
    playerId: string,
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
  ) => void;
  onRemoteFire?: (
    playerId: string,
    payload: { origin: [number, number, number]; dir: [number, number, number]; kind: string; damage: number }
  ) => void;
  onRemoteSkill?: (playerId: string, classId: RobotClassId) => void;
  onMatchSync?: (payload: {
    timeRemaining: number;
    overtimeActive?: boolean;
    blueScore: number;
    redScore: number;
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
  }) => void;
  onMatchDamage?: (payload: {
    attackerId: string;
    targetId: string;
    damage: number;
    hp: number;
    shield: number;
    isHeadshot?: boolean;
  }) => void;
  onMatchKill?: (payload: {
    killerId: string;
    killerName: string;
    victimId: string;
    victimName: string;
    weapon: string;
    isHeadshot?: boolean;
    blueScore: number;
    redScore: number;
    respawnSeconds?: number;
  }) => void;
  onMatchRespawn?: (payload: {
    playerId: string;
    hp: number;
    shield: number;
    spawnProtectionSec?: number;
  }) => void;
  onMatchPlayerLeft?: (payload: { playerId: string; name?: string }) => void;
  onMatchEnd?: (payload: {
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
  }) => void;
  onKicked?: (msg: string) => void;
  onError?: (msg: string) => void;
}

const DEFAULT_REMOTE_SERVER =
  'https://ais-pre-m365fh24hlochh7p4svuam-1029490692809.asia-east1.run.app';

function resolveWebSocketUrl(): string {
  const configured = (import.meta.env.VITE_MULTIPLAYER_SERVER_URL as string | undefined)?.trim();
  if (configured) {
    const clean = configured.replace(/\/+$/, '');
    const wsBase = clean.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
    return wsBase.endsWith('/ws') ? wsBase : `${wsBase}/ws`;
  }

  const proto = window.location.protocol;
  const host = window.location.hostname;
  const isLocalPackagedElectron =
    host === '127.0.0.1' &&
    window.location.port !== '' &&
    window.location.port !== '3000';
  const isNativeContainer =
    proto === 'file:' || proto === 'capacitor:' || proto === 'app:' || isLocalPackagedElectron;

  if (isNativeContainer) {
    const wsBase = DEFAULT_REMOTE_SERVER.replace(/^https:\/\//i, 'wss://');
    return `${wsBase}/ws`;
  }

  const wsProto = proto === 'https:' ? 'wss' : 'ws';
  return `${wsProto}://${window.location.host}/ws`;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private connectPromise: Promise<boolean> | null = null;
  private handlers: MultiplayerClientHandlers = {};
  private playerId: string | null = null;
  private pingTimer: number | null = null;
  private connected = false;

  setHandlers(h: MultiplayerClientHandlers) {
    this.handlers = h;
  }

  connect(): Promise<boolean> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(true);
    }
    if (this.connectPromise) {
      return this.connectPromise;
    }
    this.connectPromise = new Promise((resolve) => {
      const url = resolveWebSocketUrl();
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        this.connectPromise = null;
        this.handlers.onConnectionChange?.(true);
        this.startPingLoop();
        resolve(true);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'pong') {
            this.handlers.onPing?.(Math.max(1, Date.now() - msg.ts));
          } else if (msg.type === 'room:joined') {
            this.playerId = msg.playerId;
            this.handlers.onRoomUpdate?.(msg.room, this.playerId);
          } else if (msg.type === 'room:updated') {
            this.handlers.onRoomUpdate?.(msg.room, this.playerId);
          } else if (msg.type === 'rooms:list') {
            this.handlers.onPublicLobbies?.(Array.isArray(msg.rooms) ? msg.rooms : []);
          } else if (msg.type === 'room:chat') {
            if (msg.message) this.handlers.onLobbyChat?.(msg.message);
          } else if (msg.type === 'presence:friends') {
            this.handlers.onFriendPresence?.(Array.isArray(msg.statuses) ? msg.statuses : []);
          } else if (msg.type === 'friend:inviteReceived') {
            if (msg.invite) this.handlers.onFriendInvite?.(msg.invite);
          } else if (msg.type === 'friend:inviteAck') {
            this.handlers.onInviteAck?.(String(msg.targetGameId || ''), Boolean(msg.delivered));
          } else if (msg.type === 'match:start') {
            this.handlers.onMatchStart?.(msg.room);
          } else if (msg.type === 'match:state') {
            this.handlers.onRemoteState?.(msg.playerId, msg.state);
          } else if (msg.type === 'match:fire') {
            this.handlers.onRemoteFire?.(msg.playerId, msg.payload);
          } else if (msg.type === 'match:skill') {
            this.handlers.onRemoteSkill?.(msg.playerId, msg.classId);
          } else if (msg.type === 'match:sync') {
            this.handlers.onMatchSync?.(msg);
          } else if (msg.type === 'match:damage') {
            this.handlers.onMatchDamage?.(msg);
          } else if (msg.type === 'match:kill') {
            this.handlers.onMatchKill?.(msg);
          } else if (msg.type === 'match:respawn') {
            this.handlers.onMatchRespawn?.(msg);
          } else if (msg.type === 'match:playerLeft') {
            this.handlers.onMatchPlayerLeft?.(msg);
          } else if (msg.type === 'match:end') {
            this.handlers.onMatchEnd?.(msg);
          } else if (msg.type === 'room:kicked') {
            this.handlers.onRoomUpdate?.(null, this.playerId);
            this.handlers.onKicked?.(msg.message || 'Removed from room by host.');
          } else if (msg.type === 'room:error') {
            this.handlers.onError?.(msg.message);
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        this.connected = false;
        this.connectPromise = null;
        this.handlers.onConnectionChange?.(false);
        this.stopPingLoop();
      };

      ws.onerror = () => {
        this.connectPromise = null;
        resolve(false);
      };
    });
    return this.connectPromise;
  }

  private startPingLoop() {
    this.stopPingLoop();
    this.pingTimer = window.setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
      }
    }, 3000);
  }

  private stopPingLoop() {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private send(data: Record<string, unknown>) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  async identifyPresence(opts: {
    gameId: string;
    playerName: string;
    mmr: number;
    level: number;
    region: string;
  }) {
    const ok = await this.connect();
    if (ok) {
      this.send({ type: 'presence:identify', ...opts });
    }
  }

  async queryFriendsPresence(gameIds: string[]) {
    if (gameIds.length === 0) {
      this.handlers.onFriendPresence?.([]);
      return;
    }
    const ok = await this.connect();
    if (ok) {
      this.send({ type: 'presence:query', gameIds });
    }
  }

  async sendFriendInvite(targetGameId: string) {
    const ok = await this.connect();
    if (ok) {
      this.send({ type: 'friend:invite', targetGameId });
    }
  }

  async requestPublicLobbies() {
    const ok = await this.connect();
    if (ok) {
      this.send({ type: 'rooms:list' });
    }
  }

  unsubscribePublicLobbies() {
    this.send({ type: 'rooms:unsubscribe' });
  }

  async createRoom(opts: {
    playerName: string;
    gameId?: string;
    mmr?: number;
    level?: number;
    region?: string;
    robotClass: RobotClassId;
    customization: RobotCustomization;
    mode: GameModeId;
    map: MapId;
    brCount?: 50 | 100;
    tdmDurationMinutes?: 5 | 7 | 10;
    fillWithBots: boolean;
    botDifficulty: AIDifficulty;
    destructibleParts: boolean;
  }) {
    await this.connect();
    this.send({ type: 'room:create', ...opts });
  }

  async matchmake(opts: {
    playerName: string;
    gameId?: string;
    mmr?: number;
    level?: number;
    region?: string;
    robotClass: RobotClassId;
    customization: RobotCustomization;
    mode: GameModeId;
    map: MapId;
    brCount?: 50 | 100;
    tdmDurationMinutes?: 5 | 7 | 10;
  }) {
    await this.connect();
    this.send({ type: 'room:matchmake', ...opts });
  }

  async joinRoom(opts: {
    code: string;
    playerName: string;
    gameId?: string;
    mmr?: number;
    level?: number;
    robotClass: RobotClassId;
    customization: RobotCustomization;
  }) {
    await this.connect();
    this.send({ type: 'room:join', ...opts });
  }

  leaveRoom() {
    this.send({ type: 'room:leave' });
    this.handlers.onRoomUpdate?.(null, this.playerId);
  }

  updatePlayer(patch: {
    ready?: boolean;
    robotClass?: RobotClassId;
    team?: 'blue' | 'red';
    customization?: RobotCustomization;
  }) {
    this.send({ type: 'room:updatePlayer', ...patch });
  }

  updateSettings(patch: {
    mode?: GameModeId;
    map?: MapId;
    brCount?: 50 | 100;
    tdmDurationMinutes?: 5 | 7 | 10;
    fillWithBots?: boolean;
    locked?: boolean;
    botDifficulty?: AIDifficulty;
    destructibleParts?: boolean;
  }) {
    this.send({ type: 'room:updateSettings', ...patch });
  }

  balanceTeams() {
    this.send({ type: 'room:balanceTeams' });
  }

  sendLobbyChat(text: string) {
    if (!text.trim()) return;
    this.send({ type: 'room:chat', text });
  }

  kickPlayer(targetPlayerId: string) {
    this.send({ type: 'room:kick', targetPlayerId });
  }

  startMatch() {
    this.send({ type: 'room:start' });
  }

  sendMatchState(state: {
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
  }) {
    if (this.connected) {
      this.send({ type: 'match:state', state });
    }
  }

  sendMatchFire(payload: {
    origin: [number, number, number];
    dir: [number, number, number];
    kind: string;
    damage: number;
  }) {
    if (this.connected) {
      this.send({ type: 'match:fire', payload });
    }
  }

  sendMatchSkill(classId: RobotClassId) {
    if (this.connected) {
      this.send({ type: 'match:skill', classId });
    }
  }

  sendMatchHit(payload: {
    attackerId: string;
    targetId: string;
    damage: number;
    isHeadshot: boolean;
    weapon: string;
    kind?: string;
  }) {
    if (this.connected) {
      this.send({ type: 'match:hit', ...payload });
    }
  }
}

export const multiplayerClient = new MultiplayerClient();
