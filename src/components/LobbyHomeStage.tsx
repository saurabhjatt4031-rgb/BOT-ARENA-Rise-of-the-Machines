import { useState } from 'react';
import {
  Bell,
  Bot,
  ChevronRight,
  Coins,
  Crosshair,
  Flame,
  Gamepad2,
  Gift,
  Globe,
  HelpCircle,
  Link2,
  Lock,
  Map as MapIcon,
  Maximize2,
  MessageSquare,
  Play,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Swords,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  ARENA_MAP_LIST,
  ARENA_MAPS,
  GAME_MODE_LIST,
  GAME_MODES,
  TDM_MAP_IDS,
  getRankForMmr,
  ROBOT_CLASS_LIST,
  ROBOT_CLASSES,
} from '../game/constants';
import { formatKeyCodeLabel } from '../game/progression';
import { soundEngine } from '../game/sound';
import {
  AIDifficulty,
  FriendPresenceInfo,
  FriendRequestRecord,
  FriendshipRecord,
  GameModeId,
  IncomingRoomInvite,
  LobbyChatMessage,
  MapId,
  MultiplayerRoomState,
  PlayerProgression,
  RobotClassId,
} from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';
import { RankBadge } from './RankBadge';
import { RobotPreview3D } from './RobotPreview3D';

export type LobbySubScreen =
  | 'home'
  | 'profile'
  | 'multiplayer'
  | 'garage'
  | 'arenas'
  | 'missions'
  | 'settings';

const SHORT_ROLE_TAG: Record<RobotClassId, string> = {
  shadow: 'Stealth',
  titan: 'Shield',
  blaze: 'Speed',
  medic: 'Heal',
};

const SHORT_SKILL_SUMMARY: Record<RobotClassId, string> = {
  shadow: 'Cloaks invisible for 5s',
  titan: 'Projects a 150 HP barrier',
  blaze: '+40% turbo drive speed',
  medic: 'Heals nearby teammates',
};

interface LobbyHomeStageProps {
  prog: PlayerProgression;
  authUserLinked: boolean;
  selectedMode: GameModeId;
  selectedMap: MapId;
  brCount: 50 | 100;
  tdmDurationMinutes: 5 | 7 | 10;
  difficulty: AIDifficulty;
  showRankInLobby: boolean;
  totalRewardsReady: number;
  dailyAvailable: boolean;
  friends: FriendshipRecord[];
  incomingRequests: FriendRequestRecord[];
  presenceMap: Record<string, FriendPresenceInfo>;
  pendingInvites: IncomingRoomInvite[];
  mpRoom: MultiplayerRoomState | null;
  lobbyChat: LobbyChatMessage[];
  touchActive: boolean;
  rewardToast: string | null;
  onSelectMode: (mode: GameModeId) => void;
  onSelectMap: (map: MapId) => void;
  onSelectBrCount: (count: 50 | 100) => void;
  onSelectTdmDuration: (mins: 5 | 7 | 10) => void;
  onSelectDifficulty: (diff: AIDifficulty) => void;
  onToggleDestructibleParts: () => void;
  onSelectClass: (id: RobotClassId) => void;
  onNavigateTab: (tab: LobbySubScreen) => void;
  onOpenSeasonRank: () => void;
  onOpenSquadHub: () => void;
  onOpenFriendsDrawer: () => void;
  onClaimDailyCrate: () => void;
  onInviteFriend: (gameId: string) => void;
  onJoinRoomByCode: (roomCode: string) => void;
  onDismissInvite: (inviteId: string) => void;
  onStartMatch: () => void;
  onEnterFullscreen: () => void;
}

