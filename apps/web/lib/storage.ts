"use client";

import { useEffect, useRef, useState } from "react";
import type { CardScheduleState } from "@nec/assessment";
import { DEFAULT_NAV, sanitizeNav, type NavState } from "./nav";

export type { NavState } from "./nav";

export interface AnswerRecord {
  attempts: number;
  correct: number;
  lastResult: boolean;
  lastAt: number;
}

export interface ExamSummary {
  at: number;
  total: number;
  correct: number;
  percent: number;
  passed: boolean;
}

export interface PersistedState {
  version: 2;
  /** ISO date (YYYY-MM-DD) once Pete books the exam; null = no date set yet. */
  examDate: string | null;
  schedules: Record<string, CardScheduleState>;
  history: Record<string, AnswerRecord>;
  lastExam: ExamSummary | null;
  /** Phase 3 flip-navigation state (tab, Back stack, reference place).
   *  Additive inside version 2: older saves simply have no `nav` field and
   *  pick up DEFAULT_NAV, so no stored progress is ever invalidated. */
  nav: NavState;
}

export const STORAGE_KEY = "nec-masterprep:v2";

/** The Phase 1 hard-coded default. Pete never set a date, so a stored value
 *  equal to this is the old default being carried along, not a real booking. */
const LEGACY_DEFAULT_EXAM_DATE = "2027-02-15";

export const DEFAULT_STATE: PersistedState = {
  version: 2,
  examDate: null,
  schedules: {},
  history: {},
  lastExam: null,
  nav: DEFAULT_NAV,
};

/**
 * Loads the persisted study state from localStorage once on mount and saves
 * every change back. `loaded` stays false during the first render so the UI
 * never overwrites stored progress with defaults.
 */
export function usePersistedState() {
  const [state, setState] = useState<PersistedState>(DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);
  const firstSave = useRef(true);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedState;
        if (parsed && parsed.version === 2) {
          const merged = { ...DEFAULT_STATE, ...parsed };
          if (merged.examDate === LEGACY_DEFAULT_EXAM_DATE) merged.examDate = null;
          // Sanitize field-by-field: a pre-Phase-3 save has no nav at all,
          // and a damaged nav blob must never break loading.
          merged.nav = sanitizeNav(parsed.nav);
          setState(merged);
        }
      }
    } catch {
      // Corrupt or unavailable storage: fall back to defaults, never crash.
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (firstSave.current) {
      firstSave.current = false;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage full/blocked — studying continues in-memory.
    }
  }, [state, loaded]);

  return { state, setState, loaded };
}

export function recordAnswer(
  prev: PersistedState,
  questionId: string,
  correct: boolean,
  now = Date.now()
): PersistedState {
  const old = prev.history[questionId] ?? {
    attempts: 0,
    correct: 0,
    lastResult: false,
    lastAt: 0,
  };
  return {
    ...prev,
    history: {
      ...prev.history,
      [questionId]: {
        attempts: old.attempts + 1,
        correct: old.correct + (correct ? 1 : 0),
        lastResult: correct,
        lastAt: now,
      },
    },
  };
}
