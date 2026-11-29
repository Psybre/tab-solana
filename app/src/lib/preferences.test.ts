import { describe, expect, it } from "vitest";
import { DICTIONARIES, getDictionary } from "./i18n";
import { DEFAULT_PREFERENCES, parsePreferences } from "./preferences";

describe("parsePreferences", () => {
  it("returns defaults when input is null or invalid JSON", () => {
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences("not-json")).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences("42")).toEqual(DEFAULT_PREFERENCES);
  });

  it("parses valid preferences and ignores unknown locale/theme values", () => {
    const valid = parsePreferences(
      JSON.stringify({
        locale: "es",
        theme: "sunset",
        privacyMode: true,
        qrSunlightBoost: true,
        batterySaver: true,
        haptics: false,
      }),
    );
    expect(valid).toEqual({
      locale: "es",
      theme: "sunset",
      privacyMode: true,
      qrSunlightBoost: true,
      batterySaver: true,
      haptics: false,
    });

    const invalid = parsePreferences(
      JSON.stringify({
        locale: "de",
        theme: "neon-invalid",
        privacyMode: "yes",
      }),
    );
    expect(invalid).toEqual(DEFAULT_PREFERENCES);
  });
});

describe("i18n dictionaries", () => {
  it("provides complete EN, ES, and FR translations", () => {
    for (const locale of ["en", "es", "fr"] as const) {
      const dict = getDictionary(locale);
      expect(dict).toBe(DICTIONARIES[locale]);
      expect(dict.home.title.length).toBeGreaterThan(5);
      expect(dict.settings.title.length).toBeGreaterThan(3);
      expect(dict.settings.themes.aurora.name.length).toBeGreaterThan(2);
      expect(dict.settings.themes.light.name.length).toBeGreaterThan(2);
      expect(dict.settings.themes.sunset.name.length).toBeGreaterThan(2);
      expect(dict.settings.themes.mint.name.length).toBeGreaterThan(2);
      expect(dict.settings.themes.contrast.name.length).toBeGreaterThan(2);
    }
  });
});
