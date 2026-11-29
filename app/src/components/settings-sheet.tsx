"use client";

import { useEffect, useRef, useState } from "react";
import { LOCALE_LABELS } from "@/lib/i18n";
import type { Locale, ThemePreset } from "@/lib/preferences";
import { PROGRAM_ID } from "@/lib/config";
import { usePreferences } from "./preferences-provider";

const LOCALES: Locale[] = ["en", "es", "fr"];

const THEME_SWATCHES: { id: ThemePreset; gradient: string; ring: string }[] = [
  {
    id: "aurora",
    gradient: "linear-gradient(110deg, #9945FF 0%, #03E1FF 52%, #14F195 100%)",
    ring: "border-[#14F195]/70",
  },
  {
    id: "light",
    gradient: "linear-gradient(110deg, #F8FAFC 0%, #E2E8F0 52%, #7C3AED 100%)",
    ring: "border-[#7C3AED]/70",
  },
  {
    id: "sunset",
    gradient: "linear-gradient(110deg, #FF4D6D 0%, #FF9E00 55%, #FFD166 100%)",
    ring: "border-[#FF9E00]/75",
  },
  {
    id: "mint",
    gradient: "linear-gradient(110deg, #00BBF9 0%, #00F5D4 55%, #14F195 100%)",
    ring: "border-[#00F5D4]/75",
  },
  {
    id: "contrast",
    gradient: "linear-gradient(110deg, #000000 0%, #14F195 50%, #FFFFFF 100%)",
    ring: "border-white/85",
  },
];

interface ToggleRowProps {
  title: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
  testId: string;
}

