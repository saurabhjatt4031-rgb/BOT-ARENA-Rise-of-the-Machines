import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Bomb,
  Camera,
  Crosshair,
  Eye,
  EyeOff,
  Flame,
  Gamepad2,
  HeartPulse,
  HelpCircle,
  Maximize2,
  Pause,
  RefreshCw,
  RotateCw,
  Shield,
  ShieldCheck,
  Skull,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  ARENA_MAPS,
  GAME_MODES,
  POWERUP_INFO,
  ROBOT_CLASSES,
} from '../game/constants';
import { createDefaultControls, formatKeyCodeLabel } from '../game/progression';
import { soundEngine } from '../game/sound';
import {
  ArenaGameEngine,
  MatchLaunchConfig,
} from '../game/three/ArenaGameEngine';
import {
  ControlsConfig,
  HudSnapshot,
  MatchResult,
  RobotClassId,
  TouchControlId,
} from '../game/types';
import { ControlsEditorPanel } from './ControlsEditorPanel';

interface ArenaGameViewProps {
  launchConfig: MatchLaunchConfig;
  showTouchControls: boolean;
  controls: ControlsConfig;
  onUpdateControls: (next: ControlsConfig) => void;
  muted: boolean;
  onToggleMute: () => void;
  onMatchEnd: (result: MatchResult, abilitiesUsed: number) => void;
  onExitMatch: () => void;
  engineRefOut?: React.MutableRefObject<ArenaGameEngine | null>;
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

export function ArenaGameView({
  launchConfig,
  showTouchControls,
  controls,
  onUpdateControls,
  muted,
  onToggleMute,
  onMatchEnd,
  onExitMatch,
  engineRefOut,
  onLocalStateSend,
  onLocalFireSend,
  onLocalSkillSend,
  onLocalHitReport,
}: ArenaGameViewProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const localEngineRef = useRef<ArenaGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [paused, setPaused] = useState(false);
  const [editingControls, setEditingControls] = useState(false);
  const [showControlsHelp, setShowControlsHelp] = useState(false);

  const [detectedTouch, setDetectedTouch] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0)
  );
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );

  // Multi-touch IDs so left thumbstick + FIRE target aim stick + open swipe + action taps work independently
  const moveTouchIdRef = useRef<number | null>(null);
  const aimTouchIdRef = useRef<number | null>(null);
  const fireTouchIdRef = useRef<number | null>(null);
  const stickOriginRef = useRef<{ x: number; y: number } | null>(null);
  const aimOriginRef = useRef<{ x: number; y: number } | null>(null);
  const fireOriginRef = useRef<{ x: number; y: number } | null>(null);
  const fireLastRef = useRef<{ x: number; y: number } | null>(null);
  const [stickKnob, setStickKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [fireKnob, setFireKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const prevScoresRef = useRef<{ blue: number; red: number }>({ blue: 0, red: 0 });
  const [blueScorePop, setBlueScorePop] = useState(false);
  const [redScorePop, setRedScorePop] = useState(false);

  const onMatchEndRef = useRef(onMatchEnd);
  onMatchEndRef.current = onMatchEnd;

  const touchActive =
    controls.mode === 'touch' ||
    (controls.mode === 'auto' && (showTouchControls || detectedTouch));
  const portraitBlocked =
    touchActive && controls.requireLandscapeOnMobile && isPortrait;

  useEffect(() => {
    localEngineRef.current?.setControlsConfig(controls);
  }, [controls]);

  useEffect(() => {
    const updateViewport = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    const onFirstTouch = () => setDetectedTouch(true);

    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    window.addEventListener('touchstart', onFirstTouch, { passive: true });

    if (touchActive && controls.requireLandscapeOnMobile) {
      const ori = (screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
      ori?.lock?.('landscape').catch(() => {});
    }

    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
      window.removeEventListener('touchstart', onFirstTouch);
    };
  }, [touchActive, controls.requireLandscapeOnMobile]);

  useEffect(() => {
    if (paused || portraitBlocked) {
      localEngineRef.current?.setTouchFire(false);
      localEngineRef.current?.setTouchFireSteer(0, 0);
      localEngineRef.current?.setTouchMove(0, 0);
      moveTouchIdRef.current = null;
      aimTouchIdRef.current = null;
      fireTouchIdRef.current = null;
      fireOriginRef.current = null;
      fireLastRef.current = null;
      setStickKnob({ x: 0, y: 0 });
      setFireKnob({ x: 0, y: 0 });
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    }
  }, [paused, portraitBlocked]);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new ArenaGameEngine(mount, launchConfig, {
      onHudUpdate: (snap) => {
        if (snap.blueScore !== prevScoresRef.current.blue) {
          prevScoresRef.current.blue = snap.blueScore;
          setBlueScorePop(true);
          setTimeout(() => setBlueScorePop(false), 320);
        }
        if (snap.redScore !== prevScoresRef.current.red) {
          prevScoresRef.current.red = snap.redScore;
          setRedScorePop(true);
          setTimeout(() => setRedScorePop(false), 320);
        }
        setHud(snap);
      },
      onMatchEnd: (res, abilities) => onMatchEndRef.current(res, abilities),
      onLocalStateSend,
      onLocalFireSend,
      onLocalSkillSend,
      onLocalHitReport,
    });
    engine.setControlsConfig(controls);
    localEngineRef.current = engine;
    if (engineRefOut) engineRefOut.current = engine;

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setShowControlsHelp(false);
        setPaused((p) => {
          if (p) setEditingControls(false);
          return !p;
        });
      } else if (e.code === 'KeyH') {
        setShowControlsHelp((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      engine.dispose();
      localEngineRef.current = null;
      if (engineRefOut) engineRefOut.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const requestHorizontalFullscreen = async () => {
    soundEngine.playUiClick();
    try {
      await rootRef.current?.requestFullscreen?.();
    } catch {
      // ignore if fullscreen denied
    }
    try {
      const ori = (screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
      await ori?.lock?.('landscape');
    } catch {
      // fallback: user rotates device manually
    }
    setIsPortrait(window.innerHeight > window.innerWidth);
  };

  const activeClassId = hud?.playerClass ?? launchConfig.playerClass;
  const cls = ROBOT_CLASSES[activeClassId] ?? ROBOT_CLASSES.blaze;
  const modeCfg = GAME_MODES[launchConfig.mode];
  const mapCfg = ARENA_MAPS[launchConfig.map];
  const arenaRadius = mapCfg.arenaRadius;
  const showSoloSafeBar =
    Boolean(hud) &&
    !hud?.isTeamPrepActive &&
    (hud?.startZoneRemaining ?? 0) > 0 &&
    !paused &&
    !portraitBlocked &&
    (hud?.respawnTimer ?? 0) <= 0;
  const showTeamPrepHud =
    Boolean(hud) &&
    Boolean(hud?.isTeamPrepActive) &&
    !paused &&
    !portraitBlocked &&
    (hud?.respawnTimer ?? 0) <= 0;
  const blueSquad = (hud?.squadMembers ?? []).filter((m) => m.team === 'blue');
  const redSquad = (hud?.squadMembers ?? []).filter((m) => m.team === 'red');
  const prepSecsLeft = Math.ceil(hud?.startZoneRemaining ?? 0);

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const defaults = createDefaultControls();
  const baseScale =
    controls.touchButtonSize === 'compact'
      ? 0.78
      : controls.touchButtonSize === 'large'
      ? 1.02
      : 0.88;
  const hudOpacity = Math.min(1, Math.max(0.2, controls.hudOpacity ?? 0.78));

  const isControlVisible = (id: TouchControlId) => !controls.touchHidden?.[id];

  const getTouchStyle = (id: TouchControlId) => {
    const pos = controls.touchPositions[id] ?? defaults.touchPositions[id];
    const x = controls.touchLeftHanded ? 100 - pos.x : pos.x;
    const partScale = controls.touchScales?.[id] ?? 1;
    const partOpacity = controls.touchOpacities?.[id] ?? controls.touchOpacity;
    return {
      left: `${x}%`,
      top: `${pos.y}%`,
      opacity: Math.min(1, Math.max(0.15, partOpacity)),
      transform: `translate(-50%, -50%) scale(${(baseScale * partScale).toFixed(2)})`,
    };
  };

  const kb = controls.keyBindings;

  const reticleGap = Math.min(18, Math.max(3, (hud?.spreadDegrees ?? 1.2) * 2.4));
  const isUrgentTime = Boolean(hud) && (hud!.timeRemaining <= 60 || hud!.overtimeActive);
  const skillBlocked =
    !hud ||
    hud.respawnTimer > 0 ||
    hud.isTeamPrepActive ||
    Boolean(hud.matchOutcome);
  const skillDurationPct =
    hud && hud.skillActive && hud.skillMaxDuration > 0
      ? Math.min(100, Math.max(0, (hud.skillActiveRemaining / hud.skillMaxDuration) * 100))
      : 0;
  const SkillIcon =
    activeClassId === 'shadow'
      ? EyeOff
      : activeClassId === 'titan'
      ? Shield
      : activeClassId === 'blaze'
      ? Flame
      : HeartPulse;

  return (
    <div ref={rootRef} className="relative w-full h-screen overflow-hidden bg-[#0B0E14] select-none">
      {/* Isolated WebGL mount container */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {/* Match Intensity Edge Pulse Vignette */}
      {hud?.intensityWarning && !hud.matchOutcome && (
        <div
          className="pointer-events-none fixed inset-0 z-10 animate-pulse"
          style={{ boxShadow: 'inset 0 0 85px rgba(239, 68, 68, 0.34)' }}
        />
      )}

      {/* Directional Damage Indicator & Red Edge Flash */}
      {hud && hud.damageFlashTimer > 0 && (
        <>
          <div
            className="pointer-events-none fixed inset-0 z-10"
            style={{
              opacity: Math.min(0.45, hud.damageFlashTimer * 0.85),
              boxShadow: 'inset 0 0 95px rgba(220, 38, 38, 0.72)',
            }}
          />
          <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
            <div
              style={{
                transform: `rotate(${-hud.damageDirectionDeg}deg)`,
                opacity: Math.min(1, hud.damageFlashTimer * 2.1),
              }}
              className="w-48 h-48 rounded-full flex items-start justify-center"
            >
              <div className="w-16 h-2.5 rounded-full bg-red-500 border border-amber-200/80 shadow-lg" />
            </div>
          </div>
        </>
      )}

      {/* Optical Tactical Scope Overlay (ADS) */}
      {hud?.isScoped && !hud?.matchOutcome && (hud?.respawnTimer ?? 0) <= 0 && !hud?.skyDropping && (
        <div
          className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center"
          style={{
            background:
              'radial-gradient(circle at center, transparent 28%, rgba(4, 9, 18, 0.45) 56%, rgba(2, 6, 14, 0.86) 100%)',
          }}
        >
          <div className="relative w-64 h-64 sm:w-80 sm:h-80 rounded-full border border-sky-400/50 flex items-center justify-center">
            <div className="absolute inset-3 rounded-full border border-sky-300/20" />
            {/* Horizontal & Vertical Hairlines */}
            <div className="absolute left-0 right-1/2 mr-5 h-px bg-sky-300/45" />
            <div className="absolute right-0 left-1/2 ml-5 h-px bg-sky-300/45" />
            <div className="absolute top-0 bottom-1/2 mb-5 w-px bg-sky-300/45" />
            <div className="absolute bottom-0 top-1/2 mt-5 w-px bg-sky-300/45" />
            <div className="absolute -bottom-7 px-2.5 py-0.5 rounded bg-slate-950/85 border border-sky-400/50 text-[10px] font-mono-num font-bold text-sky-300 tracking-wider">
              ADS {hud.scopeZoom.toFixed(1)}x
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Spread & Headshot Crosshair */}
      {!hud?.matchOutcome && (hud?.respawnTimer ?? 0) <= 0 && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center z-10">
          <div className="relative w-16 h-16 flex items-center justify-center">
            {/* Center dot */}
            <div
              className={`w-1.5 h-1.5 rounded-full ${
                hud?.headshotHit
                  ? 'bg-amber-300'
                  : hud?.crosshairHit
                  ? 'bg-amber-400'
                  : 'bg-cyan-300'
              }`}
            />
            {/* Top, Bottom, Left, Right dynamic spread ticks */}
            <div
              style={{ transform: `translateY(-${reticleGap + 5}px)` }}
              className={`absolute w-0.5 h-2.5 rounded-full transition-transform duration-75 ${
                hud?.headshotHit ? 'bg-amber-300' : hud?.crosshairHit ? 'bg-amber-400' : 'bg-cyan-300/90'
              }`}
            />
            <div
              style={{ transform: `translateY(${reticleGap + 5}px)` }}
              className={`absolute w-0.5 h-2.5 rounded-full transition-transform duration-75 ${
                hud?.headshotHit ? 'bg-amber-300' : hud?.crosshairHit ? 'bg-amber-400' : 'bg-cyan-300/90'
              }`}
            />
            <div
              style={{ transform: `translateX(-${reticleGap + 5}px)` }}
              className={`absolute h-0.5 w-2.5 rounded-full transition-transform duration-75 ${
                hud?.headshotHit ? 'bg-amber-300' : hud?.crosshairHit ? 'bg-amber-400' : 'bg-cyan-300/90'
              }`}
            />
            <div
              style={{ transform: `translateX(${reticleGap + 5}px)` }}
              className={`absolute h-0.5 w-2.5 rounded-full transition-transform duration-75 ${
                hud?.headshotHit ? 'bg-amber-300' : hud?.crosshairHit ? 'bg-amber-400' : 'bg-cyan-300/90'
              }`}
            />

            {/* Hit / Headshot Confirmation Marker */}
            {(hud?.crosshairHit || hud?.headshotHit) && (
              <div
                className={`absolute inset-0 flex items-center justify-center ${
                  hud.headshotHit ? 'text-amber-300 scale-110' : 'text-amber-400'
                }`}
              >
                <div className="w-5 h-0.5 bg-current rotate-45 absolute" />
                <div className="w-5 h-0.5 bg-current -rotate-45 absolute" />
              </div>
            )}

            {hud?.headshotHit && (
              <div className="absolute -top-5 text-[10px] font-black tracking-wider text-amber-300">
                HEADSHOT
              </div>
            )}

            {hud?.reloading && (
              <div className="absolute top-12 w-24 text-center">
                <div className="text-[10px] font-bold text-amber-300 tracking-wide">
                  RELOAD {Math.round(hud.reloadProgress * 100)}%
                </div>
                <div className="h-1 bg-slate-800 rounded overflow-hidden mt-0.5">
                  <div
                    style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
                    className="h-full bg-amber-400"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Top Scoreboard & Match Timer */}
      {hud && (
        <div
          style={{ opacity: hudOpacity }}
          className={`pointer-events-none fixed top-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 sm:gap-3.5 bg-[#0B0E14]/55 border rounded-lg px-3 py-1 transition-colors ${
            hud.intensityWarning ? 'border-red-500/80' : 'border-slate-700/70'
          }`}
        >
          {modeCfg.teamBased ? (
            <>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-cyan-400">BLUE</span>
                <span
                  className={`font-mono-num text-xl sm:text-2xl font-black text-white transition-transform duration-150 ${
                    blueScorePop ? 'scale-125 text-cyan-300' : 'scale-100'
                  }`}
                >
                  {hud.blueScore}
                </span>
              </div>
              <div className="h-6 w-px bg-slate-700" />
              <div className="text-center px-1.5">
                <div className="flex items-center justify-center gap-1.5">
                  {hud.overtimeActive && (
                    <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-red-500 text-white tracking-wider">
                      OVERTIME
                    </span>
                  )}
                  <span
                    className={`font-mono-num text-base sm:text-lg font-extrabold ${
                      isUrgentTime ? 'text-red-400 animate-pulse' : 'text-amber-400'
                    }`}
                  >
                    {launchConfig.mode === 'training' ? 'PRACTICE' : formatTime(hud.timeRemaining)}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 whitespace-nowrap">
                  Target: {hud.scoreToWin} Kills · {mapCfg.name}
                </div>
              </div>
              <div className="h-6 w-px bg-slate-700" />
              <div className="flex items-center gap-2">
                <span
                  className={`font-mono-num text-xl sm:text-2xl font-black text-white transition-transform duration-150 ${
                    redScorePop ? 'scale-125 text-red-400' : 'scale-100'
                  }`}
                >
                  {hud.redScore}
                </span>
                <span className="text-[11px] font-bold text-red-400">RED</span>
              </div>
            </>
          ) : launchConfig.mode === 'royale' ? (
            <div className="flex items-center gap-3 sm:gap-4">
              <div className="text-center">
                <div className="text-[10px] font-bold text-slate-400 tracking-wider">ALIVE</div>
                <div className="font-mono-num text-lg sm:text-xl font-black text-emerald-400 leading-none">
                  {hud.aliveCount}
                  <span className="text-xs text-slate-400">/{hud.totalCount}</span>
                </div>
              </div>
              <div className="h-6 w-px bg-slate-700" />
              <div className="text-center">
                <div
                  className={`font-mono-num text-base sm:text-lg font-extrabold ${
                    isUrgentTime ? 'text-red-400' : 'text-amber-400'
                  }`}
                >
                  {formatTime(hud.timeRemaining)}
                </div>
                <div className="text-[10px] text-slate-400 whitespace-nowrap">
                  Zone {Math.round(hud.zoneRadius)}m · {mapCfg.name}
                </div>
              </div>
              <div className="h-6 w-px bg-slate-700" />
              <div className="text-center">
                <div className="text-[10px] font-bold text-slate-400 tracking-wider">KILLS</div>
                <div className="font-mono-num text-lg sm:text-xl font-black text-cyan-300 leading-none">
                  {hud.kills}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <div
                className={`font-mono-num text-base sm:text-lg font-bold ${
                  isUrgentTime ? 'text-red-400' : 'text-amber-400'
                }`}
              >
                {formatTime(hud.timeRemaining)}
              </div>
              <div className="h-4 w-px bg-slate-700" />
              <div className="text-xs text-slate-200 font-medium">
                {launchConfig.mode === 'rush'
                  ? `Checkpoints: ${hud.rushCheckpoints}/${hud.rushTotalCheckpoints}`
                  : launchConfig.mode === 'lastbot'
                  ? `Alive: ${hud.aliveCount}/${hud.totalCount}`
                  : `Eliminations: ${hud.kills}/${hud.scoreToWin}`}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Top-Left Mini-Map Radar & Teammate Status */}
      {hud && (
        <div
          style={{ opacity: hudOpacity }}
          className="pointer-events-none fixed top-2.5 left-2.5 z-20 flex flex-col gap-1"
        >
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[#0B0E14]/55 border border-slate-700/80 relative overflow-hidden">
            <div className="absolute inset-2 rounded-full border border-slate-700/50" />
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-800/80" />
            <div className="absolute top-1/2 left-0 right-0 h-px bg-slate-800/80" />
            {(launchConfig.mode === 'royale' || launchConfig.mode === 'lastbot') && (
              <div
                style={{
                  width: `${Math.min(92, Math.max(8, (hud.zoneRadius / arenaRadius) * 88))}%`,
                  height: `${Math.min(92, Math.max(8, (hud.zoneRadius / arenaRadius) * 88))}%`,
                }}
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-red-500/80"
              />
            )}
            {hud.minimapPowerUps.map((pu, idx) => {
              const px = 50 + (pu.x / arenaRadius) * 44;
              const py = 50 + (pu.z / arenaRadius) * 44;
              return (
                <div
                  key={idx}
                  style={{ left: `${px}%`, top: `${py}%`, backgroundColor: POWERUP_INFO[pu.type].color }}
                  className="absolute w-1.5 h-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
                />
              );
            })}
            {hud.minimapActors
              .filter((a) => a.alive)
              .map((a) => {
                const px = 50 + (a.x / arenaRadius) * 44;
                const py = 50 + (a.z / arenaRadius) * 44;
                return (
                  <div
                    key={a.id}
                    style={{ left: `${px}%`, top: `${py}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${
                      a.isPlayer
                        ? 'w-2 h-2 bg-white ring-2 ring-cyan-400'
                        : a.isBoss
                        ? 'w-2.5 h-2.5 bg-amber-500'
                        : a.team === 'blue'
                        ? 'w-1.5 h-1.5 bg-cyan-400'
                        : 'w-1.5 h-1.5 bg-red-500'
                    }`}
                  />
                );
              })}
          </div>
          <div className="bg-[#0B0E14]/55 border border-slate-800/80 rounded px-1.5 py-0.5 text-[10px] text-slate-300 font-mono-num flex items-center gap-1.5">
            {modeCfg.teamBased && (
              <span className="text-amber-300 font-bold">
                #{hud.teamRank}/{hud.teamSize}
              </span>
            )}
            <span>K {hud.kills} · D {hud.deaths} · A {hud.assists} · HS {hud.headshots}</span>
          </div>

          {/* Live Blue Squad Status */}
          {modeCfg.teamBased && blueSquad.length > 0 && (
            <div className="hidden sm:flex flex-col gap-1 bg-[#0B0E14]/55 border border-slate-800/80 rounded-lg p-1.5 w-40">
              <div className="text-[10px] font-bold text-cyan-400 tracking-wide">BLUE TEAM STATUS</div>
              {blueSquad.map((mate) => {
                const hpPct = mate.alive ? Math.max(0, Math.round((mate.hp / Math.max(1, mate.maxHp)) * 100)) : 0;
                return (
                  <div key={mate.id} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span
                        className={`truncate font-semibold ${
                          mate.isPlayer ? 'text-amber-300' : mate.alive ? 'text-slate-200' : 'text-slate-500'
                        }`}
                      >
                        {mate.isPlayer ? 'You' : mate.name.replace('[BOT] ', '')}
                      </span>
                      <span className="font-mono-num text-[9px] text-slate-400 shrink-0 ml-1">
                        {mate.alive ? `${mate.kills}K` : `${Math.ceil(mate.respawnTimer)}s`}
                      </span>
                    </div>
                    <div className="h-1 bg-slate-800 rounded overflow-hidden">
                      <div
                        style={{ width: `${hpPct}%` }}
                        className={`h-full ${mate.alive ? 'bg-cyan-400' : 'bg-red-500/40'}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Top-Right Controls & Kill Feed */}
      <div className="fixed top-2.5 right-2.5 z-20 flex flex-col items-end gap-1.5">
        <div style={{ opacity: Math.max(0.55, hudOpacity) }} className="flex items-center gap-1 sm:gap-1.5">
          {touchActive && (
            <button
              onClick={requestHorizontalFullscreen}
              className="p-1.5 rounded-lg bg-[#0B0E14]/60 border border-slate-700/80 text-cyan-300 hover:border-cyan-500/70"
              title="Fullscreen Horizontal"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setShowControlsHelp((v) => !v);
            }}
            className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
              showControlsHelp
                ? 'bg-cyan-500 border-cyan-300 text-slate-950'
                : 'bg-[#0B0E14]/60 border-slate-700/80 text-cyan-300 hover:border-cyan-400'
            }`}
            title="Show Controls Guide (Press H)"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Controls</span>
          </button>
          <button
            onClick={() => localEngineRef.current?.cycleCameraMode()}
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#0B0E14]/60 border border-slate-700/80 text-[11px] font-semibold text-cyan-300 hover:border-cyan-500/70"
            title={`Switch Camera View (${formatKeyCodeLabel(kb.camera)})`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {hud?.cameraMode === 'shoulder'
                ? 'Close'
                : hud?.cameraMode === 'tactical'
                ? 'Top'
                : 'Normal'}
            </span>
          </button>
          <button
            onClick={() => {
              soundEngine.playUiClick();
              onToggleMute();
            }}
            className="p-1.5 rounded-lg bg-[#0B0E14]/60 border border-slate-700/80 text-slate-200 hover:border-slate-500"
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={() => {
              soundEngine.playUiClick();
              setShowControlsHelp(false);
              setPaused((p) => !p);
            }}
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#0B0E14]/60 border border-slate-700/80 text-[11px] font-semibold text-slate-100 hover:border-slate-500"
          >
            <Pause className="w-3.5 h-3.5" />
            Menu
          </button>
        </div>

        {hud && hud.killFeed.length > 0 && (
          <div style={{ opacity: hudOpacity }} className="pointer-events-none flex flex-col gap-1 items-end mt-0.5">
            {hud.killFeed.map((item) => (
              <div
                key={item.id}
                className="bg-[#0B0E14]/55 border border-slate-800/80 rounded px-2 py-0.5 text-[10px] flex items-center gap-1.5"
              >
                <span className={item.killerTeam === 'blue' ? 'text-cyan-400 font-semibold' : 'text-red-400 font-semibold'}>
                  {item.killer}
                </span>
                <span className="text-slate-500">[{item.weapon}]</span>
                {item.isHeadshot && (
                  <span className="px-1 py-0.2 rounded bg-amber-500/20 border border-amber-400/60 text-[9px] font-black text-amber-300">
                    HS
                  </span>
                )}
                <span className={item.victimTeam === 'blue' ? 'text-cyan-300' : 'text-red-300'}>
                  {item.victim}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Free Fire TDM Match Start: 5-Second Locked Countdown & Team Rosters */}
      {hud && showTeamPrepHud && (
        <div className="pointer-events-none fixed inset-x-0 top-[68px] z-30 flex justify-center px-3">
          <div className="w-[min(780px,92vw)] bg-[#0B0E14]/95 border-2 border-cyan-500/70 rounded-2xl p-3 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                <Swords className="w-4 h-4 text-amber-400" />
                TEAM DEATHMATCH · FIRST TEAM TO {hud.scoreToWin} KILLS WINS
              </div>
              <div className="text-[11px] font-semibold text-amber-300">
                MOVEMENT & FIRE LOCKED
              </div>
            </div>

            <div className="grid grid-cols-3 items-center gap-3">
              {/* Blue Team 4 Players */}
              <div className="bg-cyan-950/35 border border-cyan-500/40 rounded-xl p-2.5 space-y-1">
                <div className="text-[11px] font-black text-cyan-400 tracking-wide">
                  BLUE TEAM ({blueSquad.length})
                </div>
                <div className="space-y-0.5 text-xs">
                  {blueSquad.map((m) => (
                    <div
                      key={m.id}
                      className={`truncate ${m.isPlayer ? 'text-amber-300 font-bold' : 'text-slate-200'}`}
                    >
                      {m.isPlayer ? `${m.name} (YOU)` : m.name}
                    </div>
                  ))}
                </div>
              </div>

              {/* Giant 5, 4, 3, 2, 1 Countdown */}
              <div className="text-center space-y-1">
                <div className="text-[11px] font-bold tracking-widest text-slate-400">
                  MATCH STARTING IN
                </div>
                <div className="font-display text-5xl sm:text-6xl font-black text-amber-400 leading-none tabular-nums">
                  {Math.max(1, prepSecsLeft)}
                </div>
                <div className="text-[11px] text-slate-300 font-semibold">
                  Get Ready to Engage
                </div>
              </div>

              {/* Red Team 4 Players */}
              <div className="bg-red-950/35 border border-red-500/40 rounded-xl p-2.5 space-y-1 text-right">
                <div className="text-[11px] font-black text-red-400 tracking-wide">
                  RED TEAM ({redSquad.length})
                </div>
                <div className="space-y-0.5 text-xs">
                  {redSquad.map((m) => (
                    <div key={m.id} className="truncate text-slate-200">
                      {m.name}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="border-t border-slate-800 pt-2 text-center text-[11px] text-slate-300">
              {touchActive
                ? 'Tip: Left stick drives · Swipe open screen to aim · Hold & drag FIRE to shoot · Tap SCOPE to zoom'
                : `Quick Controls: ${formatKeyCodeLabel(kb.forward)}/${formatKeyCodeLabel(kb.left)}/${formatKeyCodeLabel(kb.backward)}/${formatKeyCodeLabel(kb.right)} Drive · Left-Click Shoot · ${formatKeyCodeLabel(kb.scope || 'KeyV')} Scope · ${formatKeyCodeLabel(kb.ability)} Skill · ${formatKeyCodeLabel(kb.ultimate)} Super`}
            </div>
          </div>
        </div>
      )}

      {/* Solo Mode 30s Safe Circle Countdown Bar (no robot selection) */}
      {hud && showSoloSafeBar && (
        <div
          onTouchStart={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed top-[66px] left-1/2 -translate-x-1/2 z-30 bg-[#0B0E14]/94 border border-cyan-500/60 rounded-xl px-3 py-1.5 flex items-center gap-3"
        >
          <div className="flex items-center gap-1.5 shrink-0">
            <ShieldCheck className="w-4 h-4 text-cyan-300 shrink-0" />
            <span className="text-[11px] font-bold text-cyan-300 whitespace-nowrap">
              Safe Circle
            </span>
            <span className="font-mono-num text-xs font-extrabold text-white whitespace-nowrap">
              {Math.ceil(hud.startZoneRemaining)}s Shield
            </span>
          </div>

          <button
            type="button"
            onTouchStart={(e) => {
              e.stopPropagation();
              localEngineRef.current?.endStartZoneEarly();
            }}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              localEngineRef.current?.endStartZoneEarly();
            }}
            className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] whitespace-nowrap"
            title="Close starting safe circle and start fighting immediately"
          >
            Fight Now
          </button>
        </div>
      )}

      {/* Sky-Drop Altitude & Glider Instructions */}
      {hud && hud.skyDropping && !paused && !portraitBlocked && !hud.matchOutcome && (
        <div className="pointer-events-none fixed top-[68px] left-1/2 -translate-x-1/2 z-30 bg-[#0B0E14]/94 border border-cyan-400/75 rounded-xl px-4 py-1.5 flex items-center gap-3">
          <span className="text-[11px] font-black text-cyan-300 tracking-wide">
            SKY DROP · {hud.skyAltitude}m
          </span>
          <span className="text-[11px] text-slate-200 whitespace-nowrap">
            {touchActive
              ? 'Steer to land · Hold DIVE to drop fast'
              : 'Steer WASD to land · Hold Shift / Space to dive fast'}
          </span>
        </div>
      )}

      {/* Dramatic BATTLE START Slam Callout */}
      {hud && hud.battleStartFlash > 0 && !paused && !portraitBlocked && (
        <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-30 bg-[#0B0E14]/95 border-2 border-amber-400 rounded-xl px-7 py-2.5 text-center">
          <div className="font-display text-2xl sm:text-3xl font-black tracking-wider text-amber-400 leading-none">
            BATTLE START!
          </div>
          <div className="text-[11px] sm:text-xs font-semibold text-slate-200 mt-1 whitespace-nowrap">
            {modeCfg.name} · First to {hud.scoreToWin} Eliminations
          </div>
        </div>
      )}

      {/* Kill Streak / Headshot Announcement Callout */}
      {hud?.killAnnouncement && hud.battleStartFlash <= 0 && !hud.matchOutcome && (
        <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-30 bg-[#0B0E14]/95 border-2 border-amber-400 rounded-xl px-6 py-2 flex items-center gap-2">
          <Flame className="w-5 h-5 text-amber-400 shrink-0" />
          <span className="font-display text-lg sm:text-2xl font-black tracking-wider text-amber-300">
            {hud.killAnnouncement}
          </span>
        </div>
      )}

      {/* Mode Specific Center Progress Bars (Capture / Boss) */}
      {hud && launchConfig.mode === 'capture' && (
        <div
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-20 bg-[#0B0E14]/90 border border-slate-700 rounded-lg px-4 py-1.5 w-64 sm:w-72 ${
            showTeamPrepHud || showSoloSafeBar ? 'top-[128px]' : 'top-20'
          }`}
        >
          <div className="flex justify-between text-[11px] font-semibold mb-1">
            <span className="text-cyan-400">ENERGY NODE</span>
            <span className="text-slate-300 font-mono-num">
              {hud.captureOwner === 'neutral' ? 'CONTESTED' : `${hud.captureOwner.toUpperCase()} CONTROL`}
            </span>
          </div>
          <div className="h-2 bg-slate-800 rounded overflow-hidden relative">
            <div
              style={{ width: `${Math.abs(hud.captureProgress)}%` }}
              className={`h-full transition-all ${
                hud.captureProgress >= 0 ? 'bg-cyan-400' : 'bg-red-500'
              }`}
            />
          </div>
        </div>
      )}

      {hud && launchConfig.mode === 'bosshunt' && hud.bossHp > 0 && (
        <div
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-20 bg-[#0B0E14]/90 border border-amber-500/60 rounded-lg px-4 py-1.5 w-72 sm:w-80 ${
            showTeamPrepHud || showSoloSafeBar ? 'top-[128px]' : 'top-20'
          }`}
        >
          <div className="flex justify-between text-xs font-bold mb-1">
            <span className="text-amber-400">OMEGA CORE [BOSS]</span>
            <span className="font-mono-num text-white">
              {hud.bossHp} / {hud.bossMaxHp}
            </span>
          </div>
          <div className="h-2 bg-slate-800 rounded overflow-hidden">
            <div
              style={{ width: `${(hud.bossHp / hud.bossMaxHp) * 100}%` }}
              className="h-full bg-amber-500"
            />
          </div>
        </div>
      )}

      {/* Status Banner */}
      {hud?.statusBanner && hud.battleStartFlash <= 0 && !hud.killAnnouncement && !hud.matchOutcome && (
        <div
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-20 bg-[#0B0E14]/95 border border-amber-500/70 rounded-lg px-5 py-1.5 text-xs sm:text-sm font-display font-bold text-amber-300 tracking-wide ${
            showTeamPrepHud || showSoloSafeBar ? 'top-[146px]' : 'top-36'
          }`}
        >
          {hud.statusBanner}
        </div>
      )}

      {/* Death & Spectator Camera Overlay (non-blocking so teammate orbit is visible) */}
      {hud && hud.respawnTimer > 0 && !hud.matchOutcome && (
        <div className="pointer-events-none fixed inset-x-0 top-24 z-30 flex justify-center px-4">
          <div className="bg-[#0B0E14]/95 border-2 border-red-500/80 rounded-xl px-6 py-3.5 text-center space-y-1.5 max-w-md">
            <div className="flex items-center justify-center gap-2 text-xs font-bold text-red-400">
              <Skull className="w-4 h-4" />
              <span>ELIMINATED</span>
              {hud.eliminatedBy?.isHeadshot && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400 text-[10px] text-amber-300">
                  HEADSHOT
                </span>
              )}
            </div>
            {hud.eliminatedBy && (
              <div className="text-sm font-semibold text-white">
                Eliminated by{' '}
                <span className="text-red-400 font-bold">{hud.eliminatedBy.killerName}</span> ·{' '}
                <span className="text-amber-300">{hud.eliminatedBy.weapon}</span>
              </div>
            )}
            <div className="flex items-center justify-center gap-2 text-xs text-cyan-300 pt-0.5">
              <Eye className="w-3.5 h-3.5" />
              <span>Spectator Cam Active ·</span>
              <span className="font-mono-num font-bold text-amber-400">
                {launchConfig.mode === 'royale' || launchConfig.mode === 'lastbot'
                  ? 'Eliminated — No Respawns'
                  : `Respawning in ${hud.respawnTimer.toFixed(1)}s`}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Match End Victory/Defeat Cinematic Banner (2.6s camera orbit before scoreboard) */}
      {hud && hud.matchOutcome && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center p-4">
          <div
            className={`bg-[#0B0E14]/94 border-2 rounded-2xl px-10 py-6 text-center space-y-2 ${
              hud.matchOutcome === 'victory'
                ? 'border-amber-400'
                : hud.matchOutcome === 'defeat'
                ? 'border-red-500'
                : 'border-cyan-400'
            }`}
          >
            <div className="text-xs font-bold tracking-widest text-slate-300">
              {launchConfig.mode === 'royale' ? 'SKY DROP ROYALE COMPLETE' : 'MATCH COMPLETE'}
            </div>
            <div
              className={`font-display text-4xl sm:text-5xl font-black tracking-wider ${
                hud.matchOutcome === 'victory'
                  ? 'text-amber-400'
                  : hud.matchOutcome === 'defeat'
                  ? 'text-red-400'
                  : 'text-cyan-300'
              }`}
            >
              {launchConfig.mode === 'royale' && hud.matchOutcome === 'victory'
                ? 'VICTORY ROYALE'
                : hud.matchOutcome === 'victory'
                ? 'VICTORY'
                : hud.matchOutcome === 'defeat'
                ? 'DEFEAT'
                : 'DRAW'}
            </div>
            <div className="font-mono-num text-lg font-bold text-white">
              {launchConfig.mode === 'royale'
                ? `RANK #${hud.placementRank ?? (hud.matchOutcome === 'victory' ? 1 : hud.aliveCount)} / ${hud.totalCount} · ${hud.kills} KILLS`
                : modeCfg.teamBased
                ? `BLUE ${hud.blueScore} — ${hud.redScore} RED`
                : `${hud.kills} ELIMINATIONS · ${mapCfg.name}`}
            </div>
          </div>
        </div>
      )}

      {/* Bottom HUD: Health, Shield, Weapon & Ammo, Abilities */}
      {hud && !hud.matchOutcome && (
        <div
          style={{ opacity: hudOpacity }}
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-20 flex flex-col gap-1 ${
            touchActive ? 'bottom-1.5 w-[min(320px,42vw)]' : 'bottom-2.5 w-[min(760px,92vw)]'
          }`}
        >
          {/* Active Buff / Skill / Damaged Parts Notices */}
          <div className="flex items-center justify-center gap-1.5 text-[10px] flex-wrap">
            {hud.spawnProtection > 0 && (
              <span className="bg-[#0B0E14]/75 border border-cyan-400 rounded px-2 py-0.5 font-bold text-cyan-200 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-cyan-300" />
                SPAWN SHIELD {hud.spawnProtection.toFixed(1)}s
              </span>
            )}
            {hud.isCrouching && (
              <span className="bg-[#0B0E14]/75 border border-emerald-400/80 rounded px-2 py-0.5 font-bold text-emerald-300">
                CROUCH · STEADY AIM
              </span>
            )}
            {hud.isSprinting && (
              <span className="bg-[#0B0E14]/65 border border-cyan-500/60 rounded px-1.5 py-0.5 font-semibold text-cyan-300">
                TURBO DRIVE
              </span>
            )}
            {hud.skillActive && (
              <span className="bg-[#0B0E14]/65 border border-cyan-400/70 rounded px-2 py-0.5 font-semibold text-cyan-300 flex items-center gap-1">
                <SkillIcon className="w-3 h-3 shrink-0" />
                <span>{hud.skillName}</span>
                <span className="font-mono-num">{hud.skillActiveRemaining.toFixed(1)}s</span>
                {activeClassId === 'titan' && hud.skillShieldHp > 0 && (
                  <span className="font-mono-num text-sky-200">
                    ({Math.ceil(hud.skillShieldHp)}/{hud.skillMaxShieldHp} HP)
                  </span>
                )}
              </span>
            )}
            {hud.activePowerUp && (
              <span className="bg-[#0B0E14]/65 border border-amber-500/70 rounded px-2 py-0.5 font-semibold text-amber-300">
                {POWERUP_INFO[hud.activePowerUp].short} · {hud.activePowerUpTimer.toFixed(1)}s
              </span>
            )}
            {(hud.parts.leftArmDamaged || hud.parts.rightArmDamaged || hud.parts.boosterDamaged) && (
              <span className="bg-[#0B0E14]/65 border border-red-500/70 rounded px-2 py-0.5 font-semibold text-red-300">
                Damaged Armor — Drive over Green Repair Pad
              </span>
            )}
          </div>

          <div
            className={`tactical-chamfer-sm bg-[#0B0E14]/55 border border-slate-700/75 flex flex-wrap items-center justify-between ${
              touchActive ? 'px-2.5 py-1 gap-1.5' : 'px-3 py-1.5 gap-2.5'
            }`}
          >
            {/* Health & Armor */}
            <div className="flex-1 min-w-[120px] space-y-0.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-display font-bold text-white truncate">{cls.name}</span>
                <span className="font-mono-num text-slate-200 shrink-0 ml-1">
                  HP {hud.hp}/{hud.maxHp} · SH {hud.shield}
                </span>
              </div>
              <div className="h-1.5 bg-slate-800/90 rounded overflow-hidden">
                <div
                  style={{ width: `${Math.max(0, (hud.hp / hud.maxHp) * 100)}%` }}
                  className={`h-full transition-all duration-75 ${
                    hud.hp / hud.maxHp <= 0.3 ? 'bg-red-500' : 'bg-emerald-500'
                  }`}
                />
              </div>
              <div className="h-1 bg-slate-800/90 rounded overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, (hud.shield / Math.max(1, hud.maxShield)) * 100)}%` }}
                  className="h-full bg-cyan-400 transition-all duration-75"
                />
              </div>
            </div>

            {/* Weapon, Ammo & Clickable Slot Switcher */}
            <button
              type="button"
              onClick={() => localEngineRef.current?.triggerTouchAction('swap')}
              className="pointer-events-auto text-left bg-slate-900/65 hover:bg-slate-800/80 border border-slate-700/80 hover:border-amber-400/70 rounded-lg px-2 py-1 flex items-center gap-2 transition-colors"
              title="Click or press 1 / 2 / Tab to switch weapon"
            >
              <div>
                <div className="flex items-center gap-1 text-[9px] font-bold">
                  <span
                    className={`px-1 py-0.2 rounded ${
                      hud.weaponSlot === 'primary' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    1
                  </span>
                  <span
                    className={`px-1 py-0.2 rounded ${
                      hud.weaponSlot === 'secondary' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    2
                  </span>
                  <span className="text-cyan-300 truncate max-w-[100px]">{hud.weaponName}</span>
                </div>
                <div className="font-mono-num text-xs font-black text-white mt-0.5 flex items-center gap-1.5">
                  {hud.reloading ? (
                    <span className="text-amber-300">RELOAD...</span>
                  ) : (
                    <>
                      <span>
                        <span className={hud.ammoInMag <= Math.ceil(hud.magSize * 0.25) ? 'text-red-400' : 'text-white'}>
                          {hud.ammoInMag}
                        </span>
                        <span className="text-slate-400 text-[10px]">
                          /{hud.magSize} · {hud.reserveAmmo}
                        </span>
                      </span>
                      {hud.ammoInMag <= Math.ceil(hud.magSize * 0.25) && (
                        <span className="text-[8px] font-bold px-1 py-0.2 rounded bg-red-500/25 text-red-300">
                          [R]
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>
            </button>

            {/* Desktop Clear Ability & Action Key Slots */}
            {!touchActive && (
              <div className="flex items-center gap-1.5 text-xs">
                <div
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-center min-w-[58px]"
                  title="Throw Frag Grenade (Press G)"
                >
                  <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                    <Bomb className="w-2.5 h-2.5 text-orange-400" /> G
                  </div>
                  <div className="font-mono-num font-bold text-orange-300 text-[11px]">
                    {hud.grenadeCooldown > 0 ? `${hud.grenadeCooldown.toFixed(1)}s` : `FRAG ${hud.grenades}`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => localEngineRef.current?.toggleScope()}
                  className={`pointer-events-auto border rounded-lg px-2.5 py-1.5 text-center min-w-[64px] transition-colors cursor-pointer ${
                    hud.isScoped
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-sky-400/60'
                  }`}
                  title={`Zoom Scope (${formatKeyCodeLabel(kb.scope || 'KeyV')} or Middle Mouse)`}
                >
                  <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                    <Crosshair className="w-2.5 h-2.5 text-sky-400" />
                    {formatKeyCodeLabel(kb.scope || 'KeyV')}
                  </div>
                  <div className="font-mono-num font-bold text-sky-300 text-[11px]">
                    {hud.isScoped ? `${hud.scopeZoom.toFixed(1)}x` : 'SCOPE'}
                  </div>
                </button>
                <div
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-center min-w-[64px]"
                  title="Secondary Power Shot (Right Click)"
                >
                  <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                    <Sparkles className="w-2.5 h-2.5 text-amber-400" /> RMB
                  </div>
                  <div className="font-mono-num font-semibold text-amber-300 text-[11px]">
                    {hud.secondaryCooldown > 0 ? `${hud.secondaryCooldown.toFixed(1)}s` : 'POWER'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={skillBlocked || hud.abilityCooldown > 0 || hud.skillActive}
                  onClick={() => localEngineRef.current?.triggerTouchAction('ability')}
                  className={`pointer-events-auto relative overflow-hidden border rounded-lg px-2.5 py-1.5 text-center min-w-[104px] transition-colors ${
                    hud.skillActive
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : skillBlocked || hud.abilityCooldown > 0
                      ? 'bg-slate-900/80 border-slate-700 text-slate-400 cursor-not-allowed'
                      : 'bg-cyan-600/25 border-cyan-400/80 text-cyan-200 hover:bg-cyan-500/35 cursor-pointer'
                  }`}
                  title={`${hud.skillName} (Press ${formatKeyCodeLabel(kb.ability)})`}
                >
                  {hud.skillActive && (
                    <div
                      style={{ width: `${skillDurationPct}%` }}
                      className="absolute inset-y-0 left-0 bg-cyan-400/25 transition-all duration-75"
                    />
                  )}
                  <div className="relative z-10 text-[10px] flex items-center justify-center gap-1 font-semibold">
                    <SkillIcon className="w-3 h-3 shrink-0" />
                    <span>{formatKeyCodeLabel(kb.ability)} · {hud.skillName}</span>
                  </div>
                  <div className="relative z-10 font-mono-num font-bold text-[11px]">
                    {hud.skillActive
                      ? activeClassId === 'titan' && hud.skillShieldHp > 0
                        ? `${hud.skillActiveRemaining.toFixed(1)}s · ${Math.ceil(hud.skillShieldHp)}HP`
                        : `${hud.skillActiveRemaining.toFixed(1)}s`
                      : hud.abilityCooldown > 0
                      ? `${hud.abilityCooldown.toFixed(1)}s`
                      : hud.isTeamPrepActive
                      ? 'WAIT'
                      : hud.respawnTimer > 0
                      ? 'KO'
                      : 'READY'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => localEngineRef.current?.triggerTouchAction('crouch')}
                  className={`pointer-events-auto border rounded-lg px-2 py-1.5 text-center min-w-[58px] transition-colors cursor-pointer ${
                    hud.isCrouching
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-emerald-400/60'
                  }`}
                  title={`Toggle Crouch (Press ${formatKeyCodeLabel(kb.crouch || 'KeyZ')} or Left Ctrl)`}
                >
                  <div className="text-[10px] text-slate-400">
                    {formatKeyCodeLabel(kb.crouch || 'KeyZ')} · LOW
                  </div>
                  <div className="font-mono-num font-bold text-[11px]">
                    {hud.isCrouching ? 'CROUCH' : 'STAND'}
                  </div>
                </button>
                <div
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-center min-w-[58px]"
                  title={`Boost Dash (Press ${formatKeyCodeLabel(kb.dash)})`}
                >
                  <div className="text-[10px] text-slate-400">
                    {formatKeyCodeLabel(kb.dash)} · DASH
                  </div>
                  <div className="font-mono-num font-semibold text-white text-[11px]">
                    {hud.dashCharges}/{hud.maxDashCharges}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={skillBlocked || hud.ultCharge < 100 || hud.ultActive}
                  onClick={() => localEngineRef.current?.triggerTouchAction('ult')}
                  className={`pointer-events-auto border rounded-lg px-2.5 py-1.5 text-center min-w-[68px] transition-colors ${
                    hud.ultCharge >= 100 || hud.ultActive
                      ? 'bg-amber-500/25 border-amber-400 text-amber-300 cursor-pointer'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                  title={`Super Power (Press ${formatKeyCodeLabel(kb.ultimate)} at 100%)`}
                >
                  <div className="text-[10px] flex items-center justify-center gap-1 font-semibold">
                    <Zap className="w-3 h-3" /> {formatKeyCodeLabel(kb.ultimate)} · SUPER
                  </div>
                  <div className="font-mono-num font-bold text-[11px]">
                    {hud.ultActive
                      ? `${hud.ultRemaining.toFixed(1)}s`
                      : hud.ultCharge >= 100
                      ? 'READY!'
                      : `${hud.ultCharge}%`}
                  </div>
                </button>
              </div>
            )}

            {/* Compact Touch Status Indicators */}
            {touchActive && (
              <div className="flex items-center gap-1 text-[9px] font-mono-num">
                <span className="px-1.5 py-0.5 rounded bg-slate-900/70 border border-slate-700/80 text-cyan-300 flex items-center gap-1">
                  <SkillIcon className="w-2.5 h-2.5 shrink-0" />
                  {hud.skillActive
                    ? `${hud.skillActiveRemaining.toFixed(1)}s`
                    : hud.abilityCooldown > 0
                    ? `${hud.abilityCooldown.toFixed(0)}s`
                    : 'SKILL'}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-slate-900/70 border border-slate-700/80 text-amber-300 font-bold">
                  {hud.ultActive ? `${hud.ultRemaining.toFixed(0)}s` : `${hud.ultCharge}%`}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Portable Android / Tablet Horizontal Multi-Touch Controls */}
      {touchActive && !paused && !portraitBlocked && (
        <>
          {/* Swipe-anywhere Aim Zone covering open screen */}
          <div
            className="fixed inset-0 z-10 touch-none"
            onTouchStart={(e) => {
              for (let i = 0; i < e.changedTouches.length; i++) {
                const t = e.changedTouches[i];
                if (t.identifier === moveTouchIdRef.current || t.identifier === fireTouchIdRef.current) continue;
                if (aimTouchIdRef.current === null) {
                  aimTouchIdRef.current = t.identifier;
                  aimOriginRef.current = { x: t.clientX, y: t.clientY };
                }
              }
            }}
            onTouchMove={(e) => {
              if (aimTouchIdRef.current === null || !aimOriginRef.current) return;
              for (let i = 0; i < e.changedTouches.length; i++) {
                const t = e.changedTouches[i];
                if (t.identifier === aimTouchIdRef.current) {
                  const dx = t.clientX - aimOriginRef.current.x;
                  const dy = t.clientY - aimOriginRef.current.y;
                  aimOriginRef.current = { x: t.clientX, y: t.clientY };
                  localEngineRef.current?.addTouchAim(dx, dy);
                }
              }
            }}
            onTouchEnd={(e) => {
              for (let i = 0; i < e.changedTouches.length; i++) {
                if (e.changedTouches[i].identifier === aimTouchIdRef.current) {
                  aimTouchIdRef.current = null;
                  aimOriginRef.current = null;
                }
              }
            }}
            onTouchCancel={(e) => {
              for (let i = 0; i < e.changedTouches.length; i++) {
                if (e.changedTouches[i].identifier === aimTouchIdRef.current) {
                  aimTouchIdRef.current = null;
                  aimOriginRef.current = null;
                }
              }
            }}
          />

          {/* Customizable Virtual Move Joystick */}
          {isControlVisible('move') && (
            <div
              style={getTouchStyle('move')}
              className="fixed z-30 w-20 h-20 rounded-full bg-slate-950/35 border border-cyan-400/55 flex items-center justify-center touch-none"
              onTouchStart={(e) => {
                e.stopPropagation();
                const t = e.changedTouches[0];
                if (!t) return;
                moveTouchIdRef.current = t.identifier;
                stickOriginRef.current = { x: t.clientX, y: t.clientY };
                setStickKnob({ x: 0, y: 0 });
              }}
              onTouchMove={(e) => {
                e.stopPropagation();
                if (moveTouchIdRef.current === null || !stickOriginRef.current) return;
                for (let i = 0; i < e.changedTouches.length; i++) {
                  const t = e.changedTouches[i];
                  if (t.identifier === moveTouchIdRef.current) {
                    const dx = Math.max(-1, Math.min(1, (t.clientX - stickOriginRef.current.x) / 34));
                    const dy = Math.max(-1, Math.min(1, (t.clientY - stickOriginRef.current.y) / 34));
                    setStickKnob({ x: dx * 20, y: dy * 20 });
                    localEngineRef.current?.setTouchMove(dx, dy);
                  }
                }
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                for (let i = 0; i < e.changedTouches.length; i++) {
                  if (e.changedTouches[i].identifier === moveTouchIdRef.current) {
                    moveTouchIdRef.current = null;
                    stickOriginRef.current = null;
                    setStickKnob({ x: 0, y: 0 });
                    localEngineRef.current?.setTouchMove(0, 0);
                  }
                }
              }}
              onTouchCancel={(e) => {
                e.stopPropagation();
                moveTouchIdRef.current = null;
                stickOriginRef.current = null;
                setStickKnob({ x: 0, y: 0 });
                localEngineRef.current?.setTouchMove(0, 0);
              }}
            >
              <div
                style={{ transform: `translate(${stickKnob.x}px, ${stickKnob.y}px)` }}
                className="w-9 h-9 rounded-full bg-cyan-400/55 border border-white/75 pointer-events-none"
              />
            </div>
          )}

          {/* Fire & Target Arrow Aim Stick */}
          {isControlVisible('fire') && (
            <div
              style={getTouchStyle('fire')}
              onTouchStart={(e) => {
                e.stopPropagation();
                const t = e.changedTouches[0];
                if (!t) return;
                fireTouchIdRef.current = t.identifier;
                fireOriginRef.current = { x: t.clientX, y: t.clientY };
                fireLastRef.current = { x: t.clientX, y: t.clientY };
                setFireKnob({ x: 0, y: 0 });
                localEngineRef.current?.setTouchFire(true);
                localEngineRef.current?.setTouchFireSteer(0, 0);
              }}
              onTouchMove={(e) => {
                e.stopPropagation();
                if (fireTouchIdRef.current === null || !fireOriginRef.current || !fireLastRef.current) return;
                for (let i = 0; i < e.changedTouches.length; i++) {
                  const t = e.changedTouches[i];
                  if (t.identifier === fireTouchIdRef.current) {
                    const dx = t.clientX - fireLastRef.current.x;
                    const dy = t.clientY - fireLastRef.current.y;
                    fireLastRef.current = { x: t.clientX, y: t.clientY };

                    const effDx = Math.abs(dx) > 0.5 ? dx : 0;
                    const effDy = Math.abs(dy) > 0.5 ? dy : 0;
                    if (effDx !== 0 || effDy !== 0) {
                      localEngineRef.current?.addTouchAim(effDx * 0.62, effDy * 0.58);
                    }

                    const ox = (t.clientX - fireOriginRef.current.x) / 34;
                    const oy = (t.clientY - fireOriginRef.current.y) / 34;
                    const mag = Math.hypot(ox, oy);
                    const nx = mag > 1 ? ox / mag : ox;
                    const ny = mag > 1 ? oy / mag : oy;
                    setFireKnob({ x: nx * 16, y: ny * 16 });

                    const steerX = Math.abs(nx) > 0.55 ? (nx - Math.sign(nx) * 0.55) * 1.4 : 0;
                    const steerY = Math.abs(ny) > 0.55 ? (ny - Math.sign(ny) * 0.55) * 1.4 : 0;
                    localEngineRef.current?.setTouchFireSteer(steerX, steerY);
                  }
                }
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                for (let i = 0; i < e.changedTouches.length; i++) {
                  if (e.changedTouches[i].identifier === fireTouchIdRef.current) {
                    fireTouchIdRef.current = null;
                    fireOriginRef.current = null;
                    fireLastRef.current = null;
                    setFireKnob({ x: 0, y: 0 });
                    localEngineRef.current?.setTouchFire(false);
                    localEngineRef.current?.setTouchFireSteer(0, 0);
                  }
                }
              }}
              onTouchCancel={(e) => {
                e.stopPropagation();
                fireTouchIdRef.current = null;
                fireOriginRef.current = null;
                fireLastRef.current = null;
                setFireKnob({ x: 0, y: 0 });
                localEngineRef.current?.setTouchFire(false);
                localEngineRef.current?.setTouchFireSteer(0, 0);
              }}
              onMouseDown={(e) => {
                fireOriginRef.current = { x: e.clientX, y: e.clientY };
                fireLastRef.current = { x: e.clientX, y: e.clientY };
                localEngineRef.current?.setTouchFire(true);
              }}
              onMouseMove={(e) => {
                if (!fireLastRef.current || !fireOriginRef.current || e.buttons !== 1) return;
                const dx = e.clientX - fireLastRef.current.x;
                const dy = e.clientY - fireLastRef.current.y;
                fireLastRef.current = { x: e.clientX, y: e.clientY };
                const effDx = Math.abs(dx) > 0.5 ? dx : 0;
                const effDy = Math.abs(dy) > 0.5 ? dy : 0;
                if (effDx !== 0 || effDy !== 0) {
                  localEngineRef.current?.addTouchAim(effDx * 0.62, effDy * 0.58);
                }
                const ox = Math.max(-1, Math.min(1, (e.clientX - fireOriginRef.current.x) / 34));
                const oy = Math.max(-1, Math.min(1, (e.clientY - fireOriginRef.current.y) / 34));
                setFireKnob({ x: ox * 16, y: oy * 16 });
              }}
              onMouseUp={() => {
                fireOriginRef.current = null;
                fireLastRef.current = null;
                setFireKnob({ x: 0, y: 0 });
                localEngineRef.current?.setTouchFire(false);
                localEngineRef.current?.setTouchFireSteer(0, 0);
              }}
              className="fixed z-30 w-16 h-16 rounded-full bg-amber-500/20 border border-amber-400/75 flex items-center justify-center touch-none"
              title="Hold & drag to steer target arrow and shoot"
            >
              <div
                style={{ transform: `translate(${fireKnob.x}px, ${fireKnob.y}px)` }}
                className="w-10 h-10 rounded-full bg-amber-500/85 border border-amber-100/85 text-slate-950 font-black text-[9px] flex flex-col items-center justify-center leading-none pointer-events-none"
              >
                <Crosshair className="w-3 h-3 mb-0.5" />
                <span>FIRE</span>
              </div>
            </div>
          )}

          {isControlVisible('scope') && (
            <button
              type="button"
              style={getTouchStyle('scope')}
              onTouchStart={(e) => {
                e.stopPropagation();
                localEngineRef.current?.toggleScope();
              }}
              onClick={() => localEngineRef.current?.toggleScope()}
              className={`fixed z-30 w-11 h-10 rounded-xl border font-bold text-[9px] flex flex-col items-center justify-center gap-0.5 touch-none active:brightness-125 ${
                hud?.isScoped
                  ? 'bg-sky-500/85 border-sky-200 text-slate-950'
                  : 'bg-slate-950/55 border-sky-400/55 text-sky-300'
              }`}
            >
              <Crosshair className="w-3 h-3" />
              <span>{hud?.isScoped ? `${hud.scopeZoom.toFixed(1)}x` : 'SCOPE'}</span>
            </button>
          )}

          {isControlVisible('alt') && (
            <button
              type="button"
              style={getTouchStyle('alt')}
              onTouchStart={(e) => {
                e.stopPropagation();
                localEngineRef.current?.triggerTouchAction('secondary');
              }}
              onClick={() => localEngineRef.current?.triggerTouchAction('secondary')}
              className="fixed z-30 w-11 h-10 rounded-xl bg-slate-950/55 border border-amber-400/60 text-amber-300 font-bold text-[9px] flex flex-col items-center justify-center gap-0.5 touch-none active:brightness-125"
            >
              <Sparkles className="w-3 h-3" />
              <span>{hud && hud.secondaryCooldown > 0 ? `${hud.secondaryCooldown.toFixed(1)}s` : 'POWER'}</span>
            </button>
          )}

          {isControlVisible('skill') && (
            <button
              type="button"
              style={getTouchStyle('skill')}
              disabled={skillBlocked || (hud ? hud.abilityCooldown > 0 || hud.skillActive : false)}
              onTouchStart={(e) => {
                e.stopPropagation();
                localEngineRef.current?.triggerTouchAction('ability');
              }}
              onClick={() => localEngineRef.current?.triggerTouchAction('ability')}
              className={`fixed z-30 w-12 h-11 rounded-xl border overflow-hidden flex flex-col items-center justify-center gap-0.5 font-bold text-[9px] touch-none active:brightness-125 ${
                hud?.skillActive
                  ? 'bg-cyan-500/35 border-cyan-300 text-white'
                  : skillBlocked || (hud && hud.abilityCooldown > 0)
                  ? 'bg-slate-900/55 border-slate-600/70 text-slate-400'
                  : 'bg-cyan-600/65 border-cyan-300/80 text-white'
              }`}
            >
              {hud?.skillActive && (
                <div
                  style={{ width: `${skillDurationPct}%` }}
                  className="absolute bottom-0 left-0 h-1 bg-amber-400 transition-all duration-75"
                />
              )}
              <SkillIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono-num leading-none">
                {hud?.skillActive
                  ? `${hud.skillActiveRemaining.toFixed(1)}s`
                  : hud && hud.abilityCooldown > 0
                  ? `${hud.abilityCooldown.toFixed(0)}s`
                  : hud?.isTeamPrepActive
                  ? 'WAIT'
                  : hud && hud.respawnTimer > 0
                  ? 'KO'
                  : 'SKILL'}
              </span>
            </button>
          )}

          {isControlVisible('dash') && (
            <button
              type="button"
              style={getTouchStyle('dash')}
              onTouchStart={(e) => {
                e.stopPropagation();
                localEngineRef.current?.triggerTouchAction('dash');
              }}
              onClick={() => localEngineRef.current?.triggerTouchAction('dash')}
              className="fixed z-30 w-11 h-10 rounded-xl bg-slate-950/55 border border-slate-400/55 text-white font-bold text-[9px] flex flex-col items-center justify-center gap-0.5 touch-none active:brightness-125"
            >
              <span>DASH</span>
              <span className="font-mono-num text-cyan-300 leading-none">{hud ? hud.dashCharges : ''}</span>
            </button>
          )}

          {isControlVisible('fly') && (
            <button
              type="button"
              style={getTouchStyle('fly')}
              onTouchStart={(e) => {
                e.stopPropagation();
                if (hud?.skyDropping) {
                  localEngineRef.current?.setTouchDive(true);
                } else {
                  localEngineRef.current?.triggerTouchAction('jump');
                }
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                localEngineRef.current?.setTouchDive(false);
              }}
              onTouchCancel={(e) => {
                e.stopPropagation();
                localEngineRef.current?.setTouchDive(false);
              }}
              onClick={() => {
                if (!hud?.skyDropping) {
                  localEngineRef.current?.triggerTouchAction('jump');
                }
              }}
              className={`fixed z-30 w-11 h-10 rounded-xl border font-bold text-[9px] flex flex-col items-center justify-center gap-0.5 touch-none active:brightness-125 ${
                hud?.skyDropping
                  ? 'bg-cyan-600/75 border-cyan-300 text-white'
                  : 'bg-slate-950/55 border-slate-400/55 text-white'
              }`}
            >
              <ArrowUp className="w-3 h-3" />
              <span>{hud?.skyDropping ? 'DIVE' : 'JUMP'}</span>
            </button>
          )}

          {isControlVisible('ult') && (
            <button
              type="button"
              style={getTouchStyle('ult')}
              onTouchStart={(e) => {
                e.stopPropagation();
                localEngineRef.current?.triggerTouchAction('ult');
              }}
              onClick={() => localEngineRef.current?.triggerTouchAction('ult')}
              className={`fixed z-30 px-2.5 h-9 rounded-xl border font-bold text-[9px] flex items-center justify-center gap-1 touch-none active:brightness-125 ${
                hud && (hud.ultCharge >= 100 || hud.ultActive)
                  ? 'bg-amber-500/85 border-amber-200 text-slate-950'
                  : 'bg-slate-950/55 border-orange-500/55 text-orange-300'
              }`}
            >
              <Zap className="w-3 h-3" />
              <span>{hud ? (hud.ultActive ? 'ON' : hud.ultCharge >= 100 ? 'SUPER!' : `${hud.ultCharge}%`) : 'SUPER'}</span>
            </button>
          )}

          {isControlVisible('camera') && (
            <button
              type="button"
              style={getTouchStyle('camera')}
              onTouchStart={(e) => {
                e.stopPropagation();
                localEngineRef.current?.cycleCameraMode();
              }}
              onClick={() => localEngineRef.current?.cycleCameraMode()}
              className="fixed z-30 px-2 h-8 rounded-xl bg-slate-950/55 border border-cyan-500/55 text-cyan-300 font-bold text-[9px] flex items-center justify-center gap-1 touch-none active:brightness-125"
            >
              <Camera className="w-3 h-3" /> VIEW
            </button>
          )}

          {isControlVisible('swap') && (
            <button
              type="button"
              style={getTouchStyle('swap')}
              onTouchStart={(e) => {
                e.stopPropagation();
                localEngineRef.current?.triggerTouchAction('swap');
              }}
              onClick={() => localEngineRef.current?.triggerTouchAction('swap')}
              className="fixed z-30 w-11 h-9 rounded-xl bg-slate-950/55 border border-cyan-500/55 text-cyan-200 font-bold text-[9px] flex items-center justify-center gap-1 touch-none active:brightness-125 whitespace-nowrap"
            >
              <span>SWAP</span>
              <span className="px-1 rounded bg-cyan-500/25 text-cyan-300 font-mono-num">
                {hud ? (hud.weaponSlot === 'primary' ? '1' : '2') : '1'}
              </span>
            </button>
          )}

          {isControlVisible('reload') && (
            <button
              type="button"
              style={getTouchStyle('reload')}
              onTouchStart={(e) => {
                e.stopPropagation();
                localEngineRef.current?.triggerTouchAction('reload');
              }}
              onClick={() => localEngineRef.current?.triggerTouchAction('reload')}
              className={`fixed z-30 w-12 h-9 rounded-xl bg-slate-950/55 border font-bold text-[9px] flex flex-col items-center justify-center leading-none touch-none active:brightness-125 whitespace-nowrap ${
                hud && hud.ammoInMag <= Math.ceil(hud.magSize * 0.25)
                  ? 'border-red-400 text-red-300'
                  : 'border-amber-500/55 text-amber-300'
              }`}
            >
              <RefreshCw className="w-3 h-3 mb-0.5" />
              <span>
                {hud?.reloading
                  ? `${Math.round(hud.reloadProgress * 100)}%`
                  : hud
                  ? `${hud.ammoInMag}/${hud.magSize}`
                  : 'REL'}
              </span>
            </button>
          )}

          {isControlVisible('crouch') && (
            <button
              type="button"
              style={getTouchStyle('crouch')}
              onTouchStart={(e) => {
                e.stopPropagation();
                localEngineRef.current?.triggerTouchAction('crouch');
              }}
              onClick={() => localEngineRef.current?.triggerTouchAction('crouch')}
              className={`fixed z-30 w-12 h-8 rounded-full border font-bold text-[9px] flex items-center justify-center touch-none active:brightness-125 whitespace-nowrap ${
                hud?.isCrouching
                  ? 'bg-emerald-500/85 border-emerald-200 text-slate-950'
                  : 'bg-slate-950/60 border-emerald-400/70 text-emerald-200'
              }`}
            >
              CROUCH
            </button>
          )}

          {isControlVisible('grenade') && (
            <button
              type="button"
              style={getTouchStyle('grenade')}
              onTouchStart={(e) => {
                e.stopPropagation();
                localEngineRef.current?.triggerTouchAction('grenade');
              }}
              onClick={() => localEngineRef.current?.triggerTouchAction('grenade')}
              className={`fixed z-30 w-11 h-9 rounded-xl bg-slate-950/55 border font-bold text-[9px] flex flex-col items-center justify-center leading-none touch-none active:brightness-125 whitespace-nowrap ${
                hud && hud.grenades > 0 && hud.grenadeCooldown <= 0
                  ? 'border-orange-500/65 text-orange-300'
                  : 'border-slate-700/70 text-slate-400'
              }`}
            >
              <Bomb className="w-3 h-3 mb-0.5" />
              <span>FRAG {hud ? hud.grenades : 0}</span>
            </button>
          )}
        </>
      )}

      {/* Live Quick Controls Guide Overlay (Toggle via Top-Right "Controls" or Press H) */}
      {showControlsHelp && !paused && !portraitBlocked && (
        <div className="fixed top-16 right-3 z-30 w-[min(320px,90vw)] bg-[#0D1322]/96 border border-cyan-400/70 rounded-xl p-3.5 text-xs space-y-2.5 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
            <span className="font-display font-bold text-cyan-300 flex items-center gap-1.5">
              <Gamepad2 className="w-4 h-4" />
              {touchActive ? 'Touch Controls Guide' : 'PC Controls (H to close)'}
            </span>
            <button
              type="button"
              onClick={() => setShowControlsHelp(false)}
              className="p-1 rounded bg-slate-800 text-slate-300 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {touchActive ? (
            <div className="space-y-1 text-slate-300">
              <div><strong className="text-cyan-300">Left Stick</strong> — Drive robot</div>
              <div><strong className="text-white">Swipe Screen</strong> — Look &amp; Aim</div>
              <div><strong className="text-amber-300">Hold &amp; Drag FIRE</strong> — Shoot + Steer aim</div>
              <div><strong className="text-sky-300">SCOPE</strong> — 1.9x Precision Zoom</div>
              <div><strong className="text-emerald-300">CROUCH / JUMP / DASH</strong> — Cover, Hop, Boost</div>
              <div><strong className="text-cyan-300">SKILL / SUPER</strong> — Robot special powers</div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-slate-300">
              <div><strong className="text-white">{formatKeyCodeLabel(kb.forward)}/{formatKeyCodeLabel(kb.left)}/{formatKeyCodeLabel(kb.backward)}/{formatKeyCodeLabel(kb.right)}</strong> Drive</div>
              <div><strong className="text-white">Mouse</strong> Aim</div>
              <div><strong className="text-amber-300">L-Click</strong> Shoot</div>
              <div><strong className="text-amber-300">R-Click</strong> Power Shot</div>
              <div><strong className="text-sky-300">{formatKeyCodeLabel(kb.scope || 'KeyV')}</strong> Scope Zoom</div>
              <div><strong className="text-emerald-300">{formatKeyCodeLabel(kb.crouch || 'KeyZ')} / Ctrl</strong> Crouch</div>
              <div><strong className="text-white">{formatKeyCodeLabel(kb.jump)}</strong> Jump</div>
              <div><strong className="text-cyan-300">{formatKeyCodeLabel(kb.ability)}</strong> {hud?.skillName || 'Skill'}</div>
              <div><strong className="text-orange-300">{formatKeyCodeLabel(kb.ultimate)}</strong> Super</div>
              <div><strong className="text-white">R / 1-2</strong> Reload/Swap</div>
              <div><strong className="text-orange-300">G / {formatKeyCodeLabel(kb.dash)}</strong> Frag/Dash</div>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setShowControlsHelp(false);
              setPaused(true);
              setEditingControls(true);
            }}
            className="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px]"
          >
            Customize Sensitivity &amp; Layout
          </button>
        </div>
      )}

      {/* Required Horizontal Rotation Blocker on Android / Tablet */}
      {portraitBlocked && (
        <div className="fixed inset-0 z-50 bg-[#0B0E14] flex items-center justify-center p-6 text-center">
          <div className="max-w-sm bg-[#131822] border border-amber-500/60 rounded-2xl p-6 space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center text-amber-400">
              <RotateCw className="w-8 h-8 animate-spin" style={{ animationDuration: '4s' }} />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Rotate Device Horizontally
              </h2>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                BOT ARENA requires horizontal (landscape) orientation on Android & Tablet so both thumb controls and the 3D arena fit comfortably.
              </p>
            </div>
            <button
              type="button"
              onClick={requestHorizontalFullscreen}
              className="w-full py-3 px-4 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm hover:bg-amber-400 flex items-center justify-center gap-2"
            >
              <Maximize2 className="w-4 h-4" />
              Switch to Horizontal Fullscreen
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onExitMatch();
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold"
            >
              Leave Match
            </button>
          </div>
        </div>
      )}

      {/* Pause Modal + Live Controls Editor */}
      {paused && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
          {!editingControls ? (
            <div className="bg-[#131822] border border-slate-700 rounded-xl p-6 w-full max-w-md space-y-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Game Paused</h2>
                <p className="text-sm text-slate-400 mt-0.5">
                  {modeCfg.name} · {mapCfg.name}
                </p>
              </div>

              <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3.5 space-y-2 text-xs">
                <div className="font-semibold text-slate-200">
                  {touchActive ? 'Android / Tablet Horizontal Controls' : 'PC Controls'}
                </div>
                {touchActive ? (
                  <div className="text-slate-400 space-y-1">
                    <div>Left Thumbstick: <span className="text-slate-200 font-semibold">Drive &amp; Turbo Speed</span></div>
                    <div>Hold &amp; Drag FIRE: <span className="text-amber-300 font-semibold">Shoot &amp; Track Targets</span></div>
                    <div>SCOPE Button: <span className="text-sky-300 font-semibold">1.9x Precision Aim Zoom</span></div>
                    <div>Swipe Open Screen: <span className="text-slate-200 font-semibold">Look Around &amp; Aim</span></div>
                    <div>Action Buttons: <span className="text-cyan-300 font-semibold">Power, Skill, Dash, Jump, Super</span></div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-slate-400">
                    <div>
                      Drive:{' '}
                      <span className="text-slate-200 font-semibold">
                        {formatKeyCodeLabel(kb.forward)} {formatKeyCodeLabel(kb.left)} {formatKeyCodeLabel(kb.backward)} {formatKeyCodeLabel(kb.right)}
                      </span>
                    </div>
                    <div>Scope Zoom: <span className="text-sky-300 font-semibold">{formatKeyCodeLabel(kb.scope || 'KeyV')} / MMB</span></div>
                    <div>Shoot / Power: <span className="text-slate-200 font-semibold">Left / Right Click</span></div>
                    <div>Reload / Swap: <span className="text-slate-200 font-semibold">R / 1, 2, Tab</span></div>
                    <div>Frag Grenade: <span className="text-orange-300 font-semibold">G</span></div>
                    <div>Jump / Dash: <span className="text-slate-200 font-semibold">{formatKeyCodeLabel(kb.jump)} / {formatKeyCodeLabel(kb.dash)}</span></div>
                    <div>Skill / Super: <span className="text-cyan-300 font-semibold">{formatKeyCodeLabel(kb.ability)} / {formatKeyCodeLabel(kb.ultimate)}</span></div>
                    <div>View / Emote: <span className="text-slate-200 font-semibold">{formatKeyCodeLabel(kb.camera)} / {formatKeyCodeLabel(kb.emote)}</span></div>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2.5 pt-1">
                <button
                  onClick={() => {
                    soundEngine.playUiClick();
                    setPaused(false);
                  }}
                  className="w-full py-2.5 px-4 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                >
                  Back to Game
                </button>
                <button
                  onClick={() => {
                    soundEngine.playUiClick();
                    setEditingControls(true);
                  }}
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-800 border border-cyan-500/50 text-cyan-300 font-semibold hover:bg-slate-700 flex items-center justify-center gap-2"
                >
                  <Gamepad2 className="w-4 h-4" />
                  Edit Controls & Touch Layout
                </button>
                <button
                  onClick={() => {
                    soundEngine.playUiClick();
                    onExitMatch();
                  }}
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 font-semibold hover:bg-slate-700"
                >
                  Leave Match
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-[#131822] border border-slate-700 rounded-xl p-5 w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-4">
              <ControlsEditorPanel
                controls={controls}
                onChange={onUpdateControls}
                compact
              />
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  onClick={() => {
                    soundEngine.playUiClick();
                    setEditingControls(false);
                  }}
                  className="px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-sm hover:bg-amber-400"
                >
                  Save & Done
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
