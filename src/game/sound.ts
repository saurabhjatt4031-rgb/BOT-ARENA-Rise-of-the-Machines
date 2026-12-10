import { RobotClassId } from './types';

export type ShotSoundKind =
  | 'plasma'
  | 'heavy'
  | 'rail'
  | 'electric'
  | 'blade'
  | 'rivet'
  | 'turret'
  | 'freeze'
  | 'rocket'
  | 'starbolt'
  | 'slash';

export type AbilitySoundKind =
  | 'invisibility'
  | 'energy_shield'
  | 'speed_boost'
  | 'healing_aura'
  | 'emp'
  | 'shield'
  | 'heal'
  | 'teleport'
  | 'ult'
  | 'overdrive'
  | 'laser_lock'
  | 'turret_deploy'
  | 'trap_deploy'
  | 'concussion';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.45;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private playFilteredNoise(
    ctx: AudioContext,
    duration: number,
    filterType: BiquadFilterType,
    startFreq: number,
    endFreq: number,
    gainVal: number,
    q = 1.2,
    delay = 0
  ) {
    if (!this.masterGain) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  private playTone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    gainVal: number,
    delay = 0
  ) {
    if (!this.masterGain) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), now + duration);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  setVolume(vol: number, muted: boolean) {
    this.volume = Math.max(0, Math.min(1, vol));
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  playShot(kind: ShotSoundKind) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    if (kind === 'plasma') {
      // Scout Twin Pulse Blasters: snappy dual-harmonic pulse chirp
      this.playTone(ctx, 'sawtooth', 760, 180, 0.1, 0.14);
      this.playTone(ctx, 'triangle', 1520, 390, 0.065, 0.07);
      this.playFilteredNoise(ctx, 0.05, 'highpass', 1800, 900, 0.06, 1.0);
    } else if (kind === 'rocket') {
      // Scout Micro Rocket Burst: whistling tri-rocket launch
      this.playFilteredNoise(ctx, 0.24, 'bandpass', 1400, 480, 0.18, 2.0);
      this.playTone(ctx, 'sawtooth', 320, 880, 0.12, 0.12);
      this.playTone(ctx, 'triangle', 640, 260, 0.16, 0.1, 0.08);
    } else if (kind === 'heavy') {
      // Titan Heavy Plasma Cannons: deep cannon boom + pneumatic punch
      this.playTone(ctx, 'triangle', 240, 46, 0.24, 0.28);
      this.playTone(ctx, 'sawtooth', 140, 52, 0.18, 0.12);
      this.playFilteredNoise(ctx, 0.18, 'lowpass', 780, 110, 0.22, 1.4);
    } else if (kind === 'rail') {
      // Viper Rail Laser Rifle: magnetic snap + high-energy scream
      this.playFilteredNoise(ctx, 0.07, 'bandpass', 3400, 1200, 0.18, 2.5);
      this.playTone(ctx, 'sine', 1850, 260, 0.24, 0.22);
      this.playTone(ctx, 'triangle', 920, 140, 0.2, 0.11);
    } else if (kind === 'starbolt') {
      // Viper Piercing Starbolt: supercharged crystalline rail blast
      this.playFilteredNoise(ctx, 0.14, 'bandpass', 4200, 900, 0.22, 2.8);
      this.playTone(ctx, 'sawtooth', 2200, 310, 0.3, 0.2);
      this.playTone(ctx, 'sine', 1100, 160, 0.32, 0.18);
    } else if (kind === 'blade') {
      // Phantom Twin Blade Darts: razor metallic shing + phase chirp
      this.playFilteredNoise(ctx, 0.1, 'bandpass', 3600, 1500, 0.15, 4.2);
      this.playTone(ctx, 'triangle', 1240, 520, 0.09, 0.12);
      this.playTone(ctx, 'sine', 1860, 740, 0.07, 0.08);
    } else if (kind === 'slash') {
      // Phantom Shadow Ambush Slash: wide sweeping cleave whoosh
      this.playFilteredNoise(ctx, 0.24, 'bandpass', 2400, 340, 0.24, 2.6);
      this.playTone(ctx, 'sawtooth', 460, 110, 0.22, 0.16);
      this.playTone(ctx, 'sine', 1320, 420, 0.15, 0.1);
    } else if (kind === 'electric') {
      // Volt Arc Pulse Bolts: crackling stepped Tesla zap
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1040, now);
      osc.frequency.linearRampToValueAtTime(420, now + 0.04);
      osc.frequency.linearRampToValueAtTime(880, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.14);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.16);
      this.playFilteredNoise(ctx, 0.08, 'highpass', 2800, 1400, 0.1, 1.5);
    } else if (kind === 'rivet') {
      // Patch Rotary Rivet Blaster: crisp pneumatic mechanical thwack + metal click
      this.playTone(ctx, 'triangle', 460, 135, 0.085, 0.18);
      this.playTone(ctx, 'square', 1480, 620, 0.032, 0.07);
      this.playFilteredNoise(ctx, 0.045, 'bandpass', 1900, 800, 0.1, 2.0);
    } else if (kind === 'freeze') {
      // Freeze Core ammo: icy crystal chime
      this.playTone(ctx, 'sine', 1520, 960, 0.14, 0.15);
      this.playTone(ctx, 'triangle', 2280, 1420, 0.09, 0.09);
      this.playFilteredNoise(ctx, 0.1, 'highpass', 3600, 2200, 0.07, 1.8);
    } else {
      // Sentry Turret: compact rapid robotic bolt
      this.playTone(ctx, 'triangle', 620, 230, 0.075, 0.09);
      this.playTone(ctx, 'square', 920, 410, 0.04, 0.04);
    }
  }

  playHit(critical = false, kind?: ShotSoundKind) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (kind === 'electric') {
      this.playTone(ctx, 'square', critical ? 1320 : 940, 380, 0.075, 0.14);
      this.playFilteredNoise(ctx, 0.05, 'highpass', 2600, 1600, 0.08, 1.2);
    } else if (kind === 'blade' || kind === 'slash') {
      this.playTone(ctx, 'triangle', critical ? 1560 : 1120, 560, 0.08, 0.15);
    } else if (kind === 'heavy' || kind === 'concussion' as never) {
      this.playTone(ctx, 'triangle', critical ? 420 : 280, 90, 0.11, 0.2);
    } else {
      this.playTone(ctx, 'sine', critical ? 1280 : 880, 440, 0.065, 0.17);
    }
  }

  playExplosion() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.playFilteredNoise(ctx, 0.36, 'lowpass', 720, 75, 0.34, 1.1);
    this.playTone(ctx, 'triangle', 140, 34, 0.28, 0.22);
  }

  playDash(classId?: RobotClassId) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const base =
      classId === 'titan'
        ? 150
        : classId === 'shadow'
        ? 340
        : classId === 'medic'
        ? 260
        : 230;
    this.playTone(ctx, 'sine', base, base * 2.8, 0.16, 0.16);
    this.playFilteredNoise(ctx, 0.14, 'bandpass', 1100, 2400, 0.1, 1.6);
  }

  playAbility(kind: AbilitySoundKind) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (kind === 'speed_boost' || kind === 'overdrive') {
      // Blaze Speed Boost: roaring flame afterburner + rising turbo chime
      this.playTone(ctx, 'sawtooth', 260, 1140, 0.28, 0.18);
      this.playFilteredNoise(ctx, 0.28, 'bandpass', 850, 3400, 0.18, 1.8);
      this.playTone(ctx, 'sine', 660, 1320, 0.16, 0.12, 0.06);
    } else if (kind === 'energy_shield' || kind === 'shield') {
      // Titan Energy Shield: resonant blue barrier lock chord
      this.playTone(ctx, 'triangle', 150, 320, 0.3, 0.25);
      this.playTone(ctx, 'sine', 440, 660, 0.24, 0.15, 0.04);
      this.playTone(ctx, 'sine', 660, 880, 0.22, 0.12, 0.08);
    } else if (kind === 'concussion') {
      // Titan Concussion Blast: seismic shockwave cannon boom
      this.playTone(ctx, 'triangle', 190, 38, 0.32, 0.3);
      this.playFilteredNoise(ctx, 0.28, 'lowpass', 640, 80, 0.28, 1.3);
    } else if (kind === 'laser_lock') {
      this.playTone(ctx, 'sine', 780, 820, 0.06, 0.15, 0);
      this.playTone(ctx, 'sine', 1040, 1080, 0.06, 0.15, 0.06);
      this.playTone(ctx, 'triangle', 1560, 2100, 0.18, 0.18, 0.12);
    } else if (kind === 'invisibility' || kind === 'teleport') {
      // Shadow Invisibility: stealth phase cloak down-sweep + crystalline shimmer
      this.playTone(ctx, 'sine', 1120, 220, 0.26, 0.18);
      this.playTone(ctx, 'triangle', 320, 840, 0.22, 0.12, 0.05);
      this.playFilteredNoise(ctx, 0.26, 'bandpass', 2800, 620, 0.17, 3.4);
    } else if (kind === 'emp') {
      this.playTone(ctx, 'sawtooth', 520, 42, 0.34, 0.24);
      this.playTone(ctx, 'square', 880, 120, 0.18, 0.12);
      this.playFilteredNoise(ctx, 0.26, 'bandpass', 3200, 520, 0.2, 2.2);
    } else if (kind === 'trap_deploy') {
      this.playTone(ctx, 'square', 320, 720, 0.15, 0.11);
      this.playTone(ctx, 'sine', 640, 480, 0.14, 0.12, 0.06);
    } else if (kind === 'healing_aura' || kind === 'heal') {
      // Medic Healing Aura: uplifting 4-note emerald healing chime chord
      [440, 554.37, 659.25, 880].forEach((freq, i) => {
        this.playTone(ctx, 'sine', freq, freq * 1.02, 0.22, 0.14, i * 0.055);
      });
    } else if (kind === 'turret_deploy') {
      this.playTone(ctx, 'triangle', 240, 420, 0.12, 0.16, 0);
      this.playTone(ctx, 'square', 680, 520, 0.05, 0.08, 0.09);
      this.playTone(ctx, 'sine', 880, 1120, 0.09, 0.12, 0.13);
    } else {
      this.playTone(ctx, 'sawtooth', 220, 880, 0.36, 0.22);
    }
  }

  playUltimate(classId: RobotClassId) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (classId === 'blaze') {
      this.playFilteredNoise(ctx, 0.36, 'bandpass', 700, 3200, 0.22, 1.6);
      this.playTone(ctx, 'sawtooth', 330, 990, 0.28, 0.18);
      [523.25, 783.99, 1046.5].forEach((f, idx) => {
        this.playTone(ctx, 'triangle', f, f * 1.03, 0.18, 0.14, idx * 0.08);
      });
    } else if (classId === 'titan') {
      this.playFilteredNoise(ctx, 0.48, 'lowpass', 620, 65, 0.34, 1.2);
      this.playTone(ctx, 'sawtooth', 165, 42, 0.45, 0.26);
      this.playTone(ctx, 'triangle', 220, 110, 0.38, 0.2, 0.05);
    } else if (classId === 'shadow') {
      this.playTone(ctx, 'sawtooth', 880, 210, 0.2, 0.18);
      this.playTone(ctx, 'triangle', 280, 1360, 0.28, 0.18, 0.12);
      this.playFilteredNoise(ctx, 0.34, 'bandpass', 3200, 600, 0.2, 3.0);
    } else {
      this.playTone(ctx, 'sawtooth', 196, 294, 0.38, 0.18);
      this.playTone(ctx, 'triangle', 293.66, 440, 0.38, 0.18, 0.04);
      this.playTone(ctx, 'sine', 587.33, 880, 0.26, 0.15, 0.16);
    }
  }

  playPickup() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.playTone(ctx, 'sine', 587, 740, 0.09, 0.16, 0);
    this.playTone(ctx, 'sine', 880, 1175, 0.12, 0.16, 0.07);
  }

  playUiClick() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.playTone(ctx, 'sine', 640, 420, 0.045, 0.09);
  }

  playCountdownTick(finalSecond = false) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const freq = finalSecond ? 1046.5 : 740;
    this.playTone(ctx, 'triangle', freq, freq * 1.02, 0.14, 0.22);
    this.playTone(ctx, 'sine', freq * 0.5, freq * 0.5, 0.12, 0.1);
  }

  playBattleStart() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    // Arena barrier drop slam + rising tactical battle horn chord
    this.playFilteredNoise(ctx, 0.34, 'lowpass', 780, 90, 0.28, 1.2);
    this.playTone(ctx, 'sawtooth', 261.63, 523.25, 0.28, 0.16, 0);
    this.playTone(ctx, 'triangle', 392.0, 783.99, 0.34, 0.18, 0.04);
    this.playTone(ctx, 'sine', 523.25, 1046.5, 0.38, 0.2, 0.08);
  }

  playReload() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    // Magazine release click + chamber slide rack
    this.playTone(ctx, 'triangle', 520, 260, 0.06, 0.15, 0);
    this.playTone(ctx, 'square', 840, 1280, 0.05, 0.1, 0.18);
    this.playTone(ctx, 'sine', 960, 1480, 0.07, 0.12, 0.32);
  }

  playHeadshot() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    // Crisp metallic helmet crunch + high critical ping
    this.playFilteredNoise(ctx, 0.08, 'bandpass', 3200, 1200, 0.2, 2.5, 0);
    this.playTone(ctx, 'sine', 1640, 2240, 0.12, 0.22, 0);
    this.playTone(ctx, 'triangle', 1120, 880, 0.09, 0.14, 0.04);
  }

  playFootstep(sprinting: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const vol = sprinting ? 0.075 : 0.042;
    this.playFilteredNoise(ctx, 0.045, 'lowpass', 420, 110, vol, 1.0);
    this.playTone(ctx, 'triangle', sprinting ? 145 : 115, 58, 0.045, vol * 0.9);
  }

  playGrenadeThrow() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.playFilteredNoise(ctx, 0.14, 'bandpass', 900, 2200, 0.14, 1.6);
    this.playTone(ctx, 'sine', 340, 560, 0.1, 0.1);
  }

  playGrenadeBounce() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.playTone(ctx, 'triangle', 460, 210, 0.05, 0.11);
  }

  playUrgencyPulse() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.playTone(ctx, 'sine', 165, 92, 0.18, 0.18, 0);
    this.playTone(ctx, 'sine', 165, 88, 0.18, 0.15, 0.22);
  }

  playMatchEnd(victory: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const notes = victory ? [523.25, 659.25, 783.99, 1046.5] : [392, 349.23, 311.13, 261.63];
    notes.forEach((freq, idx) => {
      this.playTone(ctx, 'triangle', freq, freq * 0.99, 0.24, 0.18, idx * 0.11);
    });
  }
}

export const soundEngine = new SoundEngine();
