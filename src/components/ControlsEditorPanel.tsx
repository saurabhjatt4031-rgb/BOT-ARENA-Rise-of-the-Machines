import { useEffect, useRef, useState } from 'react';
import {
  Edit3,
  Eye,
  EyeOff,
  Gamepad2,
  Keyboard,
  Monitor,
  RotateCcw,
  Sliders,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { createDefaultControls, formatKeyCodeLabel } from '../game/progression';
import { soundEngine } from '../game/sound';
import {
  ControlSchemeMode,
  ControlsConfig,
  KeyBindings,
  TouchButtonPos,
  TouchButtonSize,
  TouchControlId,
} from '../game/types';

interface ControlsEditorPanelProps {
  controls: ControlsConfig;
  onChange: (next: ControlsConfig) => void;
  compact?: boolean;
}

const KEY_LABELS: { key: keyof KeyBindings; label: string }[] = [
  { key: 'forward', label: 'Drive Forward' },
  { key: 'backward', label: 'Drive Backward' },
  { key: 'left', label: 'Steer / Strafe Left' },
  { key: 'right', label: 'Steer / Strafe Right' },
  { key: 'jump', label: 'Jump' },
  { key: 'dash', label: 'Boost Dash' },
  { key: 'ability', label: 'Robot Skill' },
  { key: 'ultimate', label: 'Super Power' },
  { key: 'scope', label: 'Scope Zoom (Aim)' },
  { key: 'camera', label: 'Switch Camera View' },
  { key: 'crouch', label: 'Crouch (Steady Aim)' },
  { key: 'emote', label: 'Play Emote' },
];

const TOUCH_ITEMS: {
  id: TouchControlId;
  label: string;
  colorClass: string;
  isStick?: boolean;
  required?: boolean;
}[] = [
  { id: 'move', label: 'DRIVE', colorClass: 'bg-cyan-500/25 border-cyan-400 text-cyan-200', isStick: true, required: true },
  { id: 'fire', label: 'FIRE', colorClass: 'bg-amber-500/80 border-amber-300 text-slate-950', isStick: true, required: true },
  { id: 'scope', label: 'SCOPE', colorClass: 'bg-sky-700/80 border-sky-300 text-white' },
  { id: 'alt', label: 'POWER', colorClass: 'bg-slate-800/85 border-slate-400 text-white' },
  { id: 'skill', label: 'SKILL', colorClass: 'bg-cyan-600/85 border-cyan-300 text-white' },
  { id: 'dash', label: 'DASH', colorClass: 'bg-slate-800/85 border-slate-400 text-white' },
  { id: 'fly', label: 'JUMP', colorClass: 'bg-slate-800/85 border-slate-400 text-white' },
  { id: 'ult', label: 'SUPER', colorClass: 'bg-orange-600/85 border-orange-300 text-white' },
  { id: 'camera', label: 'VIEW', colorClass: 'bg-slate-900/85 border-cyan-400 text-cyan-300' },
  { id: 'swap', label: 'SWAP', colorClass: 'bg-slate-900/85 border-cyan-400 text-cyan-200' },
  { id: 'reload', label: 'RELOAD', colorClass: 'bg-slate-900/85 border-amber-400 text-amber-200' },
  { id: 'crouch', label: 'CROUCH', colorClass: 'bg-emerald-700/80 border-emerald-300 text-white' },
  { id: 'grenade', label: 'FRAG', colorClass: 'bg-slate-900/85 border-orange-400 text-orange-200' },
];

interface HudPresetDef {
  id: 'hud1' | 'hud2' | 'hud3' | 'hud4';
  title: string;
  subtitle: string;
  leftHanded: boolean;
  buttonSize: TouchButtonSize;
  positions: Record<TouchControlId, TouchButtonPos>;
}

const DEFAULT_POSITIONS = createDefaultControls().touchPositions;

const HUD_PRESETS: HudPresetDef[] = [
  {
    id: 'hud1',
    title: 'HUD 1',
    subtitle: 'Open-Screen Compact',
    leftHanded: false,
    buttonSize: 'medium',
    positions: DEFAULT_POSITIONS,
  },
  {
    id: 'hud2',
    title: 'HUD 2',
    subtitle: '3-Finger Claw Top Skill',
    leftHanded: false,
    buttonSize: 'medium',
    positions: {
      ...DEFAULT_POSITIONS,
      move: { x: 12, y: 74 },
      fire: { x: 88, y: 72 },
      scope: { x: 75, y: 66 },
      alt: { x: 77, y: 83 },
      skill: { x: 18, y: 27 },
      dash: { x: 91, y: 49 },
      fly: { x: 94, y: 83 },
      ult: { x: 84, y: 36 },
      camera: { x: 93, y: 24 },
      swap: { x: 24, y: 85 },
      reload: { x: 67, y: 84 },
      crouch: { x: 85, y: 88 },
      grenade: { x: 23, y: 68 },
    },
  },
  {
    id: 'hud3',
    title: 'HUD 3',
    subtitle: 'Left-Handed Mirror',
    leftHanded: true,
    buttonSize: 'medium',
    positions: DEFAULT_POSITIONS,
  },
  {
    id: 'hud4',
    title: 'HUD 4',
    subtitle: 'Minimal Edge Ultra-Small',
    leftHanded: false,
    buttonSize: 'compact',
    positions: {
      move: { x: 10, y: 76 },
      fire: { x: 90, y: 74 },
      scope: { x: 77, y: 70 },
      alt: { x: 80, y: 85 },
      skill: { x: 79, y: 54 },
      dash: { x: 92, y: 52 },
      fly: { x: 94, y: 85 },
      ult: { x: 86, y: 38 },
      camera: { x: 94, y: 26 },
      swap: { x: 22, y: 86 },
      reload: { x: 70, y: 86 },
      crouch: { x: 86, y: 90 },
      grenade: { x: 21, y: 70 },
    },
  },
];

export function ControlsEditorPanel({
  controls,
  onChange,
  compact = false,
}: ControlsEditorPanelProps) {
  const [section, setSection] = useState<'hud' | 'touch' | 'pc'>(
    controls.mode === 'desktop' ? 'pc' : 'touch'
  );
  const [activePreset, setActivePreset] = useState<'hud1' | 'hud2' | 'hud3' | 'hud4'>(
    controls.touchLeftHanded ? 'hud3' : controls.touchButtonSize === 'compact' ? 'hud4' : 'hud1'
  );
  const [selectedId, setSelectedId] = useState<TouchControlId>('fire');
  const [listeningKey, setListeningKey] = useState<keyof KeyBindings | null>(null);
  const [draggingId, setDraggingId] = useState<TouchControlId | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!listeningKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setListeningKey(null);
        return;
      }
      soundEngine.playUiClick();
      onChange({
        ...controls,
        keyBindings: {
          ...controls.keyBindings,
          [listeningKey]: e.code,
        },
      });
      setListeningKey(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [listeningKey, controls, onChange]);

  const updateDragPosition = (clientX: number, clientY: number, id: TouchControlId) => {
    const box = canvasRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const rawX = ((clientX - rect.left) / rect.width) * 100;
    const realY = ((clientY - rect.top) / rect.height) * 100;
    const clampedVisualX = Math.max(5, Math.min(95, Math.round(rawX)));
    const clampedY = Math.max(12, Math.min(90, Math.round(realY)));
    const storedX = controls.touchLeftHanded ? 100 - clampedVisualX : clampedVisualX;

    onChange({
      ...controls,
      touchPositions: {
        ...controls.touchPositions,
        [id]: { x: storedX, y: clampedY },
      },
    });
  };

  const applyHudPreset = (preset: HudPresetDef) => {
    soundEngine.playUiClick();
    setActivePreset(preset.id);
    onChange({
      ...controls,
      touchLeftHanded: preset.leftHanded,
      touchButtonSize: preset.buttonSize,
      touchPositions: preset.positions,
      touchScales: {},
      touchOpacities: {},
      touchHidden: {},
    });
  };

  const defaults = createDefaultControls();
  const selectedItem = TOUCH_ITEMS.find((t) => t.id === selectedId) ?? TOUCH_ITEMS[0];
  const selectedScale = controls.touchScales?.[selectedId] ?? 1;
  const selectedOpacity = controls.touchOpacities?.[selectedId];
  const selectedHidden = Boolean(controls.touchHidden?.[selectedId]);
  const hudOpacity = controls.hudOpacity ?? 0.78;

  return (
    <div className={`space-y-4 ${compact ? '' : 'bg-[#131822] border border-slate-800 rounded-xl p-5 sm:p-6'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={`font-display font-bold text-white flex items-center gap-2 ${compact ? 'text-xl' : 'text-2xl'}`}>
            <Gamepad2 className="w-5 h-5 text-amber-400" />
            Customize Every Control &amp; Transparency
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Drag any button, resize it, adjust transparency, or hide buttons you don&apos;t need.
          </p>
        </div>

        {/* Section Switcher */}
        <div className="flex bg-[#0B0E14] border border-slate-800 rounded-lg p-1 gap-1">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setSection('touch');
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              section === 'touch'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Custom Controls
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setSection('hud');
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              section === 'hud'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Tablet className="w-3.5 h-3.5" />
            HUD Presets
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setSection('pc');
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              section === 'pc'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            PC Keys
          </button>
        </div>
      </div>

      {/* Control Mode Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {(
          [
            {
              id: 'auto',
              label: 'Auto (PC or Touch)',
              desc: 'Switches automatically for phone, tablet, or PC',
              icon: Tablet,
            },
            {
              id: 'touch',
              label: 'Phone / Tablet Touch',
              desc: 'Show on-screen thumbsticks and buttons',
              icon: Smartphone,
            },
            {
              id: 'desktop',
              label: 'PC Keyboard + Mouse',
              desc: 'Use keyboard and mouse aiming only',
              icon: Monitor,
            },
          ] as { id: ControlSchemeMode; label: string; desc: string; icon: typeof Tablet }[]
        ).map((opt) => {
          const Icon = opt.icon;
          const active = controls.mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onChange({ ...controls, mode: opt.id });
              }}
              className={`text-left p-2.5 rounded-xl border transition-colors ${
                active
                  ? 'bg-amber-500/15 border-amber-500 text-white'
                  : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold">
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-amber-400' : 'text-slate-400'}`} />
                {opt.label}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">{opt.desc}</div>
            </button>
          );
        })}
      </div>

      {section === 'hud' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {HUD_PRESETS.map((preset) => {
            const isSelected = activePreset === preset.id;
            return (
              <div
                key={preset.id}
                onClick={() => applyHudPreset(preset)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') applyHudPreset(preset);
                }}
                className={`relative aspect-video rounded-xl border-2 overflow-hidden cursor-pointer transition-colors bg-gradient-to-b from-[#162238] via-[#101827] to-[#0B0E14] ${
                  isSelected
                    ? 'border-amber-500'
                    : 'border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="absolute top-0 left-1/2 -translate-x-1/2 px-4 py-0.5 rounded-b-md text-[11px] font-display font-bold tracking-wide bg-slate-900/95 border-x border-b border-slate-700 text-white z-10">
                  <span className={isSelected ? 'text-amber-400' : 'text-slate-200'}>
                    {preset.title}
                  </span>{' '}
                  <span className="text-slate-400 font-sans font-normal">· {preset.subtitle}</span>
                </div>

                <div className="absolute top-3 left-3 w-10 h-10 rounded-full border border-cyan-500/40 bg-cyan-950/30" />
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-24 h-5 rounded border border-slate-600/60 bg-slate-900/70" />

                {(Object.keys(preset.positions) as TouchControlId[]).map((tid) => {
                  const pos = preset.positions[tid];
                  const vx = preset.leftHanded ? 100 - pos.x : pos.x;
                  const isBig = tid === 'move' || tid === 'fire';
                  return (
                    <div
                      key={tid}
                      style={{ left: `${vx}%`, top: `${pos.y}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border ${
                        isBig
                          ? 'w-7 h-7 border-amber-400/70 bg-amber-500/20'
                          : 'w-4 h-4 border-cyan-400/70 bg-cyan-500/20'
                      }`}
                    />
                  );
                })}

                {isSelected && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        soundEngine.playUiClick();
                        setSection('touch');
                      }}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs shadow-lg"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      EDIT EVERY BUTTON
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : section === 'touch' ? (
        <div className="space-y-3.5">
          {/* Interactive Horizontal Layout Editor */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-200">
                Tap any control to resize/hide/fade it, or drag it anywhere
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onChange({
                    ...controls,
                    touchPositions: defaults.touchPositions,
                    touchScales: {},
                    touchOpacities: {},
                    touchHidden: {},
                    touchOpacity: defaults.touchOpacity,
                    hudOpacity: defaults.hudOpacity,
                  });
                }}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200"
              >
                <RotateCcw className="w-3 h-3" />
                Reset All Controls
              </button>
            </div>

            <div
              ref={canvasRef}
              onPointerMove={(e) => {
                if (!draggingId) return;
                updateDragPosition(e.clientX, e.clientY, draggingId);
              }}
              onPointerUp={() => setDraggingId(null)}
              onPointerCancel={() => setDraggingId(null)}
              onPointerLeave={() => setDraggingId(null)}
              className="relative w-full aspect-video rounded-xl bg-[#0B0E14] border-2 border-slate-700 overflow-hidden select-none touch-none"
            >
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="text-center space-y-1 opacity-35">
                  <div className="text-[11px] font-bold tracking-wider text-cyan-300 uppercase">
                    Center View Stays Open
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Keep controls compact along the outer corners
                  </div>
                </div>
              </div>
              <div className="pointer-events-none absolute left-1/2 top-0 bottom-0 w-px bg-slate-800/70" />
              <div className="pointer-events-none absolute top-1/2 left-0 right-0 h-px bg-slate-800/70" />
              <div
                style={{ opacity: hudOpacity }}
                className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded bg-slate-900/75 border border-slate-700 text-[9px] text-slate-400"
              >
                SCOREBOARD
              </div>
              <div
                style={{ opacity: hudOpacity }}
                className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 px-6 py-1 rounded bg-slate-900/75 border border-slate-700 text-[9px] text-slate-300"
              >
                HP &amp; AMMO BAR
              </div>

              {TOUCH_ITEMS.map((item) => {
                const pos = controls.touchPositions[item.id] ?? defaults.touchPositions[item.id];
                const visualX = controls.touchLeftHanded ? 100 - pos.x : pos.x;
                const isDragging = draggingId === item.id;
                const isSelected = selectedId === item.id;
                const itemScale = controls.touchScales?.[item.id] ?? 1;
                const itemOpacity = controls.touchOpacities?.[item.id] ?? controls.touchOpacity;
                const isHidden = Boolean(controls.touchHidden?.[item.id]);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                      setSelectedId(item.id);
                      setDraggingId(item.id);
                    }}
                    style={{
                      left: `${visualX}%`,
                      top: `${pos.y}%`,
                      opacity: isHidden ? 0.2 : itemOpacity,
                      transform: `translate(-50%, -50%) scale(${itemScale})`,
                    }}
                    className={`absolute border font-bold cursor-grab active:cursor-grabbing transition-shadow ${
                      item.isStick
                        ? 'w-12 h-12 rounded-full text-[8px]'
                        : 'px-2 py-1 rounded-lg text-[9px]'
                    } ${item.colorClass} ${
                      isDragging || isSelected ? 'ring-2 ring-amber-400 z-20' : 'z-10'
                    } ${isHidden ? 'border-dashed' : ''}`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Control Part Inspector */}
          <div className="bg-[#0B0E14] border border-amber-500/40 rounded-xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Sliders className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  Editing Part: <span className="text-amber-400">{selectedItem.label}</span>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {!selectedItem.required && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onChange({
                        ...controls,
                        touchHidden: {
                          ...(controls.touchHidden || {}),
                          [selectedId]: !selectedHidden,
                        },
                      });
                    }}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold border ${
                      selectedHidden
                        ? 'bg-red-500/15 border-red-500/60 text-red-300'
                        : 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                    }`}
                  >
                    {selectedHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    {selectedHidden ? 'Hidden' : 'Visible'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    const nextScales = { ...(controls.touchScales || {}) };
                    const nextOps = { ...(controls.touchOpacities || {}) };
                    const nextHidden = { ...(controls.touchHidden || {}) };
                    delete nextScales[selectedId];
                    delete nextOps[selectedId];
                    delete nextHidden[selectedId];
                    onChange({
                      ...controls,
                      touchPositions: {
                        ...controls.touchPositions,
                        [selectedId]: defaults.touchPositions[selectedId],
                      },
                      touchScales: nextScales,
                      touchOpacities: nextOps,
                      touchHidden: nextHidden,
                    });
                  }}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-300"
                >
                  Reset Part
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">
                  Button Size ({Math.round(selectedScale * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.65}
                  max={1.35}
                  step={0.05}
                  value={selectedScale}
                  onChange={(e) =>
                    onChange({
                      ...controls,
                      touchScales: {
                        ...(controls.touchScales || {}),
                        [selectedId]: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full accent-amber-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-400">
                    Part Transparency (
                    {selectedOpacity !== undefined
                      ? `${Math.round(selectedOpacity * 100)}%`
                      : `Global ${Math.round(controls.touchOpacity * 100)}%`}
                    )
                  </label>
                  {selectedOpacity !== undefined && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextOps = { ...(controls.touchOpacities || {}) };
                        delete nextOps[selectedId];
                        onChange({ ...controls, touchOpacities: nextOps });
                      }}
                      className="text-[10px] text-cyan-400 hover:underline"
                    >
                      Use Global
                    </button>
                  )}
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={1}
                  step={0.05}
                  value={selectedOpacity ?? controls.touchOpacity}
                  onChange={(e) =>
                    onChange({
                      ...controls,
                      touchOpacities: {
                        ...(controls.touchOpacities || {}),
                        [selectedId]: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full accent-cyan-400"
                />
              </div>
            </div>
          </div>

          {/* Global Touch & Transparency Settings Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#0B0E14] border border-slate-800 rounded-xl p-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Overall Button Size</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['compact', 'medium', 'large'] as TouchButtonSize[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onChange({ ...controls, touchButtonSize: sz });
                    }}
                    className={`py-1.5 rounded-lg text-xs font-semibold capitalize ${
                      controls.touchButtonSize === sz
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-900 border border-slate-700 text-slate-300'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Global Controls Transparency ({Math.round(controls.touchOpacity * 100)}%)
              </label>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={controls.touchOpacity}
                onChange={(e) =>
                  onChange({ ...controls, touchOpacity: Number(e.target.value) })
                }
                className="w-full accent-cyan-400 mt-1"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Bottom HP &amp; Radar Transparency ({Math.round(hudOpacity * 100)}%)
              </label>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={hudOpacity}
                onChange={(e) =>
                  onChange({ ...controls, hudOpacity: Number(e.target.value) })
                }
                className="w-full accent-emerald-400 mt-1"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Touch Aim Sensitivity ({controls.touchSensitivity.toFixed(2)}x)
              </label>
              <input
                type="range"
                min={0.2}
                max={2.0}
                step={0.05}
                value={controls.touchSensitivity}
                onChange={(e) =>
                  onChange({ ...controls, touchSensitivity: Number(e.target.value) })
                }
                className="w-full accent-amber-500 mt-1"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Scope Zoom Aim Speed ({(controls.scopeSensitivity ?? 0.55).toFixed(2)}x)
              </label>
              <input
                type="range"
                min={0.2}
                max={1.5}
                step={0.05}
                value={controls.scopeSensitivity ?? 0.55}
                onChange={(e) =>
                  onChange({ ...controls, scopeSensitivity: Number(e.target.value) })
                }
                className="w-full accent-sky-400 mt-1"
              />
            </div>

            <div className="flex flex-col justify-center gap-2 text-xs">
              <label className="flex items-center gap-2.5 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={controls.requireLandscapeOnMobile}
                  onChange={(e) =>
                    onChange({ ...controls, requireLandscapeOnMobile: e.target.checked })
                  }
                  className="rounded bg-slate-900 border-slate-700 text-amber-500"
                />
                Lock Horizontal Screen on Mobile / Tablet
              </label>
              <label className="flex items-center gap-2.5 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={controls.touchLeftHanded}
                  onChange={(e) =>
                    onChange({ ...controls, touchLeftHanded: e.target.checked })
                  }
                  className="rounded bg-slate-900 border-slate-700 text-amber-500"
                />
                Swap Left &amp; Right Hand Layout
              </label>
              <label className="flex items-center gap-2.5 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={controls.autoFireOnLock}
                  onChange={(e) =>
                    onChange({ ...controls, autoFireOnLock: e.target.checked })
                  }
                  className="rounded bg-slate-900 border-slate-700 text-amber-500"
                />
                Auto-Shoot When Aimed at Enemy
              </label>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-slate-400">
              Click any key button below, then press a new key to rebind (Esc to cancel).
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onChange({
                  ...controls,
                  mouseSensitivity: defaults.mouseSensitivity,
                  scopeSensitivity: defaults.scopeSensitivity,
                  hudOpacity: defaults.hudOpacity,
                  invertY: defaults.invertY,
                  keyBindings: defaults.keyBindings,
                });
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Keys
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {KEY_LABELS.map((item) => {
              const isListening = listeningKey === item.key;
              return (
                <div
                  key={item.key}
                  className="bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-medium text-slate-300">{item.label}</span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setListeningKey(isListening ? null : item.key);
                    }}
                    className={`px-3 py-1 rounded-md font-mono-num text-xs font-bold min-w-[74px] text-center transition-colors ${
                      isListening
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 border border-slate-700 text-cyan-300 hover:border-cyan-400'
                    }`}
                  >
                    {isListening
                      ? 'Press Key...'
                      : formatKeyCodeLabel(controls.keyBindings[item.key])}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#0B0E14] border border-slate-800 rounded-xl p-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Mouse Aim Sensitivity ({controls.mouseSensitivity.toFixed(2)}x)
              </label>
              <input
                type="range"
                min={0.2}
                max={2.0}
                step={0.05}
                value={controls.mouseSensitivity}
                onChange={(e) =>
                  onChange({ ...controls, mouseSensitivity: Number(e.target.value) })
                }
                className="w-full accent-amber-500 mt-1"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Scope Zoom Sensitivity ({(controls.scopeSensitivity ?? 0.55).toFixed(2)}x)
              </label>
              <input
                type="range"
                min={0.2}
                max={1.5}
                step={0.05}
                value={controls.scopeSensitivity ?? 0.55}
                onChange={(e) =>
                  onChange({ ...controls, scopeSensitivity: Number(e.target.value) })
                }
                className="w-full accent-sky-400 mt-1"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                HUD &amp; Controls Transparency ({Math.round(hudOpacity * 100)}%)
              </label>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={hudOpacity}
                onChange={(e) =>
                  onChange({ ...controls, hudOpacity: Number(e.target.value) })
                }
                className="w-full accent-emerald-400 mt-1"
              />
            </div>
            <div className="flex items-center">
              <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={controls.invertY}
                  onChange={(e) => onChange({ ...controls, invertY: e.target.checked })}
                  className="rounded bg-slate-900 border-slate-700 text-amber-500"
                />
                Flip Up/Down Aim Direction
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
