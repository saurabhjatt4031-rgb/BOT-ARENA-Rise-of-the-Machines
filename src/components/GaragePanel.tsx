import { useState } from 'react';
import {
  BOOSTER_COLORS,
  CREST_LABELS,
  EMOTE_LIST,
  EYE_COLORS,
  PAINT_FINISHES,
  ROBOT_CLASS_LIST,
  ROBOT_CLASSES,
  WEAPON_SKINS,
} from '../game/constants';
import { soundEngine } from '../game/sound';
import { FaceExpression } from '../game/three/robotBuilder';
import {
  CrestStyle,
  EmoteId,
  PaintFinish,
  PlayerProgression,
  RobotClassId,
  WeaponSkin,
} from '../game/types';
import { RobotPreview3D } from './RobotPreview3D';

const EXPRESSION_MODES: { id: FaceExpression | 'auto'; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'neutral', label: 'Calm' },
  { id: 'happy', label: 'Happy' },
  { id: 'fierce', label: 'Fierce' },
  { id: 'hurt', label: 'Shock' },
  { id: 'overdrive', label: 'Power' },
  { id: 'defeated', label: 'KO' },
];

type GarageTab = 'style' | 'gear';

interface GaragePanelProps {
  progression: PlayerProgression;
  onUpdateProgression: (next: PlayerProgression) => void;
}

