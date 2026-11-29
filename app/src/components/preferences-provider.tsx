"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { getDictionary, type Dictionary } from "@/lib/i18n";
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  PREFERENCES_STORAGE_KEY,
  savePreferences,
  triggerHaptic,
  type AppPreferences,
} from "@/lib/preferences";

let cachedPrefs: AppPreferences | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function getClientSnapshot(): AppPreferences {
  if (!cachedPrefs) {
    cachedPrefs = loadPreferences();
  }
  return cachedPrefs;
}

function getServerSnapshot(): AppPreferences {
  return DEFAULT_PREFERENCES;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === PREFERENCES_STORAGE_KEY) {
      cachedPrefs = loadPreferences();
      notify();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function writeSnapshot(next: AppPreferences) {
  cachedPrefs = next;
  savePreferences(next);
  notify();
}

interface PreferencesContextValue {
  prefs: AppPreferences;
  t: Dictionary;
  updatePrefs: (patch: Partial<AppPreferences>) => void;
  resetPrefs: () => void;
  haptic: (durationMs?: number) => void;
}

const PreferencesContext = createContext<PreferencesContextValue>({
  prefs: DEFAULT_PREFERENCES,
  t: getDictionary(DEFAULT_PREFERENCES.locale),
  updatePrefs: () => {},
  resetPrefs: () => {},
  haptic: () => {},
});

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const prefs = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = prefs.theme;
    root.dataset.battery = prefs.batterySaver ? "true" : "false";
    root.lang = prefs.locale;
  }, [prefs.theme, prefs.batterySaver, prefs.locale]);

  const updatePrefs = useCallback((patch: Partial<AppPreferences>) => {
    const current = getClientSnapshot();
    const next = { ...current, ...patch };
    triggerHaptic(next.haptics);
    writeSnapshot(next);
  }, []);

  const resetPrefs = useCallback(() => {
    triggerHaptic(DEFAULT_PREFERENCES.haptics, 18);
    writeSnapshot(DEFAULT_PREFERENCES);
  }, []);

  const haptic = useCallback(
    (durationMs = 12) => {
      triggerHaptic(prefs.haptics, durationMs);
    },
    [prefs.haptics],
  );

  return (
    <PreferencesContext.Provider
      value={{
        prefs,
        t: getDictionary(prefs.locale),
        updatePrefs,
        resetPrefs,
        haptic,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  return useContext(PreferencesContext);
}

export function useT(): Dictionary {
  return useContext(PreferencesContext).t;
}
