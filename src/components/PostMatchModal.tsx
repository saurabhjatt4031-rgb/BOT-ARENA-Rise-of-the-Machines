import { Award, Box, Crown, RotateCcw, Shield, Trophy, XCircle } from 'lucide-react';
import { ARENA_MAPS, GAME_MODES, getRankForMmr, ROBOT_CLASSES } from '../game/constants';
import { MatchResult, SquadMemberSummary } from '../game/types';
import { RankBadge } from './RankBadge';

interface PostMatchModalProps {
  result: MatchResult;
  currentMmr: number;
  onRematch: () => void;
  onReturnMenu: () => void;
}

function calcAccuracy(m: SquadMemberSummary): number {
  if (!m.shotsFired || m.shotsFired <= 0) return 0;
  return Math.min(100, Math.round((m.shotsHit / m.shotsFired) * 100));
}

function calcKd(kills: number, deaths: number): string {
  return (kills / Math.max(1, deaths)).toFixed(2);
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`;
}

export function PostMatchModal({
  result,
  currentMmr,
  onRematch,
  onReturnMenu,
}: PostMatchModalProps) {
  const modeCfg = GAME_MODES[result.mode];
  const mapCfg = ARENA_MAPS[result.map];
  const clsCfg = ROBOT_CLASSES[result.robotClass];
  const rank = getRankForMmr(currentMmr);
  const totalCoins = result.coinsEarned + result.destructionBonusCoins;

  const outcome = result.outcome ?? (result.victory ? 'victory' : 'defeat');
  const mvp = result.scoreboard.find((p) => p.id === result.mvpPlayerId) ?? result.scoreboard[0];
  const bluePlayers = result.scoreboard
    .filter((p) => p.team === 'blue')
    .sort((a, b) => b.kills - a.kills || b.damageDealt - a.damageDealt);
  const redPlayers = result.scoreboard
    .filter((p) => p.team === 'red' || p.team === 'boss')
    .sort((a, b) => b.kills - a.kills || b.damageDealt - a.damageDealt);

  const isRoyale = result.mode === 'royale';
  const sortedAll = [...result.scoreboard].sort(
    (a, b) => b.kills - a.kills || b.damageDealt - a.damageDealt
  );
  const topSoloPlayers = sortedAll.slice(0, 20);
  const playerInTopSolo = topSoloPlayers.some((p) => p.isPlayer);
  const soloDisplayRows = playerInTopSolo
    ? topSoloPlayers
    : [...topSoloPlayers, ...sortedAll.filter((p) => p.isPlayer)];

  const winningTeamLabel =
    outcome === 'draw'
      ? 'Match Ended in a Draw'
      : isRoyale
      ? outcome === 'victory'
        ? `#1 of ${result.totalCombatants ?? result.scoreboard.length} Robots — Last Standing`
        : `Placed #${result.placementRank ?? '?'} of ${result.totalCombatants ?? result.scoreboard.length} Robots`
      : !modeCfg.teamBased
      ? outcome === 'victory'
        ? `Winner · ${result.kills} Eliminations`
        : `${result.kills} Eliminations`
      : result.blueScore > result.redScore
      ? 'Blue Team Wins'
      : result.redScore > result.blueScore
      ? 'Red Team Wins'
      : outcome === 'victory'
      ? 'Blue Team Wins'
      : 'Red Team Wins';

  const renderScoreboardRows = (players: SquadMemberSummary[]) =>
    players.map((p) => {
      const isMvp = mvp && p.id === mvp.id;
      const acc = calcAccuracy(p);
      const kd = calcKd(p.kills, p.deaths);
      return (
        <tr
          key={p.id}
          className={`border-t border-slate-800/80 text-xs ${
            p.isPlayer ? 'bg-amber-500/10 text-white font-semibold' : 'text-slate-200'
          }`}
        >
          <td className="py-2 px-2.5 whitespace-nowrap">
            <div className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  p.team === 'blue' ? 'bg-cyan-400' : 'bg-red-500'
                }`}
              />
              <span className="truncate max-w-[140px]">
                {p.isPlayer ? `${p.name} (YOU)` : p.name}
              </span>
              {isMvp && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/70 text-[9px] font-black text-amber-300">
                  <Crown className="w-2.5 h-2.5" /> MVP
                </span>
              )}
            </div>
          </td>
          <td className="py-2 px-2 font-mono-num text-center font-bold text-white">{p.kills}</td>
          <td className="py-2 px-2 font-mono-num text-center text-slate-300">{p.deaths}</td>
          <td className="py-2 px-2 font-mono-num text-center text-cyan-300">{p.assists}</td>
          <td className="py-2 px-2 font-mono-num text-center text-amber-300">{p.headshots}</td>
          <td className="py-2 px-2 font-mono-num text-right text-slate-200">{p.damageDealt}</td>
          <td className="py-2 px-2 font-mono-num text-right text-emerald-300">{acc}%</td>
          <td className="py-2 px-2 font-mono-num text-right font-bold text-white">{kd}</td>
        </tr>
      );
    });

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0E14]/96 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-[#131822] border border-slate-700 rounded-2xl p-5 sm:p-6 w-full max-w-4xl max-h-[94vh] overflow-y-auto space-y-4">
        {/* Header: Victory / Defeat / Draw + Final Score + Rank */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3.5">
            <div
              className={`w-14 h-14 rounded-xl flex items-center justify-center shrink-0 ${
                outcome === 'victory'
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/50'
                  : outcome === 'draw'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50'
                  : 'bg-red-500/20 text-red-400 border border-red-500/50'
              }`}
            >
              {outcome === 'victory' ? (
                <Trophy className="w-8 h-8" />
              ) : outcome === 'draw' ? (
                <Shield className="w-8 h-8" />
              ) : (
                <XCircle className="w-8 h-8" />
              )}
            </div>
            <div>
              <div className="text-xs text-slate-400">
                {modeCfg.name} · {mapCfg.name} · {clsCfg.name} · Duration {formatDuration(result.durationPlayed)}
              </div>
              <div className="flex flex-wrap items-baseline gap-3">
                <h2
                  className={`font-display text-3xl font-black ${
                    outcome === 'victory'
                      ? 'text-amber-400'
                      : outcome === 'draw'
                      ? 'text-cyan-300'
                      : 'text-red-400'
                  }`}
                >
                  {isRoyale && outcome === 'victory'
                    ? 'VICTORY ROYALE'
                    : isRoyale
                    ? `RANK #${result.placementRank ?? '?'}`
                    : outcome === 'victory'
                    ? 'VICTORY'
                    : outcome === 'draw'
                    ? 'DRAW'
                    : 'DEFEAT'}
                </h2>
                <span className="text-sm font-bold text-slate-200">{winningTeamLabel}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {modeCfg.teamBased && (
              <div className="bg-[#0B0E14] border border-slate-800 rounded-xl px-4 py-2 text-center">
                <div className="text-[10px] font-semibold text-slate-400">FINAL SCORE</div>
                <div className="font-mono-num text-xl font-black flex items-center gap-2">
                  <span className="text-cyan-400">{result.blueScore}</span>
                  <span className="text-slate-600">:</span>
                  <span className="text-red-400">{result.redScore}</span>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2.5 bg-[#0B0E14] border border-slate-800 rounded-xl px-3 py-2">
              <RankBadge rankNumber={rank.rankNumber} size="md" />
              <div className="text-right">
                <div className="text-xs font-bold" style={{ color: rank.color }}>
                  #{rank.rankNumber} {rank.tier}
                </div>
                <div className="text-[11px] font-mono-num text-slate-400">
                  {currentMmr} pts ({rank.code})
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* MVP Showcase + Personal Summary */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {mvp && (
            <div className="md:col-span-5 bg-[#0B0E14] border border-amber-500/60 rounded-xl p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-black tracking-wider text-amber-400">
                    MATCH MVP
                  </div>
                  <div className="font-display text-base font-bold text-white truncate">
                    {mvp.isPlayer ? `${mvp.name} (YOU)` : mvp.name}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {modeCfg.teamBased ? (mvp.team === 'blue' ? 'Blue Team' : 'Red Team') : 'Top Combatant'} · {mvp.damageDealt} DMG
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0 font-mono-num">
                <div className="text-sm font-black text-amber-300">
                  {mvp.kills}/{mvp.deaths}/{mvp.assists}
                </div>
                <div className="text-[11px] text-slate-400">
                  K/D {calcKd(mvp.kills, mvp.deaths)} · {mvp.headshots} HS
                </div>
              </div>
            </div>
          )}

          {/* Player Personal Stats */}
          <div className={`${mvp ? 'md:col-span-7' : 'md:col-span-12'} grid grid-cols-3 sm:grid-cols-6 gap-2`}>
            <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400">Kills</div>
              <div className="font-mono-num text-lg font-bold text-white">{result.kills}</div>
            </div>
            <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400">Deaths</div>
              <div className="font-mono-num text-lg font-bold text-slate-300">{result.deaths}</div>
            </div>
            <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400">Assists</div>
              <div className="font-mono-num text-lg font-bold text-cyan-300">{result.assists}</div>
            </div>
            <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400">Headshots</div>
              <div className="font-mono-num text-lg font-bold text-amber-300">{result.headshots}</div>
            </div>
            <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400">Accuracy</div>
              <div className="font-mono-num text-lg font-bold text-emerald-300">{result.accuracy}%</div>
            </div>
            <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Box className="w-3 h-3 text-orange-400" /> Shattered
              </div>
              <div className="font-mono-num text-lg font-bold text-orange-400">
                {result.objectsDestroyed}
              </div>
            </div>
          </div>
        </div>

        {/* Detailed Full Match Scoreboard */}
        {result.scoreboard.length > 0 && (
          <div className="bg-[#0B0E14] border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-3.5 py-2 border-b border-slate-800 flex items-center justify-between text-xs font-bold text-slate-200">
              <span>
                {modeCfg.teamBased
                  ? 'DETAILED MATCH SCOREBOARD'
                  : `TOP COMBATANTS (${sortedAll.length} ROBOTS)`}
              </span>
              <span className="text-[11px] font-normal text-slate-400">
                {sortedAll.length > 20 ? 'Top 20 Shown · ' : ''}K · D · A · Headshots · Damage · Accuracy · K/D Ratio
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="text-[10px] font-bold text-slate-400 bg-slate-900/70">
                    <th className="py-2 px-2.5">PLAYER</th>
                    <th className="py-2 px-2 text-center">KILLS</th>
                    <th className="py-2 px-2 text-center">DEATHS</th>
                    <th className="py-2 px-2 text-center">ASSISTS</th>
                    <th className="py-2 px-2 text-center">HS</th>
                    <th className="py-2 px-2 text-right">DAMAGE</th>
                    <th className="py-2 px-2 text-right">ACC</th>
                    <th className="py-2 px-2 text-right">K/D</th>
                  </tr>
                </thead>
                <tbody>
                  {modeCfg.teamBased ? (
                    <>
                      {bluePlayers.length > 0 && (
                        <tr className="bg-cyan-950/30">
                          <td colSpan={8} className="py-1 px-2.5 text-[10px] font-black text-cyan-400 tracking-wider">
                            BLUE TEAM ({result.blueScore})
                          </td>
                        </tr>
                      )}
                      {renderScoreboardRows(bluePlayers)}
                      {redPlayers.length > 0 && (
                        <tr className="bg-red-950/30">
                          <td colSpan={8} className="py-1 px-2.5 text-[10px] font-black text-red-400 tracking-wider">
                            RED TEAM ({result.redScore})
                          </td>
                        </tr>
                      )}
                      {renderScoreboardRows(redPlayers)}
                    </>
                  ) : (
                    renderScoreboardRows(soloDisplayRows)
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Rewards Breakdown */}
        <div className="bg-[#0B0E14] border border-slate-800 rounded-xl p-3.5 grid grid-cols-2 sm:grid-cols-5 gap-3 items-center">
          <div>
            <div className="text-[11px] text-slate-400">Combat & Season XP</div>
            <div className="font-mono-num text-base font-bold text-cyan-400">+{result.xpEarned} XP</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Match Coins</div>
            <div className="font-mono-num text-base font-bold text-amber-400">+{result.coinsEarned}c</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Destruction Bonus</div>
            <div className="font-mono-num text-base font-bold text-orange-400">
              +{result.destructionBonusCoins}c
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Rank Points</div>
            <div
              className={`font-mono-num text-base font-bold ${
                result.mmrDelta >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {result.mmrDelta >= 0 ? `+${result.mmrDelta}` : result.mmrDelta}
            </div>
          </div>
          <div className="text-left sm:text-right">
            <div className="text-[11px] text-slate-400">Total Added</div>
            <div className="font-mono-num text-base font-bold text-amber-300">+{totalCoins} Coins</div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            onClick={onRematch}
            className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
          >
            <RotateCcw className="w-4 h-4" />
            Play Again
          </button>
          <button
            onClick={onReturnMenu}
            className="flex-1 py-3 px-4 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 font-semibold hover:bg-slate-700"
          >
            Return to Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
