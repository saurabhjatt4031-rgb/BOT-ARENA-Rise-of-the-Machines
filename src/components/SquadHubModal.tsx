import { useState } from 'react';
import { Award, Check, Globe, Send, Shield, Users, X } from 'lucide-react';
import { getRankForMmr, ROBOT_CLASSES } from '../game/constants';
import { soundEngine } from '../game/sound';
import {
  FriendPresenceInfo,
  FriendshipRecord,
  MultiplayerRoomState,
  PlayerProgression,
} from '../game/types';
import { RankBadge } from './RankBadge';

interface SquadHubModalProps {
  prog: PlayerProgression;
  friends: FriendshipRecord[];
  presenceMap: Record<string, FriendPresenceInfo>;
  currentRoom: MultiplayerRoomState | null;
  onUpdateSquadTag: (tag: string) => void;
  onInviteFriend: (gameId: string) => void;
  onOpenMultiplayer: () => void;
  onClose: () => void;
}

export function SquadHubModal({
  prog,
  friends,
  presenceMap,
  currentRoom,
  onUpdateSquadTag,
  onInviteFriend,
  onOpenMultiplayer,
  onClose,
}: SquadHubModalProps) {
  const [tab, setTab] = useState<'overview' | 'members' | 'activity' | 'wars'>('overview');
  const [tagDraft, setTagDraft] = useState(prog.specificGameIds.squadTag || 'BOT');
  const [tagSaved, setTagSaved] = useState(false);

  const squadTag = prog.specificGameIds.squadTag || 'BOT';
  const squadLevel = Math.max(1, Math.floor(prog.seasonXp / 400) + 1);
  const levelProgress = prog.seasonXp % 400;
  const rank = getRankForMmr(prog.mmr);
  const canInvite = Boolean(currentRoom && !currentRoom.locked && currentRoom.status === 'lobby');

  const activityMilestones = [
    { label: 'Squad Warmup', target: 250, reward: '150 Coins', unlocked: prog.seasonXp >= 250 },
    { label: 'Frontline Unit', target: 750, reward: '300 Coins', unlocked: prog.seasonXp >= 750 },
    { label: 'Apex Division', target: 1500, reward: '500 Coins', unlocked: prog.seasonXp >= 1500 },
  ];

  return (
    <div className="fixed inset-0 z-40 bg-[#070A12] text-slate-100 flex flex-col overflow-hidden">
      {/* Header */}
      <header className="px-4 sm:px-6 py-3 border-b border-slate-800 bg-[#0B0F1A] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Shield className="w-5 h-5 text-amber-400" />
          <span className="font-display text-lg font-bold text-white">
            [{squadTag}] Squad Command
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline font-mono-num text-xs text-slate-400">
            Squad ID: {prog.specificGameIds.tdmId}
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            title="Close Squad Hub"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
        {/* Left Navigation Rail */}
        <nav className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-800 bg-[#0B0E14] p-4 flex lg:flex-col gap-2 overflow-x-auto">
          {(
            [
              ['overview', 'Overview'],
              ['members', `Members (${1 + friends.length})`],
              ['activity', 'Activity Rewards'],
              ['wars', 'Squad Skirmish'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setTab(id);
              }}
              className={`px-4 py-2.5 rounded-lg text-left text-xs sm:text-sm font-display font-bold whitespace-nowrap transition-colors ${
                tab === id
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#111723] text-slate-300 hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* Center Crest Emblem Column */}
        <section className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-800 bg-gradient-to-b from-[#12192A] to-[#090D16] p-6 flex flex-col items-center justify-center text-center gap-4">
          {/* 100% Original Geometric Mech Crest SVG */}
          <div className="w-40 h-44 flex items-center justify-center">
            <svg viewBox="0 0 160 180" className="w-full h-full drop-shadow-xl" aria-label="Original Mech Squad Crest">
              <defs>
                <linearGradient id="crestShieldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#1E293B" />
                  <stop offset="100%" stopColor="#0B0F1A" />
                </linearGradient>
              </defs>
              <path
                d="M80 8 L146 34 L138 118 L80 170 L22 118 L14 34 Z"
                fill="url(#crestShieldGrad)"
                stroke="#F59E0B"
                strokeWidth="4"
              />
              <path
                d="M80 22 L132 42 L125 110 L80 154 L35 110 L28 42 Z"
                fill="none"
                stroke="#38BDF8"
                strokeWidth="2"
                opacity="0.7"
              />
              <polygon points="80,44 108,74 96,112 64,112 52,74" fill="#0F172A" stroke="#CBD5E1" strokeWidth="2.5" />
              <polygon points="62,74 75,78 68,86" fill="#38BDF8" />
              <polygon points="98,74 85,78 92,86" fill="#38BDF8" />
              <polygon points="73,96 87,96 80,106" fill="#F59E0B" />
            </svg>
          </div>

          <div>
            <div className="font-display text-2xl font-extrabold text-white">
              [{squadTag}] {prog.playerName}
            </div>
            <div className="text-xs text-slate-400 font-mono-num mt-1">
              ID {prog.specificGameIds.tdmId} · {prog.profileRegion}
            </div>
          </div>

          <div className="w-full max-w-xs space-y-1.5">
            <div className="flex justify-between text-xs font-mono-num text-slate-300">
              <span>Squad Lv.{squadLevel}</span>
              <span>{levelProgress} / 400 XP</span>
            </div>
            <div className="h-2 bg-slate-900 border border-slate-700 rounded-full overflow-hidden">
              <div
                style={{ width: `${Math.round((levelProgress / 400) * 100)}%` }}
                className="h-full bg-amber-500"
              />
            </div>
          </div>
        </section>

        {/* Right Details Workspace */}
        <section className="lg:col-span-5 bg-[#0B0E14] p-5 sm:p-6 overflow-y-auto space-y-5">
          {tab === 'overview' && (
            <div className="space-y-4">
              <h3 className="font-display text-lg font-bold text-white">Squad Tag &amp; Profile</h3>
              <div className="bg-[#111723] border border-slate-800 rounded-xl p-4 space-y-3">
                <label className="block text-xs text-slate-400">Custom Squad Tag (max 12 chars)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={tagDraft}
                    maxLength={12}
                    onChange={(e) => {
                      setTagSaved(false);
                      setTagDraft(e.target.value.replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase());
                    }}
                    className="flex-1 bg-[#090D16] border border-slate-700 rounded-lg px-3 py-2 font-mono-num text-sm text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateSquadTag(tagDraft || 'BOT');
                      setTagSaved(true);
                    }}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs whitespace-nowrap"
                  >
                    {tagSaved ? <Check className="w-4 h-4" /> : 'Update Tag'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 font-mono-num">
                <div className="bg-[#111723] border border-slate-800 rounded-lg p-3.5">
                  <div className="text-[11px] text-slate-400 font-sans">Squad Roster</div>
                  <div className="text-xl font-bold text-white">{1 + friends.length} Pilots</div>
                </div>
                <div className="bg-[#111723] border border-slate-800 rounded-lg p-3.5">
                  <div className="text-[11px] text-slate-400 font-sans">Season XP</div>
                  <div className="text-xl font-bold text-amber-400">{prog.seasonXp}</div>
                </div>
              </div>
            </div>
          )}

          {tab === 'members' && (
            <div className="space-y-3">
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-cyan-400" />
                Squad Leader &amp; Connected Friends
              </h3>

              <div className="bg-[#111723] border border-amber-500/50 rounded-lg p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <RankBadge rankNumber={rank.rankNumber} size="sm" />
                  <div>
                    <div className="text-sm font-bold text-white">
                      {prog.playerName} <span className="text-xs text-amber-400">(You)</span>
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono-num">
                      #{prog.gameId} · {ROBOT_CLASSES[prog.selectedClass].name} · {prog.mmr} pts
                    </div>
                  </div>
                </div>
              </div>

              {friends.length === 0 ? (
                <div className="bg-[#111723] border border-slate-800 rounded-lg p-4 text-xs text-slate-400">
                  Add friends by their 9-digit Player ID to assemble your squad roster here.
                </div>
              ) : (
                friends.map((rec) => {
                  const f = rec.friend;
                  const fRank = getRankForMmr(f.mmr);
                  const pres = presenceMap[f.gameId];
                  const st = pres?.status ?? 'offline';
                  return (
                    <div
                      key={rec.pairId}
                      className="bg-[#111723] border border-slate-800 rounded-lg p-3 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <RankBadge rankNumber={fRank.rankNumber} size="sm" />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">{f.playerName}</div>
                          <div className="text-[11px] text-slate-400">
                            {st === 'offline' ? 'Offline' : 'Online'} · Lv.{f.level} · {f.region}
                          </div>
                        </div>
                      </div>
                      {canInvite && st !== 'offline' && (
                        <button
                          type="button"
                          onClick={() => onInviteFriend(f.gameId)}
                          className="flex items-center gap-1 px-3 py-1.5 rounded bg-amber-500 text-slate-950 font-bold text-xs"
                        >
                          <Send className="w-3 h-3" />
                          Invite
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'activity' && (
            <div className="space-y-4">
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-400" />
                Season Squad Milestones
              </h3>
              <div className="space-y-2.5">
                {activityMilestones.map((m) => (
                  <div
                    key={m.label}
                    className={`rounded-lg border p-3.5 flex items-center justify-between gap-3 ${
                      m.unlocked
                        ? 'bg-emerald-500/10 border-emerald-500/40'
                        : 'bg-[#111723] border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-bold text-white">{m.label}</div>
                      <div className="text-xs text-slate-400 font-mono-num">
                        {Math.min(prog.seasonXp, m.target)} / {m.target} Season XP · {m.reward}
                      </div>
                    </div>
                    <span className={`text-xs font-bold ${m.unlocked ? 'text-emerald-400' : 'text-slate-500'}`}>
                      {m.unlocked ? 'Unlocked' : 'In Progress'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'wars' && (
            <div className="bg-[#111723] border border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
                <Globe className="w-5 h-5 text-cyan-400" />
                Online Squad Skirmish
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Create or join a live 4v4 Team Deathmatch or Sky Drop Royale room with your friends and matchmake by skill rating and region.
              </p>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onClose();
                  onOpenMultiplayer();
                }}
                className="px-4 py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs"
              >
                Open Online Matchmaking
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
