import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  Ban,
  Copy,
  Eye,
  EyeOff,
  Globe,
  Lock,
  MessageSquare,
  Play,
  RefreshCw,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  Unlock,
  UserPlus,
  UserX,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  ARENA_MAPS,
  ARENA_MAP_LIST,
  GAME_MODES,
  GAME_MODE_LIST,
  ROBOT_CLASS_LIST,
  getRankForMmr,
} from '../game/constants';
import { multiplayerClient } from '../game/multiplayerClient';
import { getOnlineDisplayName } from '../game/progression';
import { soundEngine } from '../game/sound';
import {
  AIDifficulty,
  FriendPresenceInfo,
  FriendshipRecord,
  GameModeId,
  LobbyChatMessage,
  MapId,
  MultiplayerRoomState,
  PlayerProgression,
  PublicLobbyListing,
  RobotClassId,
} from '../game/types';

interface MultiplayerPanelProps {
  progression: PlayerProgression;
  room: MultiplayerRoomState | null;
  localPlayerId: string | null;
  connected: boolean;
  pingMs: number | null;
  errorMsg: string | null;
  publicLobbies: PublicLobbyListing[];
  lobbyChat: LobbyChatMessage[];
  friends: FriendshipRecord[];
  presenceMap: Record<string, FriendPresenceInfo>;
  isLinked: boolean;
  onToggleBlockName?: (name: string) => void;
  onOpenPrivacySettings?: () => void;
  onOpenProfile?: () => void;
  onInviteFriend?: (gameId: string, name: string) => void;
}

