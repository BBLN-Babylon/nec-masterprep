/**
 * Phase 5 eye-comfort themes.
 *
 * Pete picks how the app looks: "system" (follow the device), "light", or
 * "dark". The choice is a display preference only, so it lives in its own
 * localStorage key — NOT inside the v2 progress save — which keeps it out of
 * the SM-2 / history data entirely and lets the boot script in layout.tsx
 * apply it before first paint (no flash of the wrong theme).
 *
 * Both themes are designed, not inverted: light is a soft warm off-white
 * with near-black text (never pure black on pure white); dark is a deep
 * slate with softened text (never a pure-black background).
 */

export type ThemeChoice = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "nec-masterprep:theme";
export const DEFAULT_THEME_CHOICE: ThemeChoice = "system";

/** The three stops on the header switch, in display order. */
export const THEME_CHOICES: readonly ThemeChoice[] = ["system", "light", "dark"];

export const THEME_CHOICE_LABELS: Record<ThemeChoice, string> = {
  system: "Auto",
  light: "Light",
  dark: "Dark",
};

/** Anything that isn't exactly one of the three choices is not a choice. */
export function sanitizeThemeChoice(raw: unknown): ThemeChoice {
  return raw === "light" || raw === "dark" || raw === "system"
    ? raw
    : DEFAULT_THEME_CHOICE;
}

/** An explicit light/dark pick always wins; "system" follows the device. */
export function resolveTheme(
  choice: ThemeChoice,
  systemPrefersDark: boolean
): ResolvedTheme {
  if (choice === "light") return "light";
  if (choice === "dark") return "dark";
  return systemPrefersDark ? "dark" : "light";
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Stored choice, sanitized. A blocked or corrupt store reads as "system". */
export function loadThemeChoice(
  storage: KeyValueStorage | null = defaultStorage()
): ThemeChoice {
  if (!storage) return DEFAULT_THEME_CHOICE;
  try {
    return sanitizeThemeChoice(storage.getItem(THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_CHOICE;
  }
}

/** Persist the choice. Storage failures (private mode, quota) are ignored —
 *  the theme still applies for the session. */
export function saveThemeChoice(
  choice: ThemeChoice,
  storage: KeyValueStorage | null = defaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    /* display preference only — never worth an error */
  }
}

/**
 * Inline script rendered into <head> by layout.tsx. Runs before first paint,
 * reads the same key the toggle writes, and stamps the resolved theme on
 * <html data-theme> + color-scheme so CSS variables and native controls
 * (date picker, scrollbars) match from the first frame. Any failure falls
 * back to dark, the pre-Phase-5 look. Keep this string free of "</script".
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var c=localStorage.getItem("${THEME_STORAGE_KEY}");if(c!=="light"&&c!=="dark")c="system";var d=c==="dark"||(c==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var t=d?"dark":"light";document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;}catch(e){document.documentElement.dataset.theme="dark";document.documentElement.style.colorScheme="dark";}})();`;
