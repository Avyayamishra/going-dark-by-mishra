import { describe, expect, it } from 'vitest';
import type { StorageBackend } from '../store/storage';
import { campaignStorageKey, caseHistoryKey } from '../store/storage';
import {
  getReturningPlayerSummary,
  shouldBypassLanding,
} from './landingRouting';
import {
  SOUND_STORAGE_KEY,
  SoundEngine,
  readSoundPreference,
  writeSoundPreference,
  type SoundEffect,
} from './soundEngine';

function createMemoryStorage(): StorageBackend {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    get length() {
      return map.size;
    },
    key: (index) => Array.from(map.keys())[index] ?? null,
  };
}

function createMockAudioContextClass() {
  let instances = 0;
  let oscillatorsStarted = 0;
  let resumedCalls = 0;
  let closedCalls = 0;

  class MockAudioContext {
    state = 'suspended';
    currentTime = 1.25;
    destination = {} as AudioNode;

    constructor() {
      instances += 1;
    }

    async resume(): Promise<void> {
      resumedCalls += 1;
      this.state = 'running';
    }

    async close(): Promise<void> {
      closedCalls += 1;
      this.state = 'closed';
    }

    createOscillator(): OscillatorNode {
      return {
        type: 'sine',
        frequency: {
          setValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {},
        },
        connect: () => {},
        start: () => {
          oscillatorsStarted += 1;
        },
        stop: () => {},
      } as unknown as OscillatorNode;
    }

    createGain(): GainNode {
      return {
        gain: {
          setValueAtTime: () => {},
          linearRampToValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {},
        },
        connect: () => {},
      } as unknown as GainNode;
    }
  }

  return {
    MockAudioContext,
    getStats: () => ({
      instances,
      oscillatorsStarted,
      resumedCalls,
      closedCalls,
    }),
  };
}

describe('soundEngine', () => {
  it('defaults mute preference to false and persists changes in versioned localStorage', () => {
    const store = createMemoryStorage();
    expect(SOUND_STORAGE_KEY).toBe('going-dark:v1:sound-enabled');
    expect(readSoundPreference(store)).toBe(false);

    expect(writeSoundPreference(true, store)).toBe(true);
    expect(store.getItem('going-dark:v1:sound-enabled')).toBe('true');
    expect(readSoundPreference(store)).toBe(true);

    expect(writeSoundPreference(false, store)).toBe(true);
    expect(readSoundPreference(store)).toBe(false);
  });

  it('safely handles malformed persisted sound values', () => {
    const store = createMemoryStorage();
    store.setItem(SOUND_STORAGE_KEY, 'corrupt-value');
    expect(readSoundPreference(store)).toBe(false);
  });

  it('safely no-ops when AudioContext is unavailable', () => {
    const engine = new SoundEngine({ enabled: true, audioContextCtor: null });
    expect(engine.unlock()).toBe(false);
    expect(engine.play('queryRun')).toBe(false);
    expect(engine.play('evidencePin')).toBe(false);
    expect(engine.play('stageUnlock')).toBe(false);
    expect(engine.play('caseSolved')).toBe(false);
    expect(engine.play('error')).toBe(false);
  });

  it('never creates an AudioContext while muted, and lazily synthesizes all 5 effects when enabled', () => {
    const { MockAudioContext, getStats } = createMockAudioContextClass();
    const engine = new SoundEngine({
      enabled: false,
      audioContextCtor: MockAudioContext,
    });

    expect(engine.play('queryRun')).toBe(false);
    expect(getStats().instances).toBe(0);

    engine.setEnabled(true);
    const effects: SoundEffect[] = [
      'queryRun',
      'evidencePin',
      'stageUnlock',
      'caseSolved',
      'error',
    ];
    for (const effect of effects) {
      expect(engine.play(effect)).toBe(true);
    }

    const stats = getStats();
    expect(stats.instances).toBe(1);
    expect(stats.resumedCalls).toBe(1);
    // 1 (queryRun) + 1 (evidencePin) + 2 (stageUnlock) + 4 (caseSolved) + 1 (error) = 9
    expect(stats.oscillatorsStarted).toBe(9);

    engine.dispose();
    expect(getStats().closedCalls).toBe(1);
  });
});

describe('landingRouting', () => {
  it('shows Landing Page on clean root visit and bypasses for #case= / #/play/ / ?autostart=1', () => {
    expect(shouldBypassLanding('', '')).toBe(false);
    expect(shouldBypassLanding('#section', '')).toBe(false);
    expect(shouldBypassLanding('#case=eJzT0wMA', '')).toBe(true);
    expect(shouldBypassLanding('#/play/eJzT0wMA', '')).toBe(true);
    expect(shouldBypassLanding('', '?autostart=1')).toBe(true);
    expect(shouldBypassLanding('', '?autostart=0')).toBe(false);
  });

  it('returns "Start Investigation" for a brand-new visitor with empty storage', () => {
    const store = createMemoryStorage();
    const summary = getReturningPlayerSummary(store);
    expect(summary.isReturning).toBe(false);
    expect(summary.ctaLabel).toBe('Start Investigation');
    expect(summary.solvedCount).toBe(0);
  });

  it('returns "Continue Case 0X" when returning player progress exists in localStorage', () => {
    const store = createMemoryStorage();
    store.setItem(
      campaignStorageKey(),
      JSON.stringify({
        activeCaseId: 'case-02-dead-drop',
        unlockedCaseIds: ['case-01-vanishing', 'case-02-dead-drop'],
        solvedCaseIds: ['case-01-vanishing'],
        unlockedStageIds: {},
        readDispatchIds: {},
        unseenTableNames: {},
        bestScoresByCaseId: { 'case-01-vanishing': 1000 },
      })
    );

    const summary = getReturningPlayerSummary(store);
    expect(summary.isReturning).toBe(true);
    expect(summary.activeCaseId).toBe('case-02-dead-drop');
    expect(summary.ctaLabel).toBe('Continue Case 02');
    expect(summary.solvedCount).toBe(1);
  });

  it('detects returning Case 01 player when query history exists without solved cases', () => {
    const store = createMemoryStorage();
    store.setItem(
      caseHistoryKey('case-01-vanishing'),
      JSON.stringify([{ id: 'q1', sql: 'SELECT 1;', status: 'success' }])
    );

    const summary = getReturningPlayerSummary(store);
    expect(summary.isReturning).toBe(true);
    expect(summary.ctaLabel).toBe('Continue Case 01');
  });

  it('formats CTA as "Continue Daily Case" when active case is a daily micro-case', () => {
    const store = createMemoryStorage();
    store.setItem(
      campaignStorageKey(),
      JSON.stringify({
        activeCaseId: 'daily-2026-12-15',
        unlockedCaseIds: ['case-01-vanishing'],
        solvedCaseIds: [],
        unlockedStageIds: {},
        readDispatchIds: {},
        unseenTableNames: {},
        bestScoresByCaseId: {},
      })
    );

    const summary = getReturningPlayerSummary(store);
    expect(summary.isReturning).toBe(true);
    expect(summary.ctaLabel).toBe('Continue Daily Case');
  });
});