export function MultiplayerPanel({
  progression,
  room,
  localPlayerId,
  connected,
  pingMs,
  errorMsg,
  publicLobbies,
  lobbyChat,
  friends,
  presenceMap,
  isLinked,
  onToggleBlockName,
  onOpenPrivacySettings,
  onOpenProfile,
  onInviteFriend,
}: MultiplayerPanelProps) {
  const [joinCode, setJoinCode] = useState('');
  const [selectedMode, setSelectedMode] = useState<GameModeId>('4v4');
  const [selectedMap, setSelectedMap] = useState<MapId>('iron_dome');
  const [brCount, setBrCount] = useState<50 | 100>(100);
  const [tdmDurationMinutes, setTdmDurationMinutes] = useState<5 | 7 | 10>(7);
  const [fillWithBots, setFillWithBots] = useState(true);
  const [botDiff, setBotDiff] = useState<AIDifficulty>('normal');
  const [copied, setCopied] = useState(false);
  const [revealCode, setRevealCode] = useState(false);
  const [lobbyModeFilter, setLobbyModeFilter] = useState<'all' | GameModeId>('all');
  const [chatInput, setChatInput] = useState('');
  const [invitedIds, setInvitedIds] = useState<Record<string, boolean>>({});
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const mpModes = GAME_MODE_LIST.filter((m) => m.supportsMultiplayer);
  const localPlayer = room?.players.find((p) => p.id === localPlayerId);
  const isHost = !!localPlayer?.isHost;
  const onlineName = getOnlineDisplayName(progression);
  const streamerMode = progression.privacy?.streamerMode ?? false;
  const blockedSet = new Set(progression.privacy?.blockedNames ?? []);

  useEffect(() => {
    if (!room) {
      void multiplayerClient.requestPublicLobbies();
      return () => {
        multiplayerClient.unsubscribePublicLobbies();
      };
    }
  }, [room]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lobbyChat.length]);

  const handleCreatePrivate = () => {
    soundEngine.playUiClick();
    void multiplayerClient.createRoom({
      playerName: onlineName,
      gameId: progression.gameId,
      mmr: progression.mmr,
      level: progression.level,
      region: progression.profileRegion,
      robotClass: progression.selectedClass,
      customization: progression.customization[progression.selectedClass],
      mode: selectedMode,
      map: selectedMap,
      brCount,
      tdmDurationMinutes,
      fillWithBots,
      botDifficulty: botDiff,
      destructibleParts: progression.destructiblePartsEnabled,
    });
  };

  const handleMatchmake = () => {
    if (!progression.privacy?.allowPublicMatchmaking) return;
    soundEngine.playUiClick();
    void multiplayerClient.matchmake({
      playerName: onlineName,
      gameId: progression.gameId,
      mmr: progression.mmr,
      level: progression.level,
      region: progression.profileRegion,
      robotClass: progression.selectedClass,
      customization: progression.customization[progression.selectedClass],
      mode: selectedMode,
      map: selectedMap,
      brCount,
      tdmDurationMinutes,
    });
  };

  const handleJoinCode = (codeToJoin: string) => {
    const clean = codeToJoin.trim().toUpperCase();
    if (!clean) return;
    soundEngine.playUiClick();
    void multiplayerClient.joinRoom({
      code: clean,
      playerName: onlineName,
      gameId: progression.gameId,
      mmr: progression.mmr,
      level: progression.level,
      robotClass: progression.selectedClass,
      customization: progression.customization[progression.selectedClass],
    });
  };

  const copyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleSendChat = (e: FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    soundEngine.playUiClick();
    multiplayerClient.sendLobbyChat(chatInput);
    setChatInput('');
  };

  if (room) {
    const codeHidden = streamerMode && !revealCode;
    const isTeamMode = GAME_MODES[room.mode]?.teamBased ?? true;
    const sortedFriends = [...friends].sort((a, b) => {
      const sa = presenceMap[a.friend.gameId]?.status ?? 'offline';
      const sb = presenceMap[b.friend.gameId]?.status ?? 'offline';
      const score = (s: string) => (s === 'online' ? 0 : s === 'in_lobby' ? 1 : s === 'in_match' ? 2 : 3);
      return score(sa) - score(sb);
    });

    return (
      <div className="space-y-5">
        {room.countdownSeconds != null && (
          <div className="bg-emerald-500/15 border border-emerald-500/60 rounded-xl px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-emerald-200 font-bold text-sm">
              <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                All players ready! Match launching automatically in{' '}
                <span className="font-mono-num text-lg text-white">{room.countdownSeconds}s</span>...
              </span>
            </div>
            <span className="text-xs text-emerald-300">Unready to cancel</span>
          </div>
        )}

        <div className="bg-[#131822] border border-slate-800 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>
                  {room.isPrivate ? 'Private Room (Unlisted)' : 'Public Matchmaking Lobby'}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <Globe className="w-3 h-3 text-cyan-400" />
                  {room.region || 'Global'}
                </span>
                {typeof room.avgMmr === 'number' && (
                  <>
                    <span>·</span>
                    <span className="font-mono-num text-cyan-300">Avg {room.avgMmr} MMR</span>
                  </>
                )}
                {room.locked && (
                  <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                    · <Lock className="w-3 h-3" /> Locked
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2.5 mt-1">
                <span className="font-mono-num text-2xl font-bold text-amber-400 tracking-wider">
                  {codeHidden ? '••••••' : room.code}
                </span>
                {streamerMode && (
                  <button
                    onClick={() => setRevealCode((v) => !v)}
                    className="p-1.5 rounded bg-slate-800 text-slate-300 hover:bg-slate-700"
                    title={revealCode ? 'Hide Room Code' : 'Reveal Room Code'}
                  >
                    {revealCode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                )}
                <button
                  onClick={copyCode}
                  className="flex items-center gap-1.5 px-3 py-1 rounded bg-slate-800 text-xs text-slate-200 hover:bg-slate-700"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copied ? 'Copied' : 'Copy Code'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="flex items-center gap-1.5 text-slate-300 font-mono-num mr-1">
                {connected ? (
                  <Wifi className="w-4 h-4 text-emerald-400" />
                ) : (
                  <WifiOff className="w-4 h-4 text-red-400" />
                )}
                {pingMs ? `${pingMs} ms` : 'Connected'}
              </span>
              {isHost && isTeamMode && room.players.length >= 2 && (
                <button
                  onClick={() => {
                    soundEngine.playUiClick();
                    multiplayerClient.balanceTeams();
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-cyan-300 hover:bg-slate-700 font-semibold"
                  title="Balance Blue & Red teams by player MMR"
                >
                  <Scale className="w-3.5 h-3.5" />
                  Auto-Balance
                </button>
              )}
              {isHost && (
                <button
                  onClick={() => {
                    soundEngine.playUiClick();
                    multiplayerClient.updateSettings({ locked: !room.locked });
                  }}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border font-semibold ${
                    room.locked
                      ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {room.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  {room.locked ? 'Unlock Room' : 'Lock Room'}
                </button>
              )}
              <button
                onClick={() => multiplayerClient.leaveRoom()}
                className="px-4 py-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 font-semibold"
              >
                Leave Room
              </button>
            </div>
          </div>

          {errorMsg && <div className="text-xs text-red-400 font-medium">{errorMsg}</div>}

          {/* Room Settings (Host editable) */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Mode</label>
              <select
                disabled={!isHost}
                value={room.mode}
                onChange={(e) => {
                  const nextMode = e.target.value as GameModeId;
                  multiplayerClient.updateSettings({
                    mode: nextMode,
                    ...(nextMode === 'royale' ? { map: 'sky_island', brCount: room.brCount ?? 100 } : {}),
                  });
                }}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white disabled:opacity-60"
              >
                {mpModes.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Arena Map</label>
              <select
                disabled={!isHost}
                value={room.map}
                onChange={(e) => multiplayerClient.updateSettings({ map: e.target.value as MapId })}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white disabled:opacity-60"
              >
                {ARENA_MAP_LIST.map((m) => (
                  <option key={m.id} value={m.id}>
                    [{m.region}] {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Empty Slots</label>
              <button
                disabled={!isHost}
                onClick={() => multiplayerClient.updateSettings({ fillWithBots: !room.fillWithBots })}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-left text-white disabled:opacity-60"
              >
                {room.fillWithBots ? 'Add AI Bots' : 'Real Players Only'}
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Your Robot Class</label>
              <select
                value={localPlayer?.robotClass || 'blaze'}
                onChange={(e) =>
                  multiplayerClient.updatePlayer({ robotClass: e.target.value as RobotClassId })
                }
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              >
                {ROBOT_CLASS_LIST.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {room.mode === '4v4' && (
            <div className="bg-slate-900/90 border border-amber-500/40 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-300">
                <strong className="text-amber-300">4v4 Team Deathmatch:</strong>{' '}
                Blue vs Red · First to <strong className="text-white">40 Kills</strong> · Auto-fill with AI bots if under 8 players.
              </div>
              <div className="flex items-center gap-2">
                {([5, 7, 10] as const).map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    disabled={!isHost}
                    onClick={() => {
                      soundEngine.playUiClick();
                      multiplayerClient.updateSettings({ tdmDurationMinutes: mins });
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-bold disabled:opacity-60 ${
                      (room.tdmDurationMinutes ?? 7) === mins
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 border border-slate-700 text-slate-300'
                    }`}
                  >
                    {mins} Min
                  </button>
                ))}
              </div>
            </div>
          )}

          {room.mode === 'royale' && (
            <div className="bg-slate-900/90 border border-cyan-500/40 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-300">
                <strong className="text-cyan-300">Sky Drop Royale Lobby:</strong>{' '}
                Up to 24 humans online + AI robots up to{' '}
                <strong className="text-white">{room.brCount ?? 100} total combatants</strong>.
              </div>
              <div className="flex items-center gap-2">
                {([50, 100] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    disabled={!isHost}
                    onClick={() => {
                      soundEngine.playUiClick();
                      multiplayerClient.updateSettings({ brCount: cnt });
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-bold disabled:opacity-60 ${
                      (room.brCount ?? 100) === cnt
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 border border-slate-700 text-slate-300'
                    }`}
                  >
                    {cnt} Robots
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Connected Real Players Roster */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-display font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-cyan-400" />
                Connected Players ({room.players.length} / {room.mode === 'royale' ? 24 : 8})
              </h3>
              <span className="text-xs text-slate-400">
                {room.players.length >= 2
                  ? 'Mark Ready for automatic 5s countdown or wait for Host launch'
                  : 'Invite friends or wait for matchmaking players to join'}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {room.players.map((p, idx) => {
                const isSelf = p.id === localPlayerId;
                const isBlocked = !isSelf && blockedSet.has(p.name);
                const shownName = isSelf
                  ? p.name
                  : isBlocked
                  ? '[Muted Pilot]'
                  : streamerMode
                  ? `Pilot #${idx + 1}`
                  : p.name;
                const rank = getRankForMmr(p.mmr ?? 1000);

                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-lg px-4 py-3 gap-2"
                  >
                    <div>
                      <div className="font-semibold text-sm text-white flex items-center gap-1.5">
                        <span>
                          {shownName} {isSelf ? '(You)' : ''}
                        </span>
                        {p.isHost && <span className="text-amber-400 text-xs">HOST</span>}
                      </div>
                      <div className="text-xs text-slate-400">
                        Class: {p.robotClass.toUpperCase()} ·{' '}
                        {isTeamMode ? (
                          <>
                            Team:{' '}
                            <span className={p.team === 'blue' ? 'text-cyan-400' : 'text-red-400'}>
                              {p.team.toUpperCase()}
                            </span>
                          </>
                        ) : (
                          <span className="text-amber-300">SOLO DROP</span>
                        )}
                        {' · '}
                        <span className="font-mono-num" style={{ color: rank.color }}>
                          Lv {p.level ?? 1} · {p.mmr ?? 1000} MMR
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {isSelf && isTeamMode && (
                        <button
                          onClick={() =>
                            multiplayerClient.updatePlayer({
                              team: p.team === 'blue' ? 'red' : 'blue',
                            })
                          }
                          className="px-2.5 py-1 rounded bg-slate-800 text-xs text-slate-200 hover:bg-slate-700"
                        >
                          Swap Team
                        </button>
                      )}
                      {!isSelf && onToggleBlockName && (
                        <button
                          onClick={() => onToggleBlockName(p.name)}
                          className={`p-1.5 rounded text-xs ${
                            isBlocked
                              ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                              : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                          title={isBlocked ? 'Unmute / Unblock Player' : 'Mute / Hide Player Name'}
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {!isSelf && isHost && (
                        <button
                          onClick={() => {
                            soundEngine.playUiClick();
                            multiplayerClient.kickPlayer(p.id);
                          }}
                          className="p-1.5 rounded bg-slate-800 text-red-400 hover:bg-red-500/20"
                          title="Remove player from room"
                        >
                          <UserX className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <span
                        className={`text-xs font-semibold ${
                          p.ready ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        {p.ready ? 'READY' : 'WAITING'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-800">
            <button
              onClick={() => multiplayerClient.updatePlayer({ ready: !localPlayer?.ready })}
              className={`px-5 py-2.5 rounded-lg font-semibold text-sm ${
                localPlayer?.ready
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 border border-slate-600 text-slate-200'
              }`}
            >
              {localPlayer?.ready ? 'Ready Confirmed' : 'Mark Ready'}
            </button>
            {isHost && (
              <button
                onClick={() => multiplayerClient.startMatch()}
                className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-sm hover:bg-amber-400"
              >
                <Play className="w-4 h-4" />
                Launch Online Match
              </button>
            )}
          </div>
        </div>

        {/* Bottom Lobby Row: Invite Online Friends + Squad Lobby Chat */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Invite Friends */}
          <div className="bg-[#131822] border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-amber-400" />
                Invite Friends to Lobby
              </h3>
              {onOpenProfile && (
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="text-xs font-semibold text-cyan-400 hover:text-cyan-300"
                >
                  Manage Friends
                </button>
              )}
            </div>

            {!isLinked ? (
              <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3.5 text-xs text-slate-400 flex items-center justify-between gap-3">
                <span>Link your Google account in Profile to add friends and send live room invites.</span>
                {onOpenProfile && (
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold shrink-0"
                  >
                    Open Profile
                  </button>
                )}
              </div>
            ) : sortedFriends.length === 0 ? (
              <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3.5 text-xs text-slate-400">
                No friends added yet. Add teammates by 9-digit Player ID inside Profile.
              </div>
            ) : (
              <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                {sortedFriends.map((rec) => {
                  const f = rec.friend;
                  const status = presenceMap[f.gameId]?.status ?? 'offline';
                  const inSameRoom = room.players.some((p) => p.gameId === f.gameId);
                  const sent = invitedIds[f.gameId];

                  return (
                    <div
                      key={rec.pairId}
                      className="bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">
                          {f.playerName}{' '}
                          <span className="font-mono-num text-[11px] text-slate-400">#{f.gameId}</span>
                        </div>
                        <div
                          className={`text-[11px] ${
                            status === 'online'
                              ? 'text-emerald-400'
                              : status === 'in_lobby'
                              ? 'text-cyan-400'
                              : status === 'in_match'
                              ? 'text-amber-400'
                              : 'text-slate-500'
                          }`}
                        >
                          ●{' '}
                          {status === 'online'
                            ? 'Online'
                            : status === 'in_lobby'
                            ? 'In Lobby'
                            : status === 'in_match'
                            ? 'In Match'
                            : 'Offline'}
                        </div>
                      </div>

                      {inSameRoom ? (
                        <span className="text-[11px] text-emerald-400 font-semibold shrink-0">
                          In Room
                        </span>
                      ) : status !== 'offline' && !room.locked && onInviteFriend ? (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onInviteFriend(f.gameId, f.playerName);
                            setInvitedIds((prev) => ({ ...prev, [f.gameId]: true }));
                            setTimeout(
                              () => setInvitedIds((prev) => ({ ...prev, [f.gameId]: false })),
                              4000
                            );
                          }}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 shrink-0"
                        >
                          <Send className="w-3 h-3" />
                          {sent ? 'Invited' : 'Invite'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-500 shrink-0">
                          {room.locked ? 'Locked' : 'Offline'}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Squad Lobby Chat */}
          <div className="bg-[#131822] border border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-cyan-400" />
                Squad Lobby Chat
              </h3>
              {streamerMode && (
                <span className="text-[11px] text-amber-400">Hidden in Streamer Mode</span>
              )}
            </div>

            <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3 h-40 overflow-y-auto space-y-1.5 text-xs">
              {streamerMode ? (
                <div className="text-slate-500 text-center pt-12">
                  Chat is hidden while Streamer Mode is active in Settings.
                </div>
              ) : lobbyChat.length === 0 ? (
                <div className="text-slate-500 text-center pt-12">
                  Coordinate class picks, teams, and drop spots with your squad here.
                </div>
              ) : (
                lobbyChat
                  .filter((m) => !blockedSet.has(m.senderName))
                  .map((m) => (
                    <div key={m.id} className="leading-relaxed">
                      <span className="font-bold text-cyan-300">{m.senderName}:</span>{' '}
                      <span className="text-slate-200">{m.text}</span>
                    </div>
                  ))
              )}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={handleSendChat} className="flex gap-2">
              <input
                type="text"
                value={chatInput}
                maxLength={140}
                onChange={(e) => setChatInput(e.target.value.slice(0, 140))}
                placeholder="Type a quick squad message..."
                className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-cyan-600 text-white font-bold text-xs hover:bg-cyan-500 shrink-0"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const filteredLobbies = publicLobbies.filter(
    (r) => lobbyModeFilter === 'all' || r.mode === lobbyModeFilter
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Skill-Based Quick Matchmaking & Create Private Room */}
      <div className="lg:col-span-6 bg-[#131822] border border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-xl font-bold text-white">Play Online With Players</h3>
            <p className="text-sm text-slate-400 mt-1">
              Find players near your rank ({progression.mmr} Rank Pts) in {progression.profileRegion}, or make a private room for friends.
            </p>
          </div>
          {onOpenPrivacySettings && (
            <button
              onClick={onOpenPrivacySettings}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-emerald-300 hover:border-emerald-500/60 shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Privacy
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-slate-300">
          <span>
            Online Name: <strong className="text-white">{onlineName}</strong>
            {progression.privacy?.anonymousOnlineName && (
              <span className="ml-2 text-emerald-400">(Anonymous)</span>
            )}
          </span>
          <span className="font-mono-num text-cyan-300">
            {progression.profileRegion} · {progression.mmr} MMR
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Battle Mode</label>
            <select
              value={selectedMode}
              onChange={(e) => {
                const next = e.target.value as GameModeId;
                setSelectedMode(next);
                if (next === 'royale') setSelectedMap('sky_island');
              }}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
            >
              {mpModes.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Arena Map</label>
            <select
              value={selectedMap}
              onChange={(e) => setSelectedMap(e.target.value as MapId)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
            >
              {ARENA_MAP_LIST.map((m) => (
                <option key={m.id} value={m.id}>
                  [{m.region}] {m.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {selectedMode === '4v4' && (
          <div className="flex items-center justify-between gap-2 bg-slate-900/90 border border-amber-500/40 rounded-lg px-3.5 py-2">
            <span className="text-xs font-semibold text-amber-300">TDM Duration (First to 40 Kills)</span>
            <div className="flex items-center gap-2">
              {([5, 7, 10] as const).map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setTdmDurationMinutes(mins);
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-bold ${
                    tdmDurationMinutes === mins
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 border border-slate-700 text-slate-300'
                  }`}
                >
                  {mins} Min
                </button>
              ))}
            </div>
          </div>
        )}

        {selectedMode === 'royale' && (
          <div className="flex items-center justify-between gap-2 bg-slate-900/90 border border-cyan-500/40 rounded-lg px-3.5 py-2">
            <span className="text-xs font-semibold text-cyan-300">Royale Drop Size</span>
            <div className="flex items-center gap-2">
              {([50, 100] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setBrCount(cnt);
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-bold ${
                    brCount === cnt
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 border border-slate-700 text-slate-300'
                  }`}
                >
                  {cnt} Robots
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={fillWithBots}
              onChange={(e) => setFillWithBots(e.target.checked)}
              className="rounded border-slate-600 bg-slate-900 text-amber-500"
            />
            Fill empty slots with [BOT] AI
          </label>
          <select
            value={botDiff}
            onChange={(e) => setBotDiff(e.target.value as AIDifficulty)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white"
          >
            <option value="easy">Bot AI: Easy</option>
            <option value="normal">Bot AI: Normal</option>
            <option value="hard">Bot AI: Hard</option>
            <option value="expert">Bot AI: Expert</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            disabled={!progression.privacy?.allowPublicMatchmaking}
            onClick={handleMatchmake}
            className="flex-1 py-2.5 px-4 rounded-lg bg-amber-500 text-slate-950 font-bold text-sm hover:bg-amber-400 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
            title={
              progression.privacy?.allowPublicMatchmaking
                ? 'Find an open online match or start a public room'
                : 'Public matchmaking is turned off in Settings'
            }
          >
            {progression.privacy?.allowPublicMatchmaking
              ? 'Find Public Match'
              : 'Public Queue Off'}
          </button>
          <button
            onClick={handleCreatePrivate}
            className="flex-1 py-2.5 px-4 rounded-lg bg-cyan-600 text-white font-bold text-sm hover:bg-cyan-500 whitespace-nowrap"
          >
            Play With Friends (Code)
          </button>
        </div>

        {errorMsg && <div className="text-xs text-red-400 font-medium">{errorMsg}</div>}
      </div>

      {/* Right: Live Open Public Lobbies Browser + Join by Room Code */}
      <div className="lg:col-span-6 space-y-5">
        <div className="bg-[#131822] border border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-cyan-400" />
                Live Open Public Lobbies ({filteredLobbies.length})
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Join an open public queue directly in one click.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={lobbyModeFilter}
                onChange={(e) => setLobbyModeFilter(e.target.value as 'all' | GameModeId)}
                className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
              >
                <option value="all">All Modes</option>
                {mpModes.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  void multiplayerClient.requestPublicLobbies();
                }}
                className="p-2 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700"
                title="Refresh public lobbies"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {filteredLobbies.length === 0 ? (
            <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-5 text-xs text-slate-400 text-center">
              No public lobbies waiting right now. Click <strong className="text-amber-400">Quick Matchmaking</strong> to open a public lobby for others to join!
            </div>
          ) : (
            <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
              {filteredLobbies.map((lobby) => (
                <div
                  key={lobby.code}
                  className="bg-[#0B0E14] border border-slate-800 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      <span>{GAME_MODES[lobby.mode]?.name || lobby.mode}</span>
                      <span className="text-xs font-normal text-cyan-400">
                        · {ARENA_MAPS[lobby.map]?.name || lobby.map}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono-num mt-0.5">
                      Host: {streamerMode ? 'Hidden' : lobby.hostName} · {lobby.region} · Avg {lobby.avgMmr} MMR ·{' '}
                      <span className="text-emerald-400 font-semibold">
                        {lobby.players}/{lobby.maxPlayers} Players
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!progression.privacy?.allowPublicMatchmaking}
                    onClick={() => handleJoinCode(lobby.code)}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500 disabled:opacity-40 shrink-0"
                  >
                    Join Lobby
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Join by Room Code */}
        <div className="bg-[#131822] border border-slate-800 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-white">Join Room by Code</h3>
          <div className="flex gap-3">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase())}
              placeholder="E.g. A7K9P2"
              maxLength={8}
              className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 font-mono-num text-base tracking-widest text-white uppercase"
            />
            <button
              onClick={() => handleJoinCode(joinCode)}
              className="px-6 py-2.5 rounded-lg bg-slate-100 text-slate-950 font-bold text-sm hover:bg-white whitespace-nowrap"
            >
              Join Room
            </button>
          </div>
          <p className="text-xs text-slate-400">
            Private rooms never appear in the public list above. Share codes or use Friends Invites to squad up directly.
          </p>
        </div>
      </div>
    </div>
  );
}
