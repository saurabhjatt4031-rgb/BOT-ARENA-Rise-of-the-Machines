import { useEffect, useRef, useState } from 'react';
import {
  Bomb,
  Camera,
  Crosshair,
  Eye,
  EyeOff,
  Flame,
  Gamepad2,
  HeartPulse,
  Maximize2,
  Pause,
  RefreshCw,
  RotateCw,
  Shield,
  ShieldCheck,
  Skull,
  Swords,
  Volume2,
  VolumeX,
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
}: ArenaGameViewProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const localEngineRef = useRef<ArenaGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [paused, setPaused] = useState(false);
  const [editingControls, setEditingControls] = useState(false);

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
    });
    engine.setControlsConfig(controls);
    localEngineRef.current = engine;
    if (engineRefOut) engineRefOut.current = engine;

    const onEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setPaused((p) => {
          if (p) setEditingControls(false);
          return !p;
        });
      }
    };
    window.addEventListener('keydown', onEsc);

    return () => {
      window.removeEventListener('keydown', onEsc);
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
  const getTouchStyle = (id: TouchControlId) => {
    const pos = controls.touchPositions[id] ?? defaults.touchPositions[id];
    const x = controls.touchLeftHanded ? 100 - pos.x : pos.x;
    return {
      left: `${x}%`,
      top: `${pos.y}%`,
      opacity: controls.touchOpacity,
    };
  };

  const sizeScale =
    controls.touchButtonSize === 'compact'
      ? 'scale-90'
      : controls.touchButtonSize === 'large'
      ? 'scale-110'
      : 'scale-100';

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
          className={`pointer-events-none fixed top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 sm:gap-4 bg-[#0B0E14]/92 border rounded-lg px-4 py-2 transition-colors ${
            hud.intensityWarning ? 'border-red-500/80' : 'border-slate-700/80'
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
        <div className="pointer-events-none fixed top-3 left-3 z-20 flex flex-col gap-1.5">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[#0B0E14]/92 border border-slate-700 relative overflow-hidden">
            <div className="absolute inset-2.5 rounded-full border border-slate-700/60" />
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-800" />
            <div className="absolute top-1/2 left-0 right-0 h-px bg-slate-800" />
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
                        ? 'w-2.5 h-2.5 bg-white ring-2 ring-cyan-400'
                        : a.isBoss
                        ? 'w-3 h-3 bg-amber-500'
                        : a.team === 'blue'
                        ? 'w-2 h-2 bg-cyan-400'
                        : 'w-2 h-2 bg-red-500'
                    }`}
                  />
                );
              })}
          </div>
          <div className="bg-[#0B0E14]/92 border border-slate-800 rounded px-2 py-0.5 text-[11px] text-slate-300 font-mono-num">
            K {hud.kills} · D {hud.deaths} · A {hud.assists} · HS {hud.headshots}
          </div>

          {/* Live Blue Squad Status */}
          {modeCfg.teamBased && blueSquad.length > 0 && (
            <div className="hidden sm:flex flex-col gap-1 bg-[#0B0E14]/90 border border-slate-800 rounded-lg p-2 w-44">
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
      <div className="fixed top-3 right-3 z-20 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2">
          {touchActive && (
            <button
              onClick={requestHorizontalFullscreen}
              className="p-2 rounded-lg bg-[#0B0E14]/90 border border-slate-700 text-cyan-300 hover:border-cyan-500/70"
              title="Fullscreen Horizontal"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={() => localEngineRef.current?.cycleCameraMode()}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg bg-[#0B0E14]/90 border border-slate-700 text-xs font-semibold text-cyan-300 hover:border-cyan-500/70"
            title={`Switch Camera (${formatKeyCodeLabel(kb.camera)})`}
          >
            <Camera className="w-4 h-4" />
            <span className="hidden sm:inline">
              {hud?.cameraMode === 'shoulder'
                ? 'Camera: Close'
                : hud?.cameraMode === 'tactical'
                ? 'Camera: Top'
                : 'Camera: Normal'}
            </span>
          </button>
          <button
            onClick={() => {
              soundEngine.playUiClick();
              onToggleMute();
            }}
            className="p-2 rounded-lg bg-[#0B0E14]/90 border border-slate-700 text-slate-200 hover:border-slate-500"
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={() => {
              soundEngine.playUiClick();
              setPaused((p) => !p);
            }}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg bg-[#0B0E14]/90 border border-slate-700 text-xs font-semibold text-slate-100 hover:border-slate-500"
          >
            <Pause className="w-4 h-4" />
            Menu
          </button>
        </div>

        {hud && hud.killFeed.length > 0 && (
          <div className="pointer-events-none flex flex-col gap-1 items-end mt-1">
            {hud.killFeed.map((item) => (
              <div
                key={item.id}
                className="bg-[#0B0E14]/92 border border-slate-800 rounded px-2.5 py-1 text-[11px] flex items-center gap-1.5"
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

      {/* Touch TDM Tactical Strip (Swap / Reload / Grenade) */}
      {hud && touchActive && !paused && !portraitBlocked && !hud.matchOutcome && (
        <div
          style={{ opacity: controls.touchOpacity }}
          className="fixed bottom-[86px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5"
        >
          <button
            type="button"
            onTouchStart={(e) => {
              e.stopPropagation();
              localEngineRef.current?.triggerTouchAction('swap');
            }}
            onClick={() => localEngineRef.current?.triggerTouchAction('swap')}
            className="px-2.5 py-1.5 rounded-lg bg-[#0B0E14]/92 border border-cyan-500/60 text-[10px] font-bold text-cyan-300 active:scale-95"
          >
            {hud.weaponSlot === 'primary' ? 'PRI -> SEC' : 'SEC -> PRI'}
          </button>
          <button
            type="button"
            onTouchStart={(e) => {
              e.stopPropagation();
              localEngineRef.current?.triggerTouchAction('reload');
            }}
            onClick={() => localEngineRef.current?.triggerTouchAction('reload')}
            className="px-2.5 py-1.5 rounded-lg bg-[#0B0E14]/92 border border-amber-500/60 text-[10px] font-bold text-amber-300 active:scale-95 flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            {hud.reloading ? `${Math.round(hud.reloadProgress * 100)}%` : `${hud.ammoInMag}/${hud.magSize}`}
          </button>
          <button
            type="button"
            onTouchStart={(e) => {
              e.stopPropagation();
              localEngineRef.current?.triggerTouchAction('grenade');
            }}
            onClick={() => localEngineRef.current?.triggerTouchAction('grenade')}
            className={`px-2.5 py-1.5 rounded-lg bg-[#0B0E14]/92 border text-[10px] font-bold active:scale-95 flex items-center gap-1 ${
              hud.grenades > 0 && hud.grenadeCooldown <= 0
                ? 'border-orange-500/70 text-orange-300'
                : 'border-slate-700 text-slate-500'
            }`}
          >
            <Bomb className="w-3 h-3" /> {hud.grenades}
          </button>
        </div>
      )}

      {/* Bottom HUD: Health, Armor, Weapon & Ammo, Grenades, Skills */}
      {hud && !hud.matchOutcome && (
        <div
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-20 flex flex-col gap-1.5 ${
            touchActive ? 'bottom-2 w-[min(470px,54vw)]' : 'bottom-4 w-[min(860px,96vw)]'
          }`}
        >
          {/* Active PowerUp / Skill / Damaged Parts Notices */}
          <div className="flex items-center justify-center gap-2 text-[11px] flex-wrap">
            {hud.isSprinting && (
              <span className="bg-[#0B0E14]/95 border border-cyan-500/60 rounded px-2 py-0.5 font-semibold text-cyan-300">
                SPRINTING
              </span>
            )}
            {hud.skillActive && (
              <span className="bg-[#0B0E14]/95 border border-cyan-400/70 rounded px-2.5 py-0.5 font-semibold text-cyan-300 flex items-center gap-1.5">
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
              <span className="bg-[#0B0E14]/95 border border-amber-500/70 rounded px-2.5 py-0.5 font-semibold text-amber-300">
                {POWERUP_INFO[hud.activePowerUp].short} · {hud.activePowerUpTimer.toFixed(1)}s
              </span>
            )}
            {(hud.parts.leftArmDamaged || hud.parts.rightArmDamaged || hud.parts.boosterDamaged) && (
              <span className="bg-[#0B0E14]/95 border border-red-500/70 rounded px-2.5 py-0.5 font-semibold text-red-300">
                Damaged Parts — Visit Green Repair Pad
              </span>
            )}
          </div>

          <div
            className={`bg-[#0B0E14]/92 border border-slate-700/80 rounded-xl flex flex-wrap items-center justify-between ${
              touchActive ? 'px-3 py-2 gap-2.5' : 'px-4 py-2.5 gap-3'
            }`}
          >
            {/* Health & Armor */}
            <div className="flex-1 min-w-[160px] space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-display font-bold text-white">{cls.name}</span>
                <span className="font-mono-num text-slate-200">
                  HP {hud.hp}/{hud.maxHp} · ARMOR {hud.shield}
                </span>
              </div>
              <div className="h-2 bg-slate-800 rounded overflow-hidden">
                <div
                  style={{ width: `${Math.max(0, (hud.hp / hud.maxHp) * 100)}%` }}
                  className={`h-full transition-all duration-75 ${
                    hud.hp / hud.maxHp <= 0.3 ? 'bg-red-500' : 'bg-emerald-500'
                  }`}
                />
              </div>
              <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, (hud.shield / Math.max(1, hud.maxShield)) * 100)}%` }}
                  className="h-full bg-cyan-400 transition-all duration-75"
                />
              </div>
            </div>

            {/* Weapon, Ammo & Reload Readout */}
            <div className="bg-slate-900/95 border border-slate-700 rounded-lg px-3 py-1.5 flex items-center gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-bold">
                  <span
                    className={`px-1 rounded ${
                      hud.weaponSlot === 'primary' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    1
                  </span>
                  <span
                    className={`px-1 rounded ${
                      hud.weaponSlot === 'secondary' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    2
                  </span>
                  <span className="text-cyan-300 truncate max-w-[120px]">{hud.weaponName}</span>
                </div>
                <div className="font-mono-num text-sm font-black text-white mt-0.5">
                  {hud.reloading ? (
                    <span className="text-amber-300">RELOADING...</span>
                  ) : (
                    <>
                      <span className={hud.ammoInMag <= Math.ceil(hud.magSize * 0.25) ? 'text-red-400' : 'text-white'}>
                        {hud.ammoInMag}
                      </span>
                      <span className="text-slate-500 text-xs">
                        /{hud.magSize} | {hud.reserveAmmo}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Desktop Ability, Grenade & Cooldown Slots */}
            {!touchActive && (
              <div className="flex items-center gap-1.5 text-xs">
                <div className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-center min-w-[60px]">
                  <div className="text-[10px] text-slate-400">G · Frag</div>
                  <div className="font-mono-num font-bold text-orange-300">
                    {hud.grenadeCooldown > 0 ? `${hud.grenadeCooldown.toFixed(1)}s` : `${hud.grenades}`}
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-center min-w-[64px]">
                  <div className="text-[10px] text-slate-400">RMB</div>
                  <div className="font-mono-num font-semibold text-amber-300">
                    {hud.secondaryCooldown > 0 ? `${hud.secondaryCooldown.toFixed(1)}s` : 'Alt'}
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
                  title={`${hud.skillName} (${formatKeyCodeLabel(kb.ability)})`}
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
                  <div className="relative z-10 font-mono-num font-bold text-xs">
                    {hud.skillActive
                      ? activeClassId === 'titan' && hud.skillShieldHp > 0
                        ? `${hud.skillActiveRemaining.toFixed(1)}s · ${Math.ceil(hud.skillShieldHp)}HP`
                        : `${hud.skillActiveRemaining.toFixed(1)}s`
                      : hud.abilityCooldown > 0
                      ? `${hud.abilityCooldown.toFixed(1)}s`
                      : hud.isTeamPrepActive
                      ? 'LOCKED'
                      : hud.respawnTimer > 0
                      ? 'DEAD'
                      : 'READY'}
                  </div>
                </button>
                <div className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-center min-w-[58px]">
                  <div className="text-[10px] text-slate-400">
                    {formatKeyCodeLabel(kb.dash)} · Dash
                  </div>
                  <div className="font-mono-num font-semibold text-white">
                    {hud.dashCharges}/{hud.maxDashCharges}
                  </div>
                </div>
                <div
                  className={`border rounded-lg px-2.5 py-1.5 text-center min-w-[68px] ${
                    hud.ultCharge >= 100 || hud.ultActive
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  <div className="text-[10px] flex items-center justify-center gap-1">
                    <Zap className="w-3 h-3" /> {formatKeyCodeLabel(kb.ultimate)}
                  </div>
                  <div className="font-mono-num font-bold">
                    {hud.ultActive ? `${hud.ultRemaining.toFixed(1)}s` : `${hud.ultCharge}%`}
                  </div>
                </div>
              </div>
            )}

            {/* Compact Touch Status Indicators */}
            {touchActive && (
              <div className="flex items-center gap-1.5 text-[10px] font-mono-num">
                <span className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-cyan-300 flex items-center gap-1">
                  <SkillIcon className="w-3 h-3 shrink-0" />
                  {hud.skillActive
                    ? `${hud.skillActiveRemaining.toFixed(1)}s`
                    : hud.abilityCooldown > 0
                    ? `${hud.abilityCooldown.toFixed(0)}s`
                    : 'READY'}
                </span>
                <span className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-amber-300 font-bold">
                  Ult {hud.ultActive ? `${hud.ultRemaining.toFixed(0)}s` : `${hud.ultCharge}%`}
                </span>
              </div>
            )}
          </div>

          {!touchActive && (
            <div className="text-center text-[11px] text-slate-400">
              Move: {formatKeyCodeLabel(kb.forward)}/{formatKeyCodeLabel(kb.left)}/{formatKeyCodeLabel(kb.backward)}/{formatKeyCodeLabel(kb.right)} · Sprint: Shift · Reload: R · Swap: 1/2/Tab · Frag: G · Skill: {formatKeyCodeLabel(kb.ability)} · Super: {formatKeyCodeLabel(kb.ultimate)} · Menu: Esc
            </div>
          )}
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
          <div
            style={getTouchStyle('move')}
            className={`fixed -translate-x-1/2 -translate-y-1/2 z-30 w-28 h-28 rounded-full bg-slate-900/70 border-2 border-cyan-400/50 flex items-center justify-center touch-none ${sizeScale}`}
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
                  const dx = Math.max(-1, Math.min(1, (t.clientX - stickOriginRef.current.x) / 42));
                  const dy = Math.max(-1, Math.min(1, (t.clientY - stickOriginRef.current.y) / 42));
                  setStickKnob({ x: dx * 28, y: dy * 28 });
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
              className="w-11 h-11 rounded-full bg-cyan-400/65 border-2 border-white/80 pointer-events-none"
            />
          </div>

          {/* Fire & Target Arrow Aim Stick */}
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

                  // 1:1 direct target arrow steering as thumb drags across FIRE button
                  localEngineRef.current?.addTouchAim(dx * 1.4, dy * 1.35);

                  // Continuous rim steer if thumb holds toward edge of FIRE pad
                  const ox = (t.clientX - fireOriginRef.current.x) / 36;
                  const oy = (t.clientY - fireOriginRef.current.y) / 36;
                  const mag = Math.hypot(ox, oy);
                  const nx = mag > 1 ? ox / mag : ox;
                  const ny = mag > 1 ? oy / mag : oy;
                  setFireKnob({ x: nx * 22, y: ny * 22 });

                  const steerX = Math.abs(nx) > 0.35 ? nx : 0;
                  const steerY = Math.abs(ny) > 0.35 ? ny : 0;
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
              localEngineRef.current?.addTouchAim(dx * 1.4, dy * 1.35);
              const ox = Math.max(-1, Math.min(1, (e.clientX - fireOriginRef.current.x) / 36));
              const oy = Math.max(-1, Math.min(1, (e.clientY - fireOriginRef.current.y) / 36));
              setFireKnob({ x: ox * 22, y: oy * 22 });
            }}
            onMouseUp={() => {
              fireOriginRef.current = null;
              fireLastRef.current = null;
              setFireKnob({ x: 0, y: 0 });
              localEngineRef.current?.setTouchFire(false);
              localEngineRef.current?.setTouchFireSteer(0, 0);
            }}
            className={`fixed -translate-x-1/2 -translate-y-1/2 z-30 w-20 h-20 rounded-full bg-amber-500/25 border-2 border-amber-400/80 flex items-center justify-center touch-none ${sizeScale}`}
            title="Hold & drag to steer target arrow and shoot"
          >
            <div
              style={{ transform: `translate(${fireKnob.x}px, ${fireKnob.y}px)` }}
              className="w-12 h-12 rounded-full bg-amber-500 border-2 border-amber-100 text-slate-950 font-black text-[10px] flex flex-col items-center justify-center leading-none pointer-events-none"
            >
              <Crosshair className="w-3.5 h-3.5 mb-0.5" />
              <span>FIRE</span>
            </div>
          </div>

          <button
            type="button"
            style={getTouchStyle('alt')}
            onTouchStart={(e) => {
              e.stopPropagation();
              localEngineRef.current?.triggerTouchAction('secondary');
            }}
            onClick={() => localEngineRef.current?.triggerTouchAction('secondary')}
            className={`fixed -translate-x-1/2 -translate-y-1/2 z-30 w-14 h-12 rounded-xl bg-slate-800/90 border border-amber-400/60 text-amber-300 font-bold text-[11px] touch-none active:scale-95 ${sizeScale}`}
          >
            {hud && hud.secondaryCooldown > 0 ? `${hud.secondaryCooldown.toFixed(1)}s` : 'ALT'}
          </button>

          <button
            type="button"
            style={getTouchStyle('skill')}
            disabled={skillBlocked || (hud ? hud.abilityCooldown > 0 || hud.skillActive : false)}
            onTouchStart={(e) => {
              e.stopPropagation();
              localEngineRef.current?.triggerTouchAction('ability');
            }}
            onClick={() => localEngineRef.current?.triggerTouchAction('ability')}
            className={`fixed -translate-x-1/2 -translate-y-1/2 z-30 w-16 h-14 rounded-xl border overflow-hidden flex flex-col items-center justify-center gap-0.5 font-bold text-[10px] touch-none active:scale-95 ${sizeScale} ${
              hud?.skillActive
                ? 'bg-cyan-500/35 border-cyan-300 text-white'
                : skillBlocked || (hud && hud.abilityCooldown > 0)
                ? 'bg-slate-800/85 border-slate-600 text-slate-400'
                : 'bg-cyan-600/95 border-cyan-300 text-white'
            }`}
          >
            {hud?.skillActive && (
              <div
                style={{ width: `${skillDurationPct}%` }}
                className="absolute bottom-0 left-0 h-1.5 bg-amber-400 transition-all duration-75"
              />
            )}
            <SkillIcon className="w-4 h-4 shrink-0" />
            <span className="font-mono-num leading-none">
              {hud?.skillActive
                ? `${hud.skillActiveRemaining.toFixed(1)}s`
                : hud && hud.abilityCooldown > 0
                ? `${hud.abilityCooldown.toFixed(0)}s`
                : hud?.isTeamPrepActive
                ? 'LOCK'
                : hud && hud.respawnTimer > 0
                ? 'DEAD'
                : cls.name.toUpperCase()}
            </span>
          </button>

          <button
            type="button"
            style={getTouchStyle('dash')}
            onTouchStart={(e) => {
              e.stopPropagation();
              localEngineRef.current?.triggerTouchAction('dash');
            }}
            onClick={() => localEngineRef.current?.triggerTouchAction('dash')}
            className={`fixed -translate-x-1/2 -translate-y-1/2 z-30 w-14 h-12 rounded-xl bg-slate-800/90 border border-slate-500 text-white font-bold text-[11px] touch-none active:scale-95 ${sizeScale}`}
          >
            DASH {hud ? `${hud.dashCharges}` : ''}
          </button>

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
            className={`fixed -translate-x-1/2 -translate-y-1/2 z-30 w-14 h-12 rounded-xl border font-bold text-[11px] touch-none active:scale-95 ${sizeScale} ${
              hud?.skyDropping
                ? 'bg-cyan-600/90 border-cyan-300 text-white'
                : 'bg-slate-800/90 border-slate-500 text-white'
            }`}
          >
            {hud?.skyDropping ? 'DIVE' : 'FLY'}
          </button>

          <button
            type="button"
            style={getTouchStyle('ult')}
            onTouchStart={(e) => {
              e.stopPropagation();
              localEngineRef.current?.triggerTouchAction('ult');
            }}
            onClick={() => localEngineRef.current?.triggerTouchAction('ult')}
            className={`fixed -translate-x-1/2 -translate-y-1/2 z-30 px-3.5 h-11 rounded-xl border font-bold text-[11px] flex items-center justify-center gap-1 touch-none active:scale-95 ${sizeScale} ${
              hud && (hud.ultCharge >= 100 || hud.ultActive)
                ? 'bg-orange-500 border-amber-200 text-slate-950'
                : 'bg-slate-900/90 border-orange-500/50 text-orange-300'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            {hud ? (hud.ultActive ? 'ON' : `${hud.ultCharge}%`) : 'ULT'}
          </button>

          <button
            type="button"
            style={getTouchStyle('camera')}
            onTouchStart={(e) => {
              e.stopPropagation();
              localEngineRef.current?.cycleCameraMode();
            }}
            onClick={() => localEngineRef.current?.cycleCameraMode()}
            className={`fixed -translate-x-1/2 -translate-y-1/2 z-30 px-2.5 h-10 rounded-xl bg-slate-900/90 border border-cyan-500/60 text-cyan-300 font-bold text-[10px] flex items-center justify-center gap-1 touch-none ${sizeScale}`}
          >
            <Camera className="w-3.5 h-3.5" /> CAM
          </button>
        </>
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
                    <div>Left Thumbstick: <span className="text-slate-200 font-semibold">Move & Sprint</span></div>
                    <div>Hold & Drag FIRE: <span className="text-amber-300 font-semibold">Aim Target Arrow & Shoot</span></div>
                    <div>Swipe Open Screen: <span className="text-slate-200 font-semibold">Free Camera Aim</span></div>
                    <div>Tactical Bar: <span className="text-cyan-300 font-semibold">Swap Weapon, Reload, Grenade</span></div>
                    <div>Action Buttons: <span className="text-cyan-300 font-semibold">Alt, Skill, Dash, Fly, Super</span></div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-slate-400">
                    <div>
                      Move:{' '}
                      <span className="text-slate-200 font-semibold">
                        {formatKeyCodeLabel(kb.forward)} {formatKeyCodeLabel(kb.left)} {formatKeyCodeLabel(kb.backward)} {formatKeyCodeLabel(kb.right)}
                      </span>
                    </div>
                    <div>Sprint: <span className="text-slate-200 font-semibold">Shift</span></div>
                    <div>Shoot / Alt Fire: <span className="text-slate-200 font-semibold">LMB / RMB</span></div>
                    <div>Reload / Swap: <span className="text-slate-200 font-semibold">R / 1, 2, Tab</span></div>
                    <div>Frag Grenade: <span className="text-orange-300 font-semibold">G</span></div>
                    <div>Jump / Dash: <span className="text-slate-200 font-semibold">{formatKeyCodeLabel(kb.jump)} / {formatKeyCodeLabel(kb.dash)}</span></div>
                    <div>Skill / Super: <span className="text-cyan-300 font-semibold">{formatKeyCodeLabel(kb.ability)} / {formatKeyCodeLabel(kb.ultimate)}</span></div>
                    <div>Cam / Emote: <span className="text-slate-200 font-semibold">{formatKeyCodeLabel(kb.camera)} / {formatKeyCodeLabel(kb.emote)}</span></div>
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
