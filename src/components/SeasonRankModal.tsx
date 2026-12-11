import { useState } from 'react';
import { Award, Check, Flame, Play, ShieldCheck, Trophy, X } from 'lucide-react';
import {
  getRankForMmr,
  RANK_THRESHOLDS,
} from '../game/constants';
import { soundEngine } from '../game/sound';
import { GameModeId, PlayerProgression } from '../game/types';
import { RankBadge } from './RankBadge';
import { RobotPreview3D } from './RobotPreview3D';

interface SeasonRankModalProps {
  prog: PlayerProgression;
  selectedMode: GameModeId;
  showRankInLobby: boolean;
  onToggleShowRankInLobby: (next: boolean) => void;
  onSelectRankedMode: (mode: GameModeId) => void;
  onStartMatch: () => void;
  onClose: () => void;
}

export function SeasonRankModal({
  prog,
  selectedMode,
  showRankInLobby,
  onToggleShowRankInLobby,
  onSelectRankedMode,
  onStartMatch,
  onClose,
}: SeasonRankModalProps) {
  const [rightTab, setRightTab] = useState<'overview' | 'ladder' | 'recap'>('overview');
  const [rankedTrack, setRankedTrack] = useState<'tdm' | 'royale'>(
    selectedMode === 'royale' ? 'royale' : 'tdm'
  );

  const rank = getRankForMmr(prog.mmr);
  const progressPct =
    rank.nextMmr !== null
      ? Math.min(
          100,
          Math.max(
            4,
            Math.round(((prog.mmr - rank.minMmr) / Math.max(1, rank.nextMmr - rank.minMmr)) * 100)
          )
        )
      : 100;

  const winRate =
    prog.totalMatches > 0 ? Math.round((prog.totalWins / prog.totalMatches) * 100) : 0;

  const upcomingTiers = RANK_THRESHOLDS.filter((t) => t.rankNumber >= rank.rankNumber).slice(0, 6);

  return (
    <div className="fixed inset-0 z-40 bg-[#070A12] text-slate-100 flex flex-col overflow-hidden">
      {/* Top Bar */}
      <header className="px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-800 bg-[#0B0F1A] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setRankedTrack('royale');
              onSelectRankedMode('royale');
            }}
            className={`px-3 py-1.5 text-xs sm:text-sm font-display font-bold tracking-wide border-b-2 transition-colors whitespace-nowrap ${
              rankedTrack === 'royale'
                ? 'border-amber-500 text-amber-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            SKY DROP RANKED
          </button>
          <span className="text-slate-700">|</span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setRankedTrack('tdm');
              onSelectRankedMode('4v4');
            }}
            className={`px-3 py-1.5 text-xs sm:text-sm font-display font-bold tracking-wide border-b-2 transition-colors whitespace-nowrap ${
              rankedTrack === 'tdm'
                ? 'border-amber-500 text-amber-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            ARENA TDM RANKED
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded bg-[#131822] border border-slate-700 font-mono-num text-xs font-bold text-amber-400">
            <Trophy className="w-3.5 h-3.5" />
            <span>{prog.mmr} Rank Points</span>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            title="Return to Lobby"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main 3-Zone Ranked Content */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
        {/* Left: Ranked Milestones & Combat Achievements */}
        <section className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-800 bg-[#0B0E14]/90 p-4 sm:p-5 flex flex-col gap-4 overflow-y-auto">
          <div>
            <div className="text-xs font-bold text-amber-400 uppercase tracking-wider">
              Competitive Circuit
            </div>
            <h2 className="font-display text-2xl font-bold text-white mt-0.5">
              Rank Division Climb
            </h2>
            <div className="text-xs text-slate-400 font-mono-num mt-1">
              Division #{rank.rankNumber} of 17 · {prog.mmr} Points
            </div>
            <div className="h-2 bg-slate-900 border border-slate-800 rounded-full overflow-hidden mt-2">
              <div
                style={{ width: `${progressPct}%`, backgroundColor: rank.color }}
                className="h-full transition-all"
              />
            </div>
          </div>

          <div className="space-y-2 pr-1">
            {upcomingTiers.map((tier) => {
              const isCurrent = tier.rankNumber === rank.rankNumber;
              return (
                <div
                  key={tier.rankNumber}
                  className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-3 ${
                    isCurrent
                      ? 'bg-amber-500/15 border-amber-500/70'
                      : 'bg-[#111723] border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <RankBadge rankNumber={tier.rankNumber} size="sm" dimmed={!isCurrent} />
                    <div className="min-w-0">
                      <div
                        className="text-xs font-bold truncate"
                        style={{ color: isCurrent ? tier.color : '#E2E8F0' }}
                      >
                        #{tier.rankNumber} {tier.tier}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">{tier.insignia}</div>
                    </div>
                  </div>
                  <span className="font-mono-num text-[11px] font-bold text-slate-300 shrink-0">
                    {isCurrent ? 'Current' : `${tier.minMmr} pts`}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Center: Live 3D Showcase */}
        <section className="lg:col-span-4 relative min-h-[280px] bg-[#080C14]">
          <RobotPreview3D
            variant="lobby"
            classId={prog.selectedClass}
            customization={prog.customization[prog.selectedClass] ?? prog.customization.blaze}
            expression="fierce"
          />
          <div className="pointer-events-none absolute bottom-3 inset-x-4 flex items-center justify-center">
            <div className="bg-[#0D1320]/90 border border-slate-700 px-3.5 py-1.5 rounded text-xs text-slate-200 flex items-center gap-2">
              <Award className="w-3.5 h-3.5 text-amber-400" />
              <span>{rank.insignia}</span>
            </div>
          </div>
        </section>

        {/* Right: Rank Card + Ladder / Recap Switcher */}
        <section className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-800 bg-[#0B0E14] p-4 sm:p-5 flex flex-col gap-4 overflow-y-auto">
          <div className="grid grid-cols-3 gap-1.5 bg-[#111723] border border-slate-800 rounded-lg p-1">
            {(
              [
                ['overview', 'Rank Card'],
                ['ladder', '17 Ranks'],
                ['recap', 'Season Stats'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setRightTab(id);
                }}
                className={`py-1.5 rounded text-xs font-bold transition-colors ${
                  rightTab === id
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {rightTab === 'overview' && (
            <div className="bg-gradient-to-b from-[#1A2234] to-[#111723] border border-amber-500/40 rounded-xl p-5 space-y-4 flex-1 flex flex-col justify-between">
              <div className="text-center space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  #{rank.rankNumber} · {rank.code}
                </div>
                <div className="font-display text-2xl font-extrabold" style={{ color: rank.color }}>
                  {rank.tier}
                </div>
                <div className="flex justify-center">
                  <RankBadge rankNumber={rank.rankNumber} size="lg" />
                </div>
                <div className="font-mono-num text-xs text-slate-300">
                  {rank.nextTier && rank.nextMmr !== null
                    ? `${prog.mmr} / ${rank.nextMmr} pts to ${rank.nextTier}`
                    : `${prog.mmr} pts · Max Tier Reached`}
                </div>
                <div className="h-2.5 bg-[#090D16] border border-slate-800 rounded-full overflow-hidden">
                  <div
                    style={{ width: `${progressPct}%`, backgroundColor: rank.color }}
                    className="h-full transition-all"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-800">
                <label className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer">
                  <span>Display Rank in Lobby</span>
                  <input
                    type="checkbox"
                    checked={showRankInLobby}
                    onChange={(e) => onToggleShowRankInLobby(e.target.checked)}
                    className="rounded bg-slate-900 border-slate-700 text-amber-500"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onClose();
                    onStartMatch();
                  }}
                  className="w-full py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-sm tracking-wider flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4 fill-current" />
                  GO TO MATCH
                </button>
              </div>
            </div>
          )}

          {rightTab === 'ladder' && (
            <div className="space-y-1.5 overflow-y-auto pr-1">
              {RANK_THRESHOLDS.map((item) => {
                const isCurrent = item.rankNumber === rank.rankNumber;
                const reached = prog.mmr >= item.minMmr;
                return (
                  <div
                    key={item.rankNumber}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border gap-2.5 text-xs ${
                      isCurrent
                        ? 'bg-amber-500/15 border-amber-500 text-white'
                        : reached
                        ? 'bg-[#111723] border-slate-700 text-slate-200'
                        : 'bg-[#090D16] border-slate-800/70 text-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <RankBadge rankNumber={item.rankNumber} size="sm" dimmed={!reached} />
                      <div className="min-w-0">
                        <div className="font-bold truncate" style={{ color: reached ? item.color : undefined }}>
                          #{item.rankNumber} {item.tier}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">{item.insignia}</div>
                      </div>
                    </div>
                    <div className="font-mono-num text-[11px] font-bold shrink-0">
                      {item.minMmr === 0 ? 'Start' : `${item.minMmr} pts`}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {rightTab === 'recap' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 font-mono-num">
                <div className="bg-[#111723] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400 font-sans">Matches</div>
                  <div className="text-xl font-bold text-white">{prog.totalMatches}</div>
                </div>
                <div className="bg-[#111723] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400 font-sans">Win Rate</div>
                  <div className="text-xl font-bold text-emerald-400">{winRate}%</div>
                </div>
                <div className="bg-[#111723] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400 font-sans">Eliminations</div>
                  <div className="text-xl font-bold text-amber-400">{prog.totalKills}</div>
                </div>
                <div className="bg-[#111723] border border-slate-800 rounded-lg p-3">
                  <div className="text-[11px] text-slate-400 font-sans">Total Damage</div>
                  <div className="text-xl font-bold text-cyan-400">
                    {prog.totalDamage.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="bg-[#111723] border border-slate-800 rounded-lg p-3.5 space-y-2">
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  Achievements ({prog.achievements.filter((a) => a.unlocked).length}/{prog.achievements.length})
                </div>
                {prog.achievements.map((ach) => (
                  <div
                    key={ach.id}
                    className="flex items-center justify-between text-xs py-1 border-t border-slate-800/70"
                  >
                    <span className={ach.unlocked ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                      {ach.unlocked ? <Check className="w-3 h-3 inline mr-1" /> : <Flame className="w-3 h-3 inline mr-1 text-slate-600" />}
                      {ach.title}
                    </span>
                    <span className="font-mono-num text-amber-400">+{ach.rewardCoins}c</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
