import {
  buildStorageKey,
  readStorageRaw,
  writeStorage,
  type StorageBackend,
} from '../store/storage';

export type SoundEffect =
  | 'queryRun'
  | 'evidencePin'
  | 'stageUnlock'
  | 'caseSolved'
  | 'error';

export const SOUND_STORAGE_KEY = buildStorageKey('sound-enabled');

export function readSoundPreference(backend?: StorageBackend): boolean {
  const raw = readStorageRaw(SOUND_STORAGE_KEY, backend);
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return false;
}

export function writeSoundPreference(
  enabled: boolean,
  backend?: StorageBackend
): boolean {
  return writeStorage(SOUND_STORAGE_KEY, enabled ? 'true' : 'false', backend);
}

interface AudioContextLike {
  readonly state: string;
  readonly currentTime: number;
  readonly destination: AudioNode;
  resume(): Promise<void>;
  close?(): Promise<void>;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
  createBiquadFilter?(): BiquadFilterNode;
}

type AudioContextConstructor = new () => AudioContextLike;

function resolveAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * Zero-dependency Web Audio API synthesizer for ultra-quiet, low-fatigue
 * tactile micro-sounds. Lazily initializes AudioContext on first user gesture
 * and safely no-ops whenever Web Audio is unavailable or muted.
 */
export class SoundEngine {
  private ctx: AudioContextLike | null = null;
  private enabled = false;
  private readonly ctorOverride?: AudioContextConstructor | null;

  constructor(options?: {
    enabled?: boolean;
    audioContextCtor?: AudioContextConstructor | null;
  }) {
    this.enabled = Boolean(options?.enabled);
    this.ctorOverride =
      options && 'audioContextCtor' in options
        ? options.audioContextCtor
        : undefined;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(next: boolean): void {
    this.enabled = Boolean(next);
  }

  private getContext(): AudioContextLike | null {
    if (!this.enabled) return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {
          // Ignore autoplay resume rejections
        });
      }
      return this.ctx;
    }

    const Ctor =
      this.ctorOverride !== undefined
        ? this.ctorOverride
        : resolveAudioContextConstructor();
    if (!Ctor) return null;

    try {
      this.ctx = new Ctor();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {
          // Ignore autoplay resume rejections
        });
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /**
   * Unlocks the Web Audio context from a direct user gesture when sound is enabled.
   */
  unlock(): boolean {
    return this.getContext() !== null;
  }

  play(effect: SoundEffect): boolean {
    if (!this.enabled) return false;
    const ctx = this.getContext();
    if (!ctx) return false;

    try {
      const now = ctx.currentTime;
      switch (effect) {
        case 'queryRun':
          this.playQueryRun(ctx, now);
          return true;
        case 'evidencePin':
          this.playEvidencePin(ctx, now);
          return true;
        case 'stageUnlock':
          this.playStageUnlock(ctx, now);
          return true;
        case 'caseSolved':
          this.playCaseSolved(ctx, now);
          return true;
        case 'error':
          this.playError(ctx, now);
          return true;
      }
    } catch {
      return false;
    }
  }

  dispose(): void {
    if (this.ctx && typeof this.ctx.close === 'function') {
      void this.ctx.close().catch(() => {
        // Ignore close errors
      });
    }
    this.ctx = null;
  }

  private playTone(
    ctx: AudioContextLike,
    options: {
      type: OscillatorType;
      startFreq: number;
      endFreq?: number;
      startTime: number;
      duration: number;
      peakGain: number;
      attack?: number;
    }
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const attack = options.attack ?? 0.005;
    const endTime = options.startTime + options.duration;

    osc.type = options.type;
    osc.frequency.setValueAtTime(options.startFreq, options.startTime);
    if (
      options.endFreq !== undefined &&
      options.endFreq !== options.startFreq
    ) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, options.endFreq),
        endTime
      );
    }

    gain.gain.setValueAtTime(0.0001, options.startTime);
    gain.gain.linearRampToValueAtTime(
      options.peakGain,
      options.startTime + attack
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(options.startTime);
    osc.stop(endTime + 0.01);
  }

  /** Soft, crisp low-frequency key click (~40ms) */
  private playQueryRun(ctx: AudioContextLike, now: number): void {
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 210,
      endFreq: 92,
      startTime: now,
      duration: 0.04,
      peakGain: 0.045,
      attack: 0.004,
    });
  }

  /** Subtle muted paper/pin tap (~50ms) */
  private playEvidencePin(ctx: AudioContextLike, now: number): void {
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 340,
      endFreq: 165,
      startTime: now,
      duration: 0.05,
      peakGain: 0.04,
      attack: 0.004,
    });
  }

  /** Quiet two-note noir amber chime on mid-case archive decrypt */
  private playStageUnlock(ctx: AudioContextLike, now: number): void {
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 293.66, // D4
      startTime: now,
      duration: 0.16,
      peakGain: 0.04,
      attack: 0.01,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 440, // A4
      startTime: now + 0.09,
      duration: 0.24,
      peakGain: 0.042,
      attack: 0.012,
    });
  }

  /** Calm, restrained resonant chord on CaseDebriefModal open */
  private playCaseSolved(ctx: AudioContextLike, now: number): void {
    const notes = [293.66, 440.0, 554.37, 659.25]; // D major 9th / open noir resolution
    notes.forEach((freq, idx) => {
      this.playTone(ctx, {
        type: 'sine',
        startFreq: freq,
        startTime: now + idx * 0.045,
        duration: 0.58 - idx * 0.04,
        peakGain: 0.028,
        attack: 0.025,
      });
    });
  }

  /** Soft, muted low thud on SQL error or failed accusation */
  private playError(ctx: AudioContextLike, now: number): void {
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 132,
      endFreq: 64,
      startTime: now,
      duration: 0.095,
      peakGain: 0.048,
      attack: 0.006,
    });
  }
}

let sharedEngine: SoundEngine | null = null;

export function getSharedSoundEngine(): SoundEngine {
  if (!sharedEngine) {
    sharedEngine = new SoundEngine({ enabled: readSoundPreference() });
  }
  return sharedEngine;
}
