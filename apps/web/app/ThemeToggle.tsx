"use client";

import { useEffect, useState } from "react";
import {
  THEME_CHOICES,
  THEME_CHOICE_LABELS,
  loadThemeChoice,
  resolveTheme,
  saveThemeChoice,
  type ThemeChoice,
} from "../lib/theme";

const SYSTEM_QUERY = "(prefers-color-scheme: dark)";

/** Stamp the resolved theme on <html> the same way the boot script does. */
function applyTheme(choice: ThemeChoice) {
  const resolved = resolveTheme(
    choice,
    window.matchMedia(SYSTEM_QUERY).matches
  );
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
}

/**
 * Header theme switch: Auto / Light / Dark. "Auto" follows the device and
 * keeps following it (the matchMedia listener) until Pete picks a side.
 * The boot script in layout.tsx has already painted the right theme before
 * hydration; this control just owns the choice from then on.
 */
export default function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>("system");

  // Sync with the stored choice after mount (the server rendered "system",
  // the default — the painted theme is already correct either way).
  useEffect(() => {
    setChoice(loadThemeChoice());
  }, []);

  // While on "system", a device-level flip (evening auto-dark, etc.) re-applies.
  useEffect(() => {
    if (choice !== "system") return;
    const mq = window.matchMedia(SYSTEM_QUERY);
    const onChange = () => applyTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [choice]);

  function pick(next: ThemeChoice) {
    setChoice(next);
    saveThemeChoice(next);
    applyTheme(next);
  }

  return (
    <div className="themetoggle" role="group" aria-label="Theme">
      {THEME_CHOICES.map((c) => (
        <button
          key={c}
          type="button"
          className={`themetoggle-btn ${choice === c ? "active" : ""}`}
          aria-pressed={choice === c}
          onClick={() => pick(c)}
        >
          {THEME_CHOICE_LABELS[c]}
        </button>
      ))}
    </div>
  );
}
