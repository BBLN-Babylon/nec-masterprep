export type SM2Rating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

export interface CardScheduleState {
  id: string;
  interval: number;   // days
  repetition: number; // consecutive successes
  efactor: number;    // ease factor (1.3 - 4.0)
  dueDate: number;    // epoch ms
}

const DAY_MS = 86_400_000;

export function createInitialCardState(id: string, now = Date.now()): CardScheduleState {
  return {
    id,
    interval: 0,
    repetition: 0,
    efactor: 2.5,
    dueDate: now,
  };
}

/**
 * SuperMemo-2 (SM-2) Spaced Repetition with Exam Deadline Compression
 */
export function scheduleCard(
  card: CardScheduleState,
  rating: SM2Rating,
  examDateIso?: string | null,
  now = Date.now()
): CardScheduleState {
  let { interval, repetition, efactor } = card;

  if (rating === 1) {
    repetition = 0;
    interval = 1;
    efactor = Math.max(1.3, efactor - 0.2);
  } else if (rating === 2) {
    interval = Math.max(1, Math.round((interval || 1) * 0.8));
    efactor = Math.max(1.3, efactor - 0.15);
  } else if (rating === 3) {
    repetition += 1;
    if (repetition === 1) interval = 1;
    else if (repetition === 2) interval = 6;
    else interval = Math.round(interval * efactor);
  } else {
    repetition += 1;
    interval = repetition === 1 ? 4 : Math.round(interval * efactor * 1.3);
    efactor = Math.min(4.0, efactor + 0.15);
  }

  // Exam Deadline Compression: ensure card is reviewed before test day
  if (examDateIso) {
    const examTime = new Date(examDateIso).getTime();
    if (!Number.isNaN(examTime) && examTime > now) {
      const daysLeft = Math.max(1, Math.floor((examTime - now) / DAY_MS));
      if (interval >= daysLeft) {
        interval = Math.max(1, Math.floor(daysLeft * 0.7));
      }
    }
  }

  return {
    ...card,
    interval,
    repetition,
    efactor: Number(efactor.toFixed(2)),
    dueDate: now + interval * DAY_MS,
  };
}

/**
 * Auto-grade a quiz answer into an SM-2 rating based on correctness and response latency.
 */
export function autoGradeFromLatency(isCorrect: boolean, elapsedSeconds: number): SM2Rating {
  if (!isCorrect) return 1;
  if (elapsedSeconds <= 15) return 4; // Easy
  if (elapsedSeconds <= 45) return 3; // Good
  return 2; // Hard (slow recall)
}
