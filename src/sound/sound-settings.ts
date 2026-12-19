// The player's sound choices. Kept under their own key, apart from the shop, so starting a
// new shop or a new save version does not reset them.
export interface SoundSettings {
  /** Master switch: off silences everything. */
  sound: boolean;
  effects: boolean;
  music: boolean;
  /** 0 to 100. */
  volume: number;
}

export const defaultSoundSettings: SoundSettings = { sound: true, effects: true, music: true, volume: 70 };
export const soundSettingsKey = 'kerf-sound';

/** Reads saved settings, falling back to the default for anything missing or malformed. */
export function parseSoundSettings(saved: string | null): SoundSettings {
  let stored: Partial<Record<keyof SoundSettings, unknown>> = {};
  try {
    const parsed: unknown = saved ? JSON.parse(saved) : null;
    if (parsed && typeof parsed === 'object') stored = parsed;
  } catch {
    // Not JSON: use the defaults.
  }
  const flag = (key: 'sound' | 'effects' | 'music') => (typeof stored[key] === 'boolean' ? stored[key] : defaultSoundSettings[key]);
  const volume = typeof stored.volume === 'number' && Number.isFinite(stored.volume) ? stored.volume : defaultSoundSettings.volume;
  return { sound: flag('sound'), effects: flag('effects'), music: flag('music'), volume: Math.max(0, Math.min(100, Math.round(volume))) };
}

export function loadSoundSettings(): SoundSettings {
  try {
    return parseSoundSettings(localStorage.getItem(soundSettingsKey));
  } catch {
    return { ...defaultSoundSettings };
  }
}

export function saveSoundSettings(settings: SoundSettings): void {
  try {
    localStorage.setItem(soundSettingsKey, JSON.stringify(settings));
  } catch {
    // Private browsing: the choice lasts until the page closes.
  }
}

/** Loudness for a volume setting. Curved, because the ear hears loudness in ratios: 70 is about two thirds. */
export function gainForVolume(volume: number): number {
  return Math.pow(Math.max(0, Math.min(100, volume)) / 100, 1.2);
}