export function LobbyHomeStage({
  prog,
  authUserLinked,
  selectedMode,
  selectedMap,
  brCount,
  tdmDurationMinutes,
  difficulty,
  showRankInLobby,
  totalRewardsReady,
  dailyAvailable,
  friends,
  incomingRequests,
  presenceMap,
  pendingInvites,
  mpRoom,
  lobbyChat,
  touchActive,
  rewardToast,
  onSelectMode,
  onSelectMap,
  onSelectBrCount,
  onSelectTdmDuration,
  onSelectDifficulty,
  onToggleDestructibleParts,
  onSelectClass,
  onNavigateTab,
  onOpenSeasonRank,
  onOpenSquadHub,
  onOpenFriendsDrawer,
  onClaimDailyCrate,
  onInviteFriend,
  onJoinRoomByCode,
  onDismissInvite,
  onStartMatch,
  onEnterFullscreen,
}: LobbyHomeStageProps) {
  const [modePickerOpen, setModePickerOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [showInvitesDrawer, setShowInvitesDrawer] = useState(false);

  const rank = getRankForMmr(prog.mmr);
  const currentClass = ROBOT_CLASSES[prog.selectedClass] ?? ROBOT_CLASSES.blaze;
  const currentModeCfg = GAME_MODES[selectedMode];
  const currentMapCfg = ARENA_MAPS[selectedMap];
  const kb = prog.controls.keyBindings;

  const sortedFriends = [...friends].sort((a, b) => {
    const sa = presenceMap[a.friend.gameId]?.status ?? 'offline';
    const sb = presenceMap[b.friend.gameId]?.status ?? 'offline';
    const order = { in_lobby: 0, online: 1, in_match: 2, offline: 3 };
    return (order[sa] ?? 3) - (order[sb] ?? 3);
  });

  const onlineFriendCount = friends.filter((f) => {
    const st = presenceMap[f.friend.gameId]?.status;
    return st && st !== 'offline';
  }).length;

  const canInviteFriends = Boolean(mpRoom && !mpRoom.locked && mpRoom.status === 'lobby');
  const latestChat = lobbyChat.length > 0 ? lobbyChat[lobbyChat.length - 1] : null;

  return (
    <div className="relative w-full h-[100dvh] bg-[#070B13] text-slate-100 overflow-hidden select-none flex flex-col justify-between">
      {/* Full-Viewport Interactive 3D Robot Hangar Stage */}
      <div className="absolute inset-0 z-0">
        <RobotPreview3D
          variant="lobby"
          showCompanionDrone
          classId={prog.selectedClass}
          customization={prog.customization[prog.selectedClass] ?? prog.customization.blaze}
          expression="auto"
        />
      </div>

      {/* Crisp Edge Scrims (solid gradient, zero blur over WebGL) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#04070D]/92 via-[#04070D]/50 to-transparent z-10" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#04070D]/95 via-[#04070D]/55 to-transparent z-10" />

      {/* TOP HUD BAR — Battle-Royale Metallic Banner + Instant Utility Controls */}
      <header className="relative z-20 px-2.5 sm:px-5 pt-2 sm:pt-2.5 flex items-center justify-between gap-2 shrink-0">
        {/* Top-Left Player Identity & Coins */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onNavigateTab('profile');
            }}
            className="tactical-chamfer-sm flex items-center gap-2 bg-[#0D1322]/95 hover:bg-[#151F36] border border-amber-500/45 hover:border-amber-400 px-2.5 py-1 transition-colors text-left shrink-0"
            title="Player Profile & ID"
          >
            <RankBadge rankNumber={rank.rankNumber} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="font-display font-bold text-xs sm:text-sm text-white truncate max-w-[92px] sm:max-w-[130px]">
                  {prog.playerName}
                </span>
                {prog.nameCustomized && <Lock className="w-2.5 h-2.5 text-amber-400 shrink-0" />}
              </div>
              <div className="flex items-center gap-1 text-[10px] text-slate-300 font-mono-num leading-none">
                <span>Lv.{prog.level}</span>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300 font-bold">[{prog.specificGameIds.squadTag || 'BOT'}]</span>
              </div>
            </div>
          </button>

          {/* Coins & Rank */}
          <div className="tactical-chamfer-sm flex items-center gap-2 bg-[#0D1322]/92 border border-slate-700/80 px-2.5 py-1.5 text-[11px] sm:text-xs shrink-0">
            <div className="flex items-center gap-1 font-mono-num font-bold text-amber-400">
              <Coins className="w-3.5 h-3.5" />
              <span>{prog.coins.toLocaleString()}</span>
            </div>
            {showRankInLobby && (
              <>
                <span className="hidden md:inline text-slate-700">|</span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenSeasonRank();
                  }}
                  className="hidden md:flex items-center gap-1 font-semibold hover:text-white transition-colors"
                  style={{ color: rank.color }}
                  title="View Ranks & Season Progress"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span className="whitespace-nowrap">{rank.tier}</span>
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onNavigateTab('profile');
            }}
            className={`hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              authUserLinked
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                : 'bg-[#0D1322]/90 border-amber-500/50 text-amber-300 hover:bg-amber-500/15'
            }`}
            title={authUserLinked ? 'Cloud Save Active' : 'Save Progress with Google'}
          >
            {authUserLinked ? <UserCheck className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
            <span className="hidden lg:inline">{authUserLinked ? 'Saved' : 'Save Account'}</span>
          </button>
        </div>

        {/* Top-Right Brand + Clear Action Icons */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <span className="hidden xl:inline font-display text-base font-extrabold tracking-wider text-amber-400 mr-1">
            BOT ARENA
          </span>

          {/* Plain-language How to Play button */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setGuideOpen(true);
            }}
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/60 text-[11px] sm:text-xs font-bold text-cyan-200 whitespace-nowrap"
            title="How to Play & Controls Guide"
          >
            <HelpCircle className="w-3.5 h-3.5 text-cyan-300" />
            <span>How to Play</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenSeasonRank();
            }}
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded bg-[#0D1322]/90 hover:bg-slate-800 border border-slate-700/80 text-[11px] sm:text-xs font-semibold text-amber-300 whitespace-nowrap"
            title="Season & Rank Ladder"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Ranks</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenSquadHub();
            }}
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded bg-[#0D1322]/90 hover:bg-slate-800 border border-slate-700/80 text-[11px] sm:text-xs font-semibold text-slate-200 whitespace-nowrap"
            title="Squad Clan & Tag"
          >
            <Shield className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden md:inline">Squad</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenFriendsDrawer();
            }}
            className="relative flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded bg-[#0D1322]/90 hover:bg-slate-800 border border-slate-700/80 text-[11px] sm:text-xs font-semibold text-slate-200 whitespace-nowrap"
            title="Friends & Invites"
          >
            <Users className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden lg:inline">Friends</span>
            {incomingRequests.length > 0 && (
              <span className="px-1 py-0.5 rounded bg-amber-500 text-slate-950 font-mono-num text-[9px] font-extrabold leading-none">
                {incomingRequests.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setShowInvitesDrawer((v) => !v);
            }}
            className="relative p-1.5 sm:p-2 rounded bg-[#0D1322]/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200"
            title="Match Invites"
          >
            <Bell className="w-3.5 h-3.5 text-cyan-300" />
            {pendingInvites.length > 0 && (
              <span className="absolute -top-1 -right-1 px-1 py-0.5 rounded bg-cyan-500 text-slate-950 font-mono-num text-[9px] font-extrabold leading-none">
                {pendingInvites.length}
              </span>
            )}
          </button>

          <PWAInstallButton />

          {touchActive && (
            <button
              type="button"
              onClick={onEnterFullscreen}
              className="p-1.5 sm:p-2 rounded bg-[#0D1322]/90 hover:bg-slate-800 border border-slate-700/80 text-cyan-300"
              title="Fullscreen Horizontal"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onNavigateTab('settings');
            }}
            className="flex items-center gap-1 px-2 py-1.5 rounded bg-[#0D1322]/90 hover:bg-slate-800 border border-slate-700/80 text-[11px] sm:text-xs font-semibold text-slate-200 hover:text-amber-400 whitespace-nowrap"
            title="Controls, Sensitivity & Settings"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Controls</span>
          </button>
        </div>
      </header>

      {/* FLOATING TOAST / INVITE BANNER */}
      {(rewardToast || pendingInvites.length > 0 || showInvitesDrawer) && (
        <div className="pointer-events-none absolute top-14 inset-x-0 z-30 px-4 flex flex-col items-center gap-1.5">
          {rewardToast && (
            <div className="pointer-events-auto bg-[#0D1322]/95 border border-emerald-500/60 text-emerald-200 px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{rewardToast}</span>
            </div>
          )}

          {showInvitesDrawer && pendingInvites.length === 0 && (
            <div className="pointer-events-auto bg-[#0D1322]/95 border border-slate-700 rounded-lg px-3.5 py-2 flex items-center gap-3 text-xs text-slate-300">
              <span>No active room invites right now.</span>
              <button
                type="button"
                onClick={() => setShowInvitesDrawer(false)}
                className="p-0.5 text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {pendingInvites.map((invite) => (
            <div
              key={invite.id}
              className="pointer-events-auto bg-[#0D1322]/95 border border-cyan-500/70 rounded-lg px-3 py-2 flex items-center gap-3 text-xs"
            >
              <Bell className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="text-white">
                <strong className="text-cyan-300">{invite.fromName}</strong> invited you to{' '}
                <strong>{GAME_MODES[invite.mode]?.name || invite.mode}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onJoinRoomByCode(invite.roomCode);
                }}
                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold hover:bg-emerald-500 whitespace-nowrap"
              >
                Join
              </button>
              <button
                type="button"
                onClick={() => onDismissInvite(invite.id)}
                className="p-1 rounded bg-slate-800 text-slate-300"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* MIDDLE ZONE: Clean Battle-Royale Left & Right Rails — Zero Scroll, Open Center 3D Robot */}
      <div className="pointer-events-none relative z-20 flex-1 min-h-0 px-2 sm:px-4 py-1 flex items-center justify-between gap-2">
        {/* LEFT RAIL: Crystal-Clear Actions + Active Robot Power Summary */}
        <aside className="pointer-events-auto flex flex-col gap-1.5 w-32 sm:w-40 lg:w-48 max-h-full justify-center">
          {/* Quick Mode Highlight Banners */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onSelectMode('4v4');
              if (!TDM_MAP_IDS.includes(selectedMap)) onSelectMap('iron_dome');
              setModePickerOpen(true);
            }}
            className="tactical-chamfer-sm text-left border border-amber-400/70 bg-gradient-to-r from-[#26180B]/95 to-[#0D1322]/95 hover:border-amber-300 transition-colors px-2.5 py-1.5"
          >
            <div className="text-[9px] sm:text-[10px] font-extrabold tracking-wider text-amber-400 uppercase leading-tight truncate">
              4v4 Team Deathmatch
            </div>
            <div className="font-display font-bold text-xs sm:text-sm text-white truncate">
              First to 40 · {tdmDurationMinutes}m
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onSelectMode('royale');
              onSelectMap('sky_island');
              setModePickerOpen(true);
            }}
            className="tactical-chamfer-sm text-left border border-cyan-400/60 bg-gradient-to-r from-[#0F213B]/95 to-[#0D1322]/95 hover:border-amber-400 transition-colors px-2.5 py-1.5"
          >
            <div className="text-[9px] sm:text-[10px] font-extrabold tracking-wider text-cyan-300 uppercase leading-tight truncate">
              Battle Royale
            </div>
            <div className="font-display font-bold text-xs sm:text-sm text-white truncate">
              {brCount} Bot Sky Drop
            </div>
          </button>

          {/* Customize Robot & Colors */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onNavigateTab('garage');
            }}
            className="tactical-chamfer-sm flex items-center justify-between gap-1 px-2.5 py-1.5 bg-[#0D1322]/92 hover:bg-[#172136] border border-slate-700/80 hover:border-amber-500/70 text-[11px] sm:text-xs font-bold text-slate-100 transition-colors"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Bot className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Customize Bot</span>
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          {/* Daily Rewards & Missions */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onNavigateTab('missions');
            }}
            className="tactical-chamfer-sm flex items-center justify-between gap-1 px-2.5 py-1.5 bg-[#0D1322]/92 hover:bg-[#172136] border border-slate-700/80 hover:border-emerald-500/70 text-[11px] sm:text-xs font-bold text-slate-100 transition-colors"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" />
              <span>Missions</span>
            </span>
            {totalRewardsReady > 0 ? (
              <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 font-mono-num text-[9px] font-extrabold leading-none">
                {totalRewardsReady}
              </span>
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
          </button>

          {/* Edit Controls / Sensitivity */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onNavigateTab('settings');
            }}
            className="tactical-chamfer-sm flex items-center justify-between gap-1 px-2.5 py-1.5 bg-[#0D1322]/92 hover:bg-[#172136] border border-slate-700/80 hover:border-cyan-400/70 text-[11px] sm:text-xs font-bold text-slate-100 transition-colors"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Gamepad2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>Edit Controls</span>
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          {dailyAvailable && (
            <button
              type="button"
              onClick={onClaimDailyCrate}
              className="tactical-chamfer-sm flex items-center gap-1.5 px-2.5 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/80 text-[11px] font-bold text-amber-200 transition-colors"
            >
              <Gift className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">Claim Daily Gift</span>
            </button>
          )}

          {/* Active Robot Plain-English Skill Summary */}
          <div className="hidden md:block tactical-chamfer-sm bg-[#0D1322]/90 border border-slate-700/80 px-2.5 py-1.5 space-y-0.5">
            <div className="flex items-center justify-between gap-1">
              <span className="font-display font-bold text-xs text-white">{currentClass.name}</span>
              <span className="text-[10px] font-bold" style={{ color: currentClass.accentColor }}>
                {SHORT_ROLE_TAG[currentClass.id]}
              </span>
            </div>
            <div className="text-[10px] text-slate-300 leading-tight">
              <strong className="text-cyan-300">Skill:</strong> {SHORT_SKILL_SUMMARY[currentClass.id]}
            </div>
            <div className="text-[10px] text-slate-400 font-mono-num">
              {currentClass.maxHp + currentClass.maxShield} Total HP · {currentClass.primaryName}
            </div>
          </div>
        </aside>

        {/* CENTER 3D ROBOT VIEWPORT (Open & Interactive) */}
        <div className="flex-1 h-full flex items-end justify-center pb-2">
          <div className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#0B101B]/80 border border-slate-800/80 text-[10px] text-slate-400">
            <span>Drag robot to rotate · {currentClass.name}: {SHORT_SKILL_SUMMARY[currentClass.id]}</span>
          </div>
        </div>

        {/* RIGHT RAIL: 4-Robot Quick Picker + Friends Strip */}
        <aside className="pointer-events-auto flex flex-col gap-1.5 w-32 sm:w-40 lg:w-48 max-h-full justify-center">
          {/* Instant 4-Robot Switcher with 1-word Role */}
          <div className="tactical-chamfer-sm bg-[#0D1322]/92 border border-slate-700/80 p-1.5 space-y-1">
            <div className="text-[9px] sm:text-[10px] font-bold text-slate-400 px-0.5 flex items-center justify-between">
              <span>Pick Your Bot</span>
              <span className="text-amber-400 truncate">{currentClass.name}</span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {ROBOT_CLASS_LIST.map((r) => {
                const active = prog.selectedClass === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onSelectClass(r.id);
                    }}
                    className={`py-1 px-1.5 rounded text-left transition-colors border ${
                      active
                        ? 'bg-amber-500 border-amber-300 text-slate-950'
                        : 'bg-slate-900/90 border-slate-800 text-slate-200 hover:bg-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="text-[10px] sm:text-[11px] font-extrabold leading-tight truncate">
                      {r.name}
                    </div>
                    <div
                      className={`text-[9px] leading-tight truncate ${
                        active ? 'text-slate-900 font-bold' : 'text-slate-400'
                      }`}
                    >
                      {SHORT_ROLE_TAG[r.id]}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Friends Quick List */}
          <div className="tactical-chamfer-sm bg-[#0D1322]/92 border border-slate-700/80 p-1.5 space-y-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onOpenFriendsDrawer();
              }}
              className="w-full flex items-center justify-between gap-1 px-0.5 text-left hover:text-cyan-300 transition-colors"
            >
              <span className="text-[10px] sm:text-xs font-bold text-white flex items-center gap-1 truncate">
                <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-cyan-400 shrink-0" />
                <span>Friends</span>
              </span>
              <span className="font-mono-num text-[9px] sm:text-[10px] text-emerald-400 shrink-0">
                {onlineFriendCount} online
              </span>
            </button>

            <div className="hidden md:block space-y-1">
              {!authUserLinked ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onNavigateTab('profile');
                  }}
                  className="w-full py-1 px-1.5 rounded bg-slate-900 border border-slate-700 hover:border-amber-500/60 text-[10px] text-amber-300 font-semibold text-center truncate"
                >
                  Save &amp; Add Friends
                </button>
              ) : sortedFriends.length === 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenFriendsDrawer();
                  }}
                  className="w-full py-1 px-1.5 rounded bg-slate-900 border border-slate-700 hover:border-cyan-500/60 text-[10px] text-cyan-300 font-semibold flex items-center justify-center gap-1 truncate"
                >
                  <UserPlus className="w-3 h-3 shrink-0" />
                  Add by ID
                </button>
              ) : (
                sortedFriends.slice(0, 3).map((rec) => {
                  const f = rec.friend;
                  const pres = presenceMap[f.gameId];
                  const st = pres?.status ?? 'offline';
                  const fRank = getRankForMmr(f.mmr);
                  const joinable =
                    st === 'in_lobby' &&
                    pres?.roomCode &&
                    pres.roomCode !== mpRoom?.code &&
                    !pres.roomLocked;

                  return (
                    <div
                      key={rec.pairId}
                      className="flex items-center justify-between gap-1 bg-[#090D16] border border-slate-800/80 rounded px-1.5 py-0.5"
                    >
                      <div className="flex items-center gap-1 min-w-0">
                        <RankBadge rankNumber={fRank.rankNumber} size="sm" />
                        <span className="text-[10px] font-bold text-white truncate">
                          {f.playerName}
                        </span>
                      </div>
                      {canInviteFriends && st !== 'offline' ? (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onInviteFriend(f.gameId);
                          }}
                          className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-bold shrink-0"
                        >
                          Invite
                        </button>
                      ) : joinable && pres?.roomCode ? (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onJoinRoomByCode(pres.roomCode!);
                          }}
                          className="px-1.5 py-0.5 rounded bg-cyan-600 text-white text-[9px] font-bold shrink-0"
                        >
                          Join
                        </button>
                      ) : (
                        <span
                          className={`text-[9px] font-semibold shrink-0 ${
                            st === 'offline' ? 'text-slate-500' : 'text-emerald-400'
                          }`}
                        >
                          {st === 'offline' ? 'Off' : 'On'}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* BOTTOM HUD BAR — Clean Battle-Royale Pipe-Separated Dock + Mode Selector + Gold START CTA */}
      <footer className="relative z-20 px-2 sm:px-4 pb-1.5 sm:pb-2.5 flex items-end justify-between gap-2 shrink-0">
        {/* Bottom-Left: Squad Chat Bar + Pipe-Separated Menu Dock */}
        <div className="flex flex-col gap-1 min-w-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onNavigateTab('multiplayer');
            }}
            className="hidden sm:flex items-center gap-1.5 bg-[#0D1322]/90 hover:bg-[#131D32] border border-slate-800 rounded px-2.5 py-1 text-[10px] sm:text-[11px] text-slate-300 max-w-xs md:max-w-sm truncate transition-colors"
          >
            <MessageSquare className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="truncate">
              {mpRoom
                ? latestChat
                  ? `[Room] ${latestChat.senderName}: ${latestChat.text}`
                  : `Room ${mpRoom.code} (${mpRoom.players.length} players)`
                : 'Tap to join Online Squad or Play with Friends'}
            </span>
          </button>

          <nav className="tactical-chamfer-sm flex items-center bg-[#0D1322]/96 border border-slate-700/80 p-0.5 sm:p-1 overflow-hidden">
            {(
              [
                { id: 'garage', label: 'Robots', icon: Bot },
                { id: 'arenas', label: 'Maps', icon: MapIcon },
                { id: 'multiplayer', label: 'Online', icon: Globe },
                { id: 'missions', label: 'Missions', icon: Gift },
                { id: 'profile', label: 'Profile', icon: UserCheck },
              ] as { id: LobbySubScreen; label: string; icon: typeof Bot }[]
            ).map((item, idx) => {
              const Icon = item.icon;
              return (
                <div key={item.id} className="flex items-center shrink-0">
                  {idx > 0 && <span className="h-3.5 w-px bg-slate-700/80 mx-0.5 sm:mx-1" />}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onNavigateTab(item.id);
                    }}
                    className="flex items-center gap-1 px-1.5 sm:px-2.5 py-1 sm:py-1.5 rounded hover:bg-slate-800/90 text-[10px] sm:text-xs font-bold text-slate-200 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Icon className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                </div>
              );
            })}
          </nav>
        </div>

        {/* Bottom-Right: Unmistakable Mode Card + Online Squad + Giant Gold START Button */}
        <div className="flex items-stretch justify-end gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setModePickerOpen(true);
            }}
            className="tactical-chamfer-sm flex items-center justify-between gap-1.5 sm:gap-2 bg-[#0D1322]/96 hover:bg-[#151F35] border border-slate-600 hover:border-amber-400 px-2.5 sm:px-3.5 py-1 sm:py-1.5 text-left max-w-[155px] sm:max-w-[245px] transition-colors"
            title="Tap to change Game Mode, Map, or Bot Difficulty"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[9px] sm:text-[10px] font-bold text-amber-400 uppercase tracking-wider leading-tight">
                <Swords className="w-2.5 h-2.5 shrink-0" />
                <span className="truncate">
                  {selectedMode === 'royale' ? `${brCount} Bots` : 'Tap to Change Mode'}
                </span>
              </div>
              <div className="font-display font-bold text-[11px] sm:text-sm text-white truncate">
                {currentModeCfg.name}
              </div>
              <div className="hidden sm:block text-[10px] text-slate-300 truncate">
                {currentMapCfg.name} · {difficulty} bots
              </div>
            </div>
            <Sliders className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onNavigateTab('multiplayer');
            }}
            className="hidden md:flex tactical-chamfer-sm items-center gap-1.5 px-3.5 py-2 bg-[#0D1322]/96 hover:bg-slate-800 border border-cyan-500/50 text-cyan-300 font-display font-bold text-xs sm:text-sm tracking-wide whitespace-nowrap shrink-0"
          >
            <Globe className="w-4 h-4" />
            <span>{mpRoom ? `Room ${mpRoom.code}` : 'Play Online'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onStartMatch();
            }}
            className="tactical-cta-gold px-5 sm:px-9 py-1.5 sm:py-2 text-slate-950 font-display font-extrabold text-sm sm:text-xl tracking-wider transition-all flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow-lg shadow-amber-500/25"
          >
            <Play className="w-3.5 h-3.5 sm:w-5 sm:h-5 fill-current" />
            <span>START</span>
          </button>
        </div>
      </footer>

      {/* HOW TO PLAY & VISUAL CONTROLS GUIDE MODAL */}
      {guideOpen && (
        <div className="fixed inset-0 z-40 bg-[#05080F]/92 flex items-center justify-center p-3 sm:p-5">
          <div className="w-full max-w-3xl max-h-[90dvh] bg-[#111723] border border-cyan-500/50 rounded-xl overflow-hidden flex flex-col">
            <div className="px-4 py-3 sm:px-5 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <h2 className="font-display text-base sm:text-xl font-bold text-white flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-cyan-400" />
                How to Play BOT ARENA
              </h2>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
              {/* Step 1-2-3 Quick Overview */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3 space-y-1">
                  <div className="font-display font-bold text-amber-400">1. Pick a Robot</div>
                  <p className="text-slate-300 leading-relaxed">
                    Choose <strong>Shadow</strong> (turn invisible), <strong>Titan</strong> (energy shield), <strong>Blaze</strong> (speed boost), or <strong>Medic</strong> (healing aura).
                  </p>
                </div>
                <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3 space-y-1">
                  <div className="font-display font-bold text-cyan-300">2. Drive &amp; Aim</div>
                  <p className="text-slate-300 leading-relaxed">
                    Robots roll on 4 wheels, climb ramps, and jump. Use <strong>Scope</strong> to zoom in for long-range headshots.
                  </p>
                </div>
                <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3 space-y-1">
                  <div className="font-display font-bold text-emerald-400">3. Use Skills &amp; Super</div>
                  <p className="text-slate-300 leading-relaxed">
                    Collect glowing power pads on the map, use your bot&apos;s <strong>Special Skill</strong>, and unleash your <strong>Super</strong> at 100%.
                  </p>
                </div>
              </div>

              {/* PC vs Touch Controls Side by Side */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3.5 space-y-2">
                  <div className="font-display font-bold text-sm text-white flex items-center gap-1.5">
                    <Gamepad2 className="w-4 h-4 text-amber-400" />
                    PC Controls (Keyboard &amp; Mouse)
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-slate-300">
                    <div><strong className="text-white">{formatKeyCodeLabel(kb.forward)}/{formatKeyCodeLabel(kb.left)}/{formatKeyCodeLabel(kb.backward)}/{formatKeyCodeLabel(kb.right)}</strong> — Drive</div>
                    <div><strong className="text-white">Mouse</strong> — Aim Camera</div>
                    <div><strong className="text-amber-300">Left Click</strong> — Shoot</div>
                    <div><strong className="text-amber-300">Right Click</strong> — Power Shot</div>
                    <div><strong className="text-sky-300">{formatKeyCodeLabel(kb.scope || 'KeyV')} / MMB</strong> — Zoom Scope</div>
                    <div><strong className="text-emerald-300">{formatKeyCodeLabel(kb.crouch || 'KeyZ')} / Ctrl</strong> — Crouch Cover</div>
                    <div><strong className="text-white">{formatKeyCodeLabel(kb.jump)}</strong> — Jump</div>
                    <div><strong className="text-cyan-300">{formatKeyCodeLabel(kb.ability)}</strong> — Bot Skill</div>
                    <div><strong className="text-orange-300">{formatKeyCodeLabel(kb.ultimate)}</strong> — Super Power</div>
                    <div><strong className="text-white">R / 1-2</strong> — Reload / Swap Gun</div>
                    <div><strong className="text-orange-300">G / {formatKeyCodeLabel(kb.dash)}</strong> — Frag / Dash</div>
                  </div>
                </div>

                <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3.5 space-y-2">
                  <div className="font-display font-bold text-sm text-white flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-cyan-400" />
                    Phone &amp; Tablet Controls (Landscape)
                  </div>
                  <div className="space-y-1.5 text-slate-300">
                    <div><strong className="text-cyan-300">Left Thumbstick</strong> — Drive (push far to sprint)</div>
                    <div><strong className="text-white">Swipe Open Screen</strong> — Look Around &amp; Aim</div>
                    <div><strong className="text-amber-300">Hold &amp; Drag FIRE</strong> — Shoot &amp; Track Targets</div>
                    <div><strong className="text-sky-300">SCOPE</strong> — Toggle Zoom Crosshair</div>
                    <div><strong className="text-emerald-300">CROUCH / JUMP / DASH</strong> — Cover, Jump &amp; Boost</div>
                    <div><strong className="text-cyan-300">SKILL / SUPER</strong> — Trigger Robot Abilities</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-4 py-2.5 border-t border-slate-800 bg-[#0B0E14] flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setGuideOpen(false);
                  onNavigateTab('settings');
                }}
                className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-bold"
              >
                Adjust Sensitivity &amp; Keys
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setGuideOpen(false);
                }}
                className="px-5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold"
              >
                Got It!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODE & ARENA PICKER MODAL */}
      {modePickerOpen && (
        <div className="fixed inset-0 z-40 bg-[#05080F]/92 flex items-center justify-center p-2.5 sm:p-5">
          <div className="w-full max-w-4xl max-h-[92dvh] bg-[#111723] border border-slate-700 rounded-xl overflow-hidden flex flex-col">
            <div className="px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div>
                <h2 className="font-display text-base sm:text-xl font-bold text-white flex items-center gap-2">
                  <Crosshair className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
                  Pick Game Mode &amp; Map
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModePickerOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 sm:p-5 overflow-y-auto space-y-4">
              <div className="space-y-2">
                <div className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                  1. Choose Mode
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {GAME_MODE_LIST.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onSelectMode(m.id);
                        if (m.id === 'royale') onSelectMap('sky_island');
                      }}
                      className={`text-left p-2.5 rounded-lg border transition-colors ${
                        selectedMode === m.id
                          ? 'bg-amber-500/15 border-amber-500 text-white'
                          : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="font-display font-bold text-xs sm:text-sm truncate">{m.name}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-2">
                        {m.shortDesc}
                      </div>
                    </button>
                  ))}
                </div>

                {selectedMode === '4v4' && (
                  <div className="bg-[#0B0E14] border border-amber-500/40 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-amber-300">
                      TDM Match Duration (First to 40 Kills · 60s Tie Overtime)
                    </div>
                    <div className="flex items-center gap-2">
                      {([5, 7, 10] as const).map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onSelectTdmDuration(mins);
                          }}
                          className={`px-3 py-1 rounded text-xs font-bold ${
                            tdmDurationMinutes === mins
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-900 border border-slate-700 text-slate-300'
                          }`}
                        >
                          {mins} Min
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedMode === 'royale' && (
                  <div className="bg-[#0B0E14] border border-cyan-500/40 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-cyan-300">
                      Sky Drop Lobby Size (50 or 100 Robots)
                    </div>
                    <div className="flex items-center gap-2">
                      {([50, 100] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onSelectBrCount(cnt);
                          }}
                          className={`px-3 py-1 rounded text-xs font-bold ${
                            brCount === cnt
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-900 border border-slate-700 text-slate-300'
                          }`}
                        >
                          {cnt} Robots
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {(selectedMode === '4v4' || selectedMode === '2v2' || selectedMode === '1v1') && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-cyan-300 uppercase tracking-wider">
                    Featured TDM Maps (6 Balanced Arenas)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                    {TDM_MAP_IDS.map((mid) => {
                      const mp = ARENA_MAPS[mid];
                      const active = selectedMap === mid;
                      return (
                        <button
                          key={mid}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onSelectMap(mid);
                          }}
                          className={`p-2 rounded-lg border text-left transition-colors ${
                            active
                              ? 'bg-cyan-500/20 border-cyan-400 text-white'
                              : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <div className="font-display font-bold text-xs truncate">{mp.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">{mp.subtitle}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                    2. Choose Arena Map
                  </label>
                  <select
                    value={selectedMap}
                    onChange={(e) => onSelectMap(e.target.value as MapId)}
                    className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-2 text-xs sm:text-sm text-white"
                  >
                    {ARENA_MAP_LIST.map((mp) => (
                      <option key={mp.id} value={mp.id}>
                        {mp.region}: {mp.name} — {mp.subtitle}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                    3. Bot Difficulty &amp; Armor Damage
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={difficulty}
                      onChange={(e) => onSelectDifficulty(e.target.value as AIDifficulty)}
                      className="bg-[#0B0E14] border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
                    >
                      <option value="easy">Easy Bots</option>
                      <option value="normal">Normal Bots</option>
                      <option value="hard">Hard Bots</option>
                      <option value="expert">Expert Bots</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onToggleDestructibleParts();
                      }}
                      className="bg-[#0B0E14] border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-left text-white hover:border-slate-500 truncate"
                    >
                      Breakable Parts:{' '}
                      <strong className="text-amber-400">
                        {prog.destructiblePartsEnabled ? 'On' : 'Off'}
                      </strong>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-4 py-2.5 border-t border-slate-800 bg-[#0B0E14] flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setModePickerOpen(false)}
                className="px-3.5 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs font-semibold hover:bg-slate-700"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setModePickerOpen(false);
                  onStartMatch();
                }}
                className="flex items-center gap-1.5 px-5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-extrabold hover:bg-amber-400"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Start Match
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