export function GaragePanel({ progression, onUpdateProgression }: GaragePanelProps) {
  const [previewExpression, setPreviewExpression] = useState<FaceExpression | 'auto'>('auto');
  const [garageTab, setGarageTab] = useState<GarageTab>('style');
  const selectedClass = progression.selectedClass;
  const cls = ROBOT_CLASSES[selectedClass] ?? ROBOT_CLASSES.blaze;
  const cust = progression.customization[selectedClass] ?? progression.customization.blaze;

  const selectClass = (id: RobotClassId) => {
    soundEngine.playUiClick();
    onUpdateProgression({ ...progression, selectedClass: id });
  };

  const updateCust = (patch: Partial<typeof cust>) => {
    soundEngine.playUiClick();
    onUpdateProgression({
      ...progression,
      customization: {
        ...progression.customization,
        [selectedClass]: { ...cust, ...patch },
      },
    });
  };

  const unlockOrEquipPaint = (paint: PaintFinish) => {
    const info = PAINT_FINISHES[paint];
    if (progression.unlockedPaints.includes(paint)) {
      updateCust({ paint });
      return;
    }
    if (progression.coins < info.cost) return;
    soundEngine.playPickup();
    const nextAchs = progression.achievements.map((a) =>
      a.id === 'ach_customizer' && !a.unlocked ? { ...a, unlocked: true } : a
    );
    onUpdateProgression({
      ...progression,
      coins: progression.coins - info.cost,
      unlockedPaints: [...progression.unlockedPaints, paint],
      achievements: nextAchs,
      customization: {
        ...progression.customization,
        [selectedClass]: { ...cust, paint },
      },
    });
  };

  const unlockOrEquipWeaponSkin = (skin: WeaponSkin) => {
    const info = WEAPON_SKINS[skin];
    if (progression.unlockedWeaponSkins.includes(skin)) {
      updateCust({ weaponSkin: skin });
      return;
    }
    if (progression.coins < info.cost) return;
    soundEngine.playPickup();
    onUpdateProgression({
      ...progression,
      coins: progression.coins - info.cost,
      unlockedWeaponSkins: [...progression.unlockedWeaponSkins, skin],
      customization: {
        ...progression.customization,
        [selectedClass]: { ...cust, weaponSkin: skin },
      },
    });
  };

  const unlockOrEquipEmote = (emote: EmoteId, cost: number) => {
    if (progression.unlockedEmotes.includes(emote)) {
      updateCust({ selectedEmote: emote });
      return;
    }
    if (progression.coins < cost) return;
    soundEngine.playPickup();
    onUpdateProgression({
      ...progression,
      coins: progression.coins - cost,
      unlockedEmotes: [...progression.unlockedEmotes, emote],
      customization: {
        ...progression.customization,
        [selectedClass]: { ...cust, selectedEmote: emote },
      },
    });
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 lg:gap-6 items-stretch">
      {/* Left: Class Selector + 3D Rotating Preview */}
      <div className="sm:col-span-6 lg:col-span-7 flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {ROBOT_CLASS_LIST.map((r) => (
            <button
              key={r.id}
              onClick={() => selectClass(r.id)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${
                selectedClass === r.id
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#131822] border border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              {r.name}
            </button>
          ))}
        </div>

        <div className="bg-[#131822] border border-slate-800 rounded-xl overflow-hidden flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-800">
            <div>
              <div className="font-display text-xl font-bold text-white">
                {cls.name} — {cls.role}
              </div>
              <div className="text-xs text-slate-400">Drag the robot to spin it around</div>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {EXPRESSION_MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setPreviewExpression(m.id);
                  }}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                    previewExpression === m.id
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[220px] sm:h-[260px] lg:h-[360px] bg-[#0E131D] relative">
            <RobotPreview3D
              classId={selectedClass}
              customization={cust}
              expression={previewExpression}
            />
          </div>

          <div className="p-4 sm:p-5 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center sm:text-left">
            <div className="space-y-1">
              <div className="text-xs text-slate-400">Health</div>
              <div className="font-mono-num text-base font-bold text-emerald-400">{cls.maxHp}</div>
              <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
                <div style={{ width: `${Math.min(100, Math.round((cls.maxHp / 400) * 100))}%` }} className="h-full bg-emerald-400" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-slate-400">Shield</div>
              <div className="font-mono-num text-base font-bold text-cyan-400">{cls.maxShield}</div>
              <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
                <div style={{ width: `${Math.min(100, Math.round((cls.maxShield / 150) * 100))}%` }} className="h-full bg-cyan-400" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-slate-400">Drive Speed</div>
              <div className="text-base font-bold text-amber-400">
                {cls.moveSpeed >= 13 ? 'Fast' : cls.moveSpeed >= 11 ? 'Medium' : 'Heavy'}
              </div>
              <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
                <div style={{ width: `${Math.min(100, Math.round((cls.moveSpeed / 14) * 100))}%` }} className="h-full bg-amber-400" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-slate-400">Boost Dashes</div>
              <div className="font-mono-num text-base font-bold text-white">{cls.dashCharges}</div>
              <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
                <div style={{ width: `${Math.min(100, cls.dashCharges * 50)}%` }} className="h-full bg-sky-400" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Clean Tabbed Customization */}
      <div className="sm:col-span-6 lg:col-span-5 bg-[#131822] border border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col gap-4">
        <div>
          <h3 className="font-display text-lg font-bold text-white">Customize {cls.name}</h3>
          <p className="text-xs text-slate-400 mt-1">{cls.description}</p>
        </div>

        {/* Clean 2-Tab Switcher */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-900 rounded-lg border border-slate-800">
          <button
            onClick={() => {
              soundEngine.playUiClick();
              setGarageTab('style');
            }}
            className={`py-2 px-3 rounded-md text-xs font-bold transition-colors ${
              garageTab === 'style'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Colors &amp; Glow
          </button>
          <button
            onClick={() => {
              soundEngine.playUiClick();
              setGarageTab('gear');
            }}
            className={`py-2 px-3 rounded-md text-xs font-bold transition-colors ${
              garageTab === 'gear'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Helmet &amp; Weapons
          </button>
        </div>

        {garageTab === 'style' ? (
          <div className="space-y-5">
            {/* Paint Color */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2">
                Paint Color
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(PAINT_FINISHES) as PaintFinish[]).map((p) => {
                  const info = PAINT_FINISHES[p];
                  const unlocked = progression.unlockedPaints.includes(p);
                  const active = cust.paint === p;
                  return (
                    <button
                      key={p}
                      onClick={() => unlockOrEquipPaint(p)}
                      className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-xs border ${
                        active
                          ? 'border-amber-500 bg-amber-500/15 text-white'
                          : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span
                          className="w-4 h-4 rounded-full border border-white/25 shrink-0"
                          style={{ backgroundColor: info.primary }}
                        />
                        <span className="truncate">{info.label}</span>
                      </span>
                      {!unlocked && (
                        <span className="font-mono-num text-amber-400 ml-1 shrink-0">
                          {info.cost}c
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Eye Color */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2.5">
                Eye Glow Color
              </label>
              <div className="flex flex-wrap gap-3">
                {EYE_COLORS.map((ec) => (
                  <button
                    key={ec.color}
                    title={ec.label}
                    onClick={() => updateCust({ eyeColor: ec.color })}
                    className={`w-9 h-9 rounded-full border-2 transition-transform ${
                      cust.eyeColor === ec.color
                        ? 'border-white scale-110'
                        : 'border-slate-700 hover:border-slate-500'
                    }`}
                    style={{ backgroundColor: ec.color }}
                  />
                ))}
              </div>
            </div>

            {/* Booster Flame Color */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2.5">
                Wheel &amp; Thruster Glow
              </label>
              <div className="flex flex-wrap gap-3">
                {BOOSTER_COLORS.map((bc) => (
                  <button
                    key={bc.color}
                    title={bc.label}
                    onClick={() => updateCust({ boosterColor: bc.color })}
                    className={`w-9 h-9 rounded-full border-2 transition-transform ${
                      cust.boosterColor === bc.color
                        ? 'border-white scale-110'
                        : 'border-slate-700 hover:border-slate-500'
                    }`}
                    style={{ backgroundColor: bc.color }}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Head Crest */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2">
                Helmet Style
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(CREST_LABELS) as CrestStyle[]).map((crest) => (
                  <button
                    key={crest}
                    onClick={() => updateCust({ crest })}
                    className={`px-3 py-2 rounded-lg text-xs font-medium text-left truncate border ${
                      cust.crest === crest
                        ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                        : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {CREST_LABELS[crest]}
                  </button>
                ))}
              </div>
            </div>

            {/* Weapon Skins & Emotes */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Weapon Look
                </label>
                <div className="space-y-1.5">
                  {(Object.keys(WEAPON_SKINS) as WeaponSkin[]).map((ws) => {
                    const info = WEAPON_SKINS[ws];
                    const unlocked = progression.unlockedWeaponSkins.includes(ws);
                    return (
                      <button
                        key={ws}
                        onClick={() => unlockOrEquipWeaponSkin(ws)}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded text-xs border ${
                          cust.weaponSkin === ws
                            ? 'border-cyan-400 bg-cyan-500/15 text-white'
                            : 'border-slate-800 bg-slate-900 text-slate-300'
                        }`}
                      >
                        <span className="truncate">{info.label}</span>
                        {!unlocked && (
                          <span className="font-mono-num text-amber-400">{info.cost}c</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Emote (Press F)
                </label>
                <div className="space-y-1.5">
                  {EMOTE_LIST.map((em) => {
                    const unlocked = progression.unlockedEmotes.includes(em.id);
                    return (
                      <button
                        key={em.id}
                        onClick={() => unlockOrEquipEmote(em.id, em.cost)}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded text-xs border ${
                          cust.selectedEmote === em.id
                            ? 'border-cyan-400 bg-cyan-500/15 text-white'
                            : 'border-slate-800 bg-slate-900 text-slate-300'
                        }`}
                      >
                        <span className="truncate">{em.label}</span>
                        {!unlocked && (
                          <span className="font-mono-num text-amber-400">{em.cost}c</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Weapons & Powers Guide */}
            <div className="space-y-2 text-xs border-t border-slate-800 pt-3">
              <div className="font-semibold text-slate-300">Robot Weapons &amp; Powers</div>
              <div className="flex justify-between">
                <span className="text-slate-400">Main Weapon (Fire)</span>
                <span className="font-semibold text-slate-100">{cls.primaryName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Power Shot (Right-Click / Power)</span>
                <span className="font-semibold text-slate-100">{cls.secondaryName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Special Skill (Key Q / Skill)</span>
                <span className="font-semibold text-cyan-300">
                  {cls.abilityName} ({cls.abilityDuration}s · {cls.abilityCooldown}s CD)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Super Power (Key E / Super)</span>
                <span className="font-semibold text-amber-400">{cls.ultimateName}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
