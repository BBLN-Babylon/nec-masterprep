/**
 * Quiz mechanics: choice shuffling (kills answer-position bias), typed-answer
 * checking (powers Typed-Recall mode), SM-2 due-queue construction, and the
 * mock-exam builder / grader.
 */

export interface ChoiceBearing {
  choices: string[];
  answerIndex: number;
}

/** Fisher-Yates shuffle of a question's choices; returns the new correct index. */
export function shuffleChoices<T extends ChoiceBearing>(
  q: T,
  rng: () => number = Math.random
): T & { shuffledAnswerIndex: number } {
  const order = q.choices.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    ...q,
    choices: order.map((i) => q.choices[i]),
    shuffledAnswerIndex: order.indexOf(q.answerIndex),
  };
}

/** Deterministic RNG (mulberry32) so exam assembly is reproducible in tests. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const UNIT_WORDS = [
  "amperes", "ampere", "amps", "amp", "amperage",
  "volts", "volt", "va", "watts", "watt",
  "feet", "foot", "ft", "inches", "inch", "in",
  "hours", "hour", "hrs", "minutes", "minute",
  "percent", "%", "cu in", "cu. in.", "cubic inches",
  "awg", "kcmil", "ohms", "ohm",
];

export function normalizeTyped(raw: string): string {
  let s = ` ${raw.toLowerCase().trim()} `;
  s = s.replace(/["”]/g, " in ").replace(/[’']/g, "");
  s = s.replace(/(\d),(?=\d)/g, "$1"); // 1,500 -> 1500
  s = s.replace(/[^a-z0-9.\/ ]+/g, " ");
  for (const u of UNIT_WORDS) {
    s = s.split(` ${u} `).join(" ");
    s = s.replace(new RegExp(` ${u.replace(".", "\\.")}$`, "g"), " ");
  }
  return s.replace(/\s+/g, " ").trim();
}

function asNumber(s: string): number | null {
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  const frac = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  return null;
}

/**
 * Compare a typed recall answer against the expected short answer.
 * Accepts case/ punctuation differences, trailing units, and small numeric
 * tolerance (rounding). Multi-word answers must match after normalization,
 * or contain the expected phrase.
 */
export function checkTypedAnswer(input: string, expected: string): boolean {
  const a = normalizeTyped(input);
  const b = normalizeTyped(expected);
  if (!a) return false;
  if (a === b) return true;
  const na = asNumber(a);
  const nb = asNumber(b);
  if (na !== null && nb !== null) {
    return Math.abs(na - nb) <= Math.max(0.51, Math.abs(nb) * 0.01);
  }
  // Accept "3 ft 6 in" style answers typed as 3.5 / 3.5 ft, and vice versa.
  const feetInches = a.match(/^(\d+(?:\.\d+)?)\s*(?:ft|feet)?\s+(\d+(?:\.\d+)?)\s*(?:in|inches)?$/);
  if (feetInches && nb !== null) {
    const total = Number(feetInches[1]) + Number(feetInches[2]) / 12;
    return Math.abs(total - nb) <= 0.02;
  }
  if (b.length >= 4 && a.includes(b)) return true;
  return false;
}

export interface DueQueue {
  /** Scheduled cards whose due date has arrived, earliest-due first. */
  dueIds: string[];
  /** Cards never studied yet. */
  newIds: string[];
  dueCount: number;
  /** Full study order: due reviews first, then new cards. */
  orderedIds: string[];
}

export function buildDueQueue(
  allIds: string[],
  schedules: Record<string, { dueDate: number }>,
  now = Date.now()
): DueQueue {
  const dueIds: string[] = [];
  const newIds: string[] = [];
  for (const id of allIds) {
    const s = schedules[id];
    if (!s) newIds.push(id);
    else if (s.dueDate <= now) dueIds.push(id);
  }
  dueIds.sort((x, y) => (schedules[x]?.dueDate ?? 0) - (schedules[y]?.dueDate ?? 0));
  return { dueIds, newIds, dueCount: dueIds.length, orderedIds: [...dueIds, ...newIds] };
}

