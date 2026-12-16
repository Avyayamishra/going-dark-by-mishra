import { useCallback, useEffect, useState } from 'react';
import {
  getSharedSoundEngine,
  readSoundPreference,
  writeSoundPreference,
  type SoundEffect,
} from '../utils/soundEngine';

export interface UseSoundReturn {
  soundEnabled: boolean;
  toggleSound: () => void;
  setSoundEnabled: (enabled: boolean) => void;
  playSound: (effect: SoundEffect) => void;
}

export function useSound(): UseSoundReturn {
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() =>
    readSoundPreference()
  );

  useEffect(() => {
    const engine = getSharedSoundEngine();
    engine.setEnabled(soundEnabled);
    writeSoundPreference(soundEnabled);
  }, [soundEnabled]);

  const setSoundEnabled = useCallback((next: boolean) => {
    const engine = getSharedSoundEngine();
    engine.setEnabled(next);
    writeSoundPreference(next);
    setSoundEnabledState(next);
    if (next) {
      engine.unlock();
      engine.play('queryRun');
    }
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabledState((prev) => {
      const next = !prev;
      const engine = getSharedSoundEngine();
      engine.setEnabled(next);
      writeSoundPreference(next);
      if (next) {
        engine.unlock();
        engine.play('queryRun');
      }
      return next;
    });
  }, []);

  const playSound = useCallback((effect: SoundEffect) => {
    getSharedSoundEngine().play(effect);
  }, []);

  return {
    soundEnabled,
    toggleSound,
    setSoundEnabled,
    playSound,
  };
}
