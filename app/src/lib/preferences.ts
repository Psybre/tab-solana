export type Locale = "en" | "es" | "fr";

export type ThemePreset = "aurora" | "light" | "sunset" | "mint" | "contrast";

export interface AppPreferences {
  locale: Locale;
  theme: ThemePreset;
  privacyMode: boolean;
  qrSunlightBoost: boolean;
  batterySaver: boolean;
  haptics: boolean;
}

export const DEFAULT_PREFERENCES: AppPreferences = {
  locale: "en",
  theme: "aurora",
  privacyMode: false,
  qrSunlightBoost: false,
  batterySaver: false,
  haptics: true,
};

export const PREFERENCES_STORAGE_KEY = "tab.preferences.v1";

const VALID_LOCALES = new Set<Locale>(["en", "es", "fr"]);
const VALID_THEMES = new Set<ThemePreset>([
  "aurora",
  "light",
  "sunset",
  "mint",
  "contrast",
]);

export function parsePreferences(raw: string | null): AppPreferences {
  if (!raw) return DEFAULT_PREFERENCES;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<keyof AppPreferences, unknown>>;
    if (!parsed || typeof parsed !== "object") return DEFAULT_PREFERENCES;
    return {
      locale: VALID_LOCALES.has(parsed.locale as Locale)
        ? (parsed.locale as Locale)
        : DEFAULT_PREFERENCES.locale,
      theme: VALID_THEMES.has(parsed.theme as ThemePreset)
        ? (parsed.theme as ThemePreset)
        : DEFAULT_PREFERENCES.theme,
      privacyMode:
        typeof parsed.privacyMode === "boolean"
          ? parsed.privacyMode
          : DEFAULT_PREFERENCES.privacyMode,
      qrSunlightBoost:
        typeof parsed.qrSunlightBoost === "boolean"
          ? parsed.qrSunlightBoost
          : DEFAULT_PREFERENCES.qrSunlightBoost,
      batterySaver:
        typeof parsed.batterySaver === "boolean"
          ? parsed.batterySaver
          : DEFAULT_PREFERENCES.batterySaver,
      haptics:
        typeof parsed.haptics === "boolean"
          ? parsed.haptics
          : DEFAULT_PREFERENCES.haptics,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function loadPreferences(): AppPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  try {
    return parsePreferences(window.localStorage.getItem(PREFERENCES_STORAGE_KEY));
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: AppPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / private-mode write errors.
  }
}

export function triggerHaptic(enabled: boolean, durationMs = 12): void {
  if (!enabled || typeof navigator === "undefined") return;
  if (typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(durationMs);
    } catch {
      // Some browsers disallow vibrate without gesture; ignore silently.
    }
  }
}
