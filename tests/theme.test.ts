import { describe, it, expect } from "vitest";
import {
  DEFAULT_THEME_CHOICE,
  THEME_BOOT_SCRIPT,
  THEME_CHOICES,
  THEME_STORAGE_KEY,
  loadThemeChoice,
  resolveTheme,
  sanitizeThemeChoice,
  saveThemeChoice,
  type KeyValueStorage,
} from "../apps/web/lib/theme";

/** Minimal in-memory stand-in for localStorage. */
function fakeStorage(initial: Record<string, string> = {}): KeyValueStorage {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
  };
}

describe("sanitizeThemeChoice", () => {
  it("accepts exactly the three choices", () => {
    expect(sanitizeThemeChoice("system")).toBe("system");
    expect(sanitizeThemeChoice("light")).toBe("light");
    expect(sanitizeThemeChoice("dark")).toBe("dark");
  });

  it("falls back to the default for anything else", () => {
    for (const junk of [undefined, null, "", "auto", "DARK", 42, {}, []]) {
      expect(sanitizeThemeChoice(junk)).toBe(DEFAULT_THEME_CHOICE);
    }
    expect(DEFAULT_THEME_CHOICE).toBe("system");
  });

  it("the switch offers the three choices in Auto/Light/Dark order", () => {
    expect(THEME_CHOICES).toEqual(["system", "light", "dark"]);
  });
});

describe("resolveTheme", () => {
  it("an explicit pick always wins over the device setting", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("light", false)).toBe("light");
    expect(resolveTheme("dark", true)).toBe("dark");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it('"system" follows the device preference', () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
});

describe("theme persistence", () => {
  it("round-trips every choice through storage", () => {
    const storage = fakeStorage();
    for (const choice of THEME_CHOICES) {
      saveThemeChoice(choice, storage);
      expect(loadThemeChoice(storage)).toBe(choice);
    }
  });

  it("a missing or corrupt stored value reads as the default", () => {
    expect(loadThemeChoice(fakeStorage())).toBe("system");
    expect(
      loadThemeChoice(fakeStorage({ [THEME_STORAGE_KEY]: "solarized" }))
    ).toBe("system");
  });

  it("a throwing store never breaks the app — it reads/writes as defaults", () => {
    const hostile: KeyValueStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadThemeChoice(hostile)).toBe("system");
    expect(() => saveThemeChoice("dark", hostile)).not.toThrow();
    expect(loadThemeChoice(null)).toBe("system");
    expect(() => saveThemeChoice("dark", null)).not.toThrow();
  });

  it("uses its own storage key, separate from the progress save", () => {
    expect(THEME_STORAGE_KEY).toBe("nec-masterprep:theme");
    expect(THEME_STORAGE_KEY).not.toContain("v2");
  });
});

describe("THEME_BOOT_SCRIPT", () => {
  it("reads the same key the toggle writes and stamps data-theme", () => {
    expect(THEME_BOOT_SCRIPT).toContain(THEME_STORAGE_KEY);
    expect(THEME_BOOT_SCRIPT).toContain("dataset.theme");
    expect(THEME_BOOT_SCRIPT).toContain("colorScheme");
  });

  it("defaults to the device preference and is safe to inline", () => {
    expect(THEME_BOOT_SCRIPT).toContain("prefers-color-scheme: dark");
    expect(THEME_BOOT_SCRIPT).not.toContain("</script");
  });
});
