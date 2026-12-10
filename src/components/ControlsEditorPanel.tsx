import { useEffect, useRef, useState } from 'react';
import {
  Gamepad2,
  Keyboard,
  Monitor,
  RotateCcw,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { createDefaultControls, formatKeyCodeLabel } from '../game/progression';
import { soundEngine } from '../game/sound';
import {
  ControlSchemeMode,
  ControlsConfig,
  KeyBindings,
  TouchButtonSize,
  TouchControlId,
} from '../game/types';

interface ControlsEditorPanelProps {
  controls: ControlsConfig;
  onChange: (next: ControlsConfig) => void;
  compact?: boolean;
}

const KEY_LABELS: { key: keyof KeyBindings; label: string }[] = [
  { key: 'forward', label: 'Move Forward' },
  { key: 'backward', label: 'Move Backward' },
  { key: 'left', label: 'Move Left' },
  { key: 'right', label: 'Move Right' },
  { key: 'jump', label: 'Fly Up / Jump' },
  { key: 'dash', label: 'Air Dash' },
  { key: 'ability', label: 'Special Skill' },
  { key: 'ultimate', label: 'Super Power' },
  { key: 'camera', label: 'Switch Camera' },
  { key: 'emote', label: 'Robot Emote' },
];

const TOUCH_ITEMS: {
  id: TouchControlId;
  label: string;
  colorClass: string;
  isStick?: boolean;
}[] = [
  { id: 'move', label: 'JOYSTICK', colorClass: 'bg-cyan-500/25 border-cyan-400 text-cyan-200', isStick: true },
  { id: 'fire', label: 'FIRE / AIM', colorClass: 'bg-amber-500 border-amber-300 text-slate-950', isStick: true },
  { id: 'alt', label: 'ALT', colorClass: 'bg-slate-800 border-slate-400 text-white' },
  { id: 'skill', label: 'SKILL', colorClass: 'bg-cyan-600 border-cyan-300 text-white' },
  { id: 'dash', label: 'DASH', colorClass: 'bg-slate-800 border-slate-400 text-white' },
  { id: 'fly', label: 'FLY', colorClass: 'bg-slate-800 border-slate-400 text-white' },
  { id: 'ult', label: 'SUPER', colorClass: 'bg-orange-600 border-orange-300 text-white' },
  { id: 'camera', label: 'CAM', colorClass: 'bg-slate-900 border-cyan-400 text-cyan-300' },
];

export function ControlsEditorPanel({
  controls,
  onChange,
  compact = false,
}: ControlsEditorPanelProps) {
  const [section, setSection] = useState<'touch' | 'pc'>(
    controls.mode === 'desktop' ? 'pc' : 'touch'
  );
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
    const rawY = ((clientY - rect.top) / rect.height) * 100;
    const clampedVisualX = Math.max(6, Math.min(94, Math.round(rawX)));
    const clampedY = Math.max(14, Math.min(88, Math.round(rawY)));
    const storedX = controls.touchLeftHanded ? 100 - clampedVisualX : clampedVisualX;

    onChange({
      ...controls,
      touchPositions: {
        ...controls.touchPositions,
        [id]: { x: storedX, y: clampedY },
      },
    });
  };

  const defaults = createDefaultControls();

  return (
    <div className={`space-y-5 ${compact ? '' : 'bg-[#131822] border border-slate-800 rounded-xl p-6'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={`font-display font-bold text-white flex items-center gap-2 ${compact ? 'text-xl' : 'text-2xl'}`}>
            <Gamepad2 className="w-5 h-5 text-amber-400" />
            Portable Controls & Layout
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Works on Android, Tablet (Horizontal), and Computer — drag touch buttons or rebind keys anytime.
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
            Android & Tablet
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
            Computer (PC)
          </button>
        </div>
      </div>

      {/* Control Mode Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {(
          [
            {
              id: 'auto',
              label: 'Auto Detect',
              desc: 'Touch on Android/Tablet, Mouse+Keys on PC',
              icon: Tablet,
            },
            {
              id: 'touch',
              label: 'Always Touch',
              desc: 'Force Android / Tablet touch layout',
              icon: Smartphone,
            },
            {
              id: 'desktop',
              label: 'Always PC',
              desc: 'Keyboard + Mouse aiming only',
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
              className={`text-left p-3 rounded-xl border transition-colors ${
                active
                  ? 'bg-amber-500/15 border-amber-500 text-white'
                  : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold">
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-amber-400' : 'text-slate-400'}`} />
                {opt.label}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">{opt.desc}</div>
            </button>
          );
        })}
      </div>

      {section === 'touch' ? (
        <div className="space-y-4">
          {/* Interactive Horizontal Layout Editor */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-200">
                Drag Buttons to Edit Horizontal Touch Layout
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onChange({ ...controls, touchPositions: defaults.touchPositions });
                }}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200"
              >
                <RotateCcw className="w-3 h-3" />
                Reset Positions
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
              {/* Subtle Landscape Screen Guide */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="text-center space-y-1 opacity-40">
                  <div className="text-[11px] font-bold tracking-wider text-cyan-300 uppercase">
                    Horizontal Landscape Preview
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Left & Right thumbs stay clear of center crosshair
                  </div>
                </div>
              </div>
              <div className="pointer-events-none absolute left-1/2 top-0 bottom-0 w-px bg-slate-800/70" />
              <div className="pointer-events-none absolute top-1/2 left-0 right-0 h-px bg-slate-800/70" />
              <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded bg-slate-900/90 border border-slate-700 text-[9px] text-slate-400">
                SCOREBOARD AREA
              </div>

              {TOUCH_ITEMS.map((item) => {
                const pos = controls.touchPositions[item.id] ?? defaults.touchPositions[item.id];
                const visualX = controls.touchLeftHanded ? 100 - pos.x : pos.x;
                const isDragging = draggingId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                      setDraggingId(item.id);
                    }}
                    style={{
                      left: `${visualX}%`,
                      top: `${pos.y}%`,
                      opacity: controls.touchOpacity,
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 border font-bold cursor-grab active:cursor-grabbing transition-shadow ${
                      item.isStick
                        ? 'w-14 h-14 rounded-full text-[9px]'
                        : item.id === 'fire'
                        ? 'w-12 h-12 rounded-full text-[10px]'
                        : 'px-2.5 py-1.5 rounded-lg text-[10px]'
                    } ${item.colorClass} ${isDragging ? 'ring-2 ring-white scale-110 z-20' : 'z-10'}`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Touch Settings Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#0B0E14] border border-slate-800 rounded-xl p-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Touch Button Size</label>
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
                Touch Aim Sensitivity ({controls.touchSensitivity.toFixed(2)}x)
              </label>
              <input
                type="range"
                min={0.4}
                max={2.5}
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
                Button Transparency ({Math.round(controls.touchOpacity * 100)}%)
              </label>
              <input
                type="range"
                min={0.45}
                max={1}
                step={0.05}
                value={controls.touchOpacity}
                onChange={(e) =>
                  onChange({ ...controls, touchOpacity: Number(e.target.value) })
                }
                className="w-full accent-cyan-400 mt-1"
              />
            </div>

            <div className="flex flex-col justify-center gap-2.5 text-xs">
              <label className="flex items-center gap-2.5 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={controls.requireLandscapeOnMobile}
                  onChange={(e) =>
                    onChange({ ...controls, requireLandscapeOnMobile: e.target.checked })
                  }
                  className="rounded bg-slate-900 border-slate-700 text-amber-500"
                />
                Require Horizontal (Landscape) on Android / Tablet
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
                Left-Handed Flip (Swap Joystick & Buttons)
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
                Auto-Fire When Crosshair Locks Enemy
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
                        ? 'bg-amber-500 text-slate-950 animate-pulse'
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
                min={0.4}
                max={2.5}
                step={0.05}
                value={controls.mouseSensitivity}
                onChange={(e) =>
                  onChange({ ...controls, mouseSensitivity: Number(e.target.value) })
                }
                className="w-full accent-amber-500 mt-1"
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
                Invert Vertical Mouse / Touch Aim
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