function ToggleRow({
  title,
  description,
  checked,
  onToggle,
  testId,
}: ToggleRowProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-testid={testId}
      onClick={onToggle}
      className="flex w-full items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-3 text-left transition-colors hover:border-white/20 hover:bg-white/[0.06]"
    >
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-medium text-white">{title}</span>
        <span className="text-xs leading-relaxed text-white/55">
          {description}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
          checked
            ? "border-[#14F195]/60 bg-[#14F195]/25"
            : "border-white/15 bg-white/10"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full transition-transform ${
            checked
              ? "translate-x-5.5 bg-[#14F195]"
              : "translate-x-1 bg-white/60"
          }`}
        />
      </span>
    </button>
  );
}

export function SettingsSheet() {
  const { prefs, t, updatePrefs, resetPrefs, haptic } = usePreferences();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [copiedProgram, setCopiedProgram] = useState(false);
  const [cacheState, setCacheState] = useState<"idle" | "done">("idle");
  const [swReady, setSwReady] = useState(false);
  const [online, setOnline] = useState(true);

  const openModal = () => {
    haptic(10);
    setOnline(typeof navigator === "undefined" ? true : navigator.onLine);
    setSwReady(
      typeof navigator !== "undefined" &&
        "serviceWorker" in navigator &&
        Boolean(navigator.serviceWorker.controller),
    );
    setOpen(true);
    dialogRef.current?.showModal();
  };

  const closeModal = () => {
    setOpen(false);
    dialogRef.current?.close();
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => setOpen(false);
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  const handleWarmCache = async () => {
    haptic(14);
    try {
      await Promise.allSettled([
        fetch("/attendee", { cache: "reload" }),
        fetch("/stall", { cache: "reload" }),
        fetch("/dashboard", { cache: "reload" }),
      ]);
      setCacheState("done");
      setTimeout(() => setCacheState("idle"), 2800);
    } catch {
      setCacheState("idle");
    }
  };

  const handleCopyProgram = async () => {
    haptic(10);
    try {
      await navigator.clipboard.writeText(PROGRAM_ID.toBase58());
      setCopiedProgram(true);
      setTimeout(() => setCopiedProgram(false), 2000);
    } catch {
      // Clipboard unavailable.
    }
  };

  const hasFestivalBoost =
    prefs.privacyMode || prefs.qrSunlightBoost || prefs.batterySaver;

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        aria-label={t.settings.buttonLabel}
        title={t.settings.buttonLabel}
        data-testid="open-settings"
        className="relative flex h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-white/85 backdrop-blur-md transition-colors hover:border-white/30 hover:bg-white/[0.11] hover:text-white"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <path
            d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"
            stroke="currentColor"
            strokeWidth="1.75"
          />
          <path
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="hidden font-mono text-[11px] uppercase sm:inline">
          {LOCALE_LABELS[prefs.locale].code}
        </span>
        {hasFestivalBoost && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-[#050508] bg-[#14F195]"
          />
        )}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="tab-settings-title"
        onClick={(event) => {
          if (event.target === dialogRef.current) closeModal();
        }}
        className="tab-settings-dialog m-auto w-[min(94vw,480px)] max-h-[88dvh] overflow-y-auto rounded-3xl border border-white/15 bg-[#0a0c14]/95 p-0 text-white shadow-[0_28px_80px_rgba(0,0,0,0.85)] backdrop:bg-black/70 backdrop:backdrop-blur-sm"
      >
        {open && (
          <div className="flex flex-col gap-5 p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-0.5">
                <h2
                  id="tab-settings-title"
                  className="text-lg font-semibold tracking-tight text-white"
                >
                  {t.settings.title}
                </h2>
                <p className="text-xs text-white/55">{t.settings.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label={t.settings.close}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-sm text-white/75 hover:bg-white/[0.14] hover:text-white"
              >
                ✕
              </button>
            </div>

            {/* Language Selector */}
            <section className="flex flex-col gap-2.5">
              <h3 className="font-mono text-[11px] font-medium uppercase tracking-wider text-white/50">
                {t.settings.languageSection}
              </h3>
              <div className="grid grid-cols-3 gap-2">
                {LOCALES.map((locale) => {
                  const active = prefs.locale === locale;
                  const meta = LOCALE_LABELS[locale];
                  return (
                    <button
                      key={locale}
                      type="button"
                      data-testid={`locale-${locale}`}
                      aria-pressed={active}
                      onClick={() => updatePrefs({ locale })}
                      className={`flex flex-col items-center justify-center gap-0.5 rounded-2xl border px-3 py-2.5 text-center transition-all ${
                        active
                          ? "border-[#14F195]/60 bg-[#14F195]/15 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]"
                          : "border-white/10 bg-white/[0.03] text-white/70 hover:border-white/25 hover:text-white"
                      }`}
                    >
                      <span className="font-mono text-xs font-bold">
                        {meta.code}
                      </span>
                      <span className="text-xs">{meta.native}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Theme Selector */}
            <section className="flex flex-col gap-2.5">
              <h3 className="font-mono text-[11px] font-medium uppercase tracking-wider text-white/50">
                {t.settings.themeSection}
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                {THEME_SWATCHES.map(({ id, gradient, ring }) => {
                  const active = prefs.theme === id;
                  const label = t.settings.themes[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      data-testid={`theme-${id}`}
                      aria-pressed={active}
                      onClick={() => updatePrefs({ theme: id })}
                      className={`flex flex-col gap-2 rounded-2xl border p-3 text-left transition-all ${
                        active
                          ? `${ring} bg-white/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]`
                          : "border-white/10 bg-white/[0.03] hover:border-white/25"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-3.5 w-full rounded-full"
                        style={{ background: gradient }}
                      />
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">
                          {label.name}
                        </span>
                        <span className="rounded-full bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white/70">
                          {label.tag}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Innovative Festival Tools */}
            <section className="flex flex-col gap-2.5">
              <h3 className="font-mono text-[11px] font-medium uppercase tracking-wider text-white/50">
                {t.settings.festivalSection}
              </h3>
              <div className="flex flex-col gap-2">
                <ToggleRow
                  testId="toggle-privacy"
                  title={t.settings.privacyTitle}
                  description={t.settings.privacyDesc}
                  checked={prefs.privacyMode}
                  onToggle={() =>
                    updatePrefs({ privacyMode: !prefs.privacyMode })
                  }
                />
                <ToggleRow
                  testId="toggle-sunlight"
                  title={t.settings.sunlightTitle}
                  description={t.settings.sunlightDesc}
                  checked={prefs.qrSunlightBoost}
                  onToggle={() =>
                    updatePrefs({ qrSunlightBoost: !prefs.qrSunlightBoost })
                  }
                />
                <ToggleRow
                  testId="toggle-battery"
                  title={t.settings.batteryTitle}
                  description={t.settings.batteryDesc}
                  checked={prefs.batterySaver}
                  onToggle={() =>
                    updatePrefs({ batterySaver: !prefs.batterySaver })
                  }
                />
                <ToggleRow
                  testId="toggle-haptics"
                  title={t.settings.hapticsTitle}
                  description={t.settings.hapticsDesc}
                  checked={prefs.haptics}
                  onToggle={() => updatePrefs({ haptics: !prefs.haptics })}
                />
              </div>
            </section>

            {/* Offline & Chain Diagnostics */}
            <section className="flex flex-col gap-2.5 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-mono text-[11px] font-medium uppercase tracking-wider text-white/50">
                  {t.settings.networkSection}
                </h3>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${
                    online
                      ? "bg-[#14F195]/15 text-[#14F195]"
                      : "bg-amber-400/20 text-amber-200"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      online ? "bg-[#14F195]" : "bg-amber-300"
                    }`}
                  />
                  {online ? t.settings.statusOnline : t.settings.statusOffline}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/65">
                <span>{swReady ? t.settings.swReady : t.settings.swStandby}</span>
                <button
                  type="button"
                  onClick={handleWarmCache}
                  className="rounded-lg border border-white/15 bg-white/[0.07] px-2.5 py-1 text-xs font-medium text-white hover:bg-white/[0.14]"
                >
                  {cacheState === "done"
                    ? t.settings.warmCacheDone
                    : t.settings.warmCacheBtn}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-xs">
                <span className="truncate font-mono text-[11px] text-white/55">
                  {t.settings.programIdLabel}: {PROGRAM_ID.toBase58().slice(0, 8)}…
                  {PROGRAM_ID.toBase58().slice(-6)}
                </span>
                <button
                  type="button"
                  onClick={handleCopyProgram}
                  className="shrink-0 rounded-lg border border-white/15 bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] text-white/80 hover:text-white"
                >
                  {copiedProgram ? t.settings.copied : t.settings.copy}
                </button>
              </div>
            </section>

            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={resetPrefs}
                className="text-xs text-white/45 underline-offset-4 hover:text-white/80 hover:underline"
              >
                {t.settings.resetDefaults}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