export interface Categorized {
  id: string;
  category?: string;
}

/**
 * Assemble a mock exam. When the bank covers the requested count, questions
 * are sampled without replacement, stratified by category weights so the mix
 * resembles the real exam. When the bank is smaller than the requested count,
 * shuffled passes through the bank are repeated until the count is met
 * (repeats are unavoidable until the bank grows past the exam length).
 */
export function buildMockExam<T extends Categorized>(
  bank: T[],
  count: number,
  weights: Record<string, number> = {},
  rng: () => number = Math.random
): T[] {
  if (bank.length === 0 || count <= 0) return [];
  const shuffled = [...bank];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  if (bank.length >= count) {
    const byCat = new Map<string, T[]>();
    for (const q of shuffled) {
      const c = q.category ?? "General";
      if (!byCat.has(c)) byCat.set(c, []);
      byCat.get(c)!.push(q);
    }
    const totalWeight = [...byCat.keys()].reduce((sum, c) => sum + (weights[c] ?? 1), 0);
    const picked: T[] = [];
    const cats = [...byCat.entries()].sort(
      (a, b) => (weights[b[0]] ?? 1) / totalWeight - (weights[a[0]] ?? 1) / totalWeight
    );
    // Proportional first pass, then top up from whatever remains.
    for (const [cat, qs] of cats) {
      const share = Math.min(qs.length, Math.round((count * (weights[cat] ?? 1)) / totalWeight));
      picked.push(...qs.slice(0, share));
    }
    if (picked.length < count) {
      const used = new Set(picked.map((q) => q.id));
      for (const q of shuffled) {
        if (picked.length >= count) break;
        if (!used.has(q.id)) picked.push(q);
      }
    }
    const trimmed = picked.slice(0, count);
    for (let i = trimmed.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [trimmed[i], trimmed[j]] = [trimmed[j], trimmed[i]];
    }
    return trimmed;
  }
  const out: T[] = [];
  let pass = [...shuffled];
  while (out.length < count) {
    if (pass.length === 0) {
      pass = [...bank];
      for (let i = pass.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [pass[i], pass[j]] = [pass[j], pass[i]];
      }
    }
    out.push(pass.pop()!);
  }
  return out;
}

export interface CategoryScore {
  category: string;
  total: number;
  correct: number;
  percent: number;
}

export interface ExamGrade {
  total: number;
  correct: number;
  percent: number;
  passed: boolean;
  byCategory: CategoryScore[];
  missedIds: string[];
}

export interface ExamEntry<T extends Categorized> {
  question: T;
  correct: boolean;
}

/**
 * Grade a finished exam from per-occurrence results (an exam built from a
 * bank smaller than the exam length contains repeat questions, so results
 * are keyed by occurrence, not by question id).
 */
export function gradeExam<T extends Categorized>(
  entries: ExamEntry<T>[],
  passPercent = 70
): ExamGrade {
  const byCat = new Map<string, { total: number; correct: number }>();
  const missedIds: string[] = [];
  let correct = 0;
  for (const { question: q, correct: ok } of entries) {
    const cat = q.category ?? "General";
    const entry = byCat.get(cat) ?? { total: 0, correct: 0 };
    entry.total += 1;
    if (ok) {
      entry.correct += 1;
      correct += 1;
    } else {
      missedIds.push(q.id);
    }
    byCat.set(cat, entry);
  }
  const total = entries.length;
  const percent = total ? Math.round((correct / total) * 1000) / 10 : 0;
  return {
    total,
    correct,
    percent,
    passed: percent >= passPercent,
    byCategory: [...byCat.entries()]
      .map(([category, v]) => ({
        category,
        total: v.total,
        correct: v.correct,
        percent: v.total ? Math.round((v.correct / v.total) * 1000) / 10 : 0,
      }))
      .sort((a, b) => a.percent - b.percent),
    missedIds,
  };
}
