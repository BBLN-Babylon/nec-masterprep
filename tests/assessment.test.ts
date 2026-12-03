import { describe, it, expect } from "vitest";
import {
  createInitialCardState,
  scheduleCard,
  autoGradeFromLatency,
  calcContinuousCircuitAmps,
  calcBoxFillCuIn,
  calcMotorSizing,
  shuffleChoices,
  checkTypedAnswer,
  buildDueQueue,
  buildMockExam,
  gradeExam,
  seededRng,
  smallestStandardBox,
} from "../packages/assessment/src/index";

describe("SM-2 Spaced Repetition & Deadline Compression", () => {
  it("progresses Good ratings 1d -> 6d", () => {
    const now = Date.UTC(2026, 10, 30);
    const c0 = createInitialCardState("q-101", now);
    const c1 = scheduleCard(c0, 3, null, now);
    expect(c1.interval).toBe(1);
    const c2 = scheduleCard(c1, 3, null, now);
    expect(c2.interval).toBe(6);
  });

  it("compresses interval when exam date is near", () => {
    const now = Date.UTC(2026, 10, 30);
    const examIso = new Date(now + 5 * 86_400_000).toISOString();
    const card = { id: "q-101", interval: 10, repetition: 3, efactor: 2.5, dueDate: now };
    const next = scheduleCard(card, 3, examIso, now);
    expect(next.interval).toBeLessThan(5);
  });

  it("auto-grades latency correctly", () => {
    expect(autoGradeFromLatency(false, 5)).toBe(1);
    expect(autoGradeFromLatency(true, 10)).toBe(4);
    expect(autoGradeFromLatency(true, 30)).toBe(3);
    expect(autoGradeFromLatency(true, 60)).toBe(2);
  });
});

describe("2023 NEC Calculators", () => {
  it("sizes 48A continuous EV charger to 60A", () => {
    expect(calcContinuousCircuitAmps(48, 0)).toBe(60);
  });

  it("calculates #12 box fill accurately", () => {
    // 4 conductors + 1 yoke (2) + EGC (1) = 7 * 2.25 = 15.75
    expect(
      calcBoxFillCuIn({
        awg: 12,
        conductors: 4,
        deviceYokes: 1,
        hasInternalClamps: false,
        hasEquipmentGrounds: true,
      })
    ).toBe(15.75);
  });

  it("calculates 5 HP 230V 1-ph motor sizing (28A FLC)", () => {
    const res = calcMotorSizing(28, 26, 1.15);
    expect(res.minConductorAmps).toBe(35);
    expect(res.maxInverseTimeBreakerAmps).toBe(70);
  });
});

describe("Quiz mechanics (v2)", () => {
  const q = {
    id: "t-1",
    choices: ["wrong A", "right", "wrong B", "wrong C"],
    answerIndex: 1,
  };

  it("shuffle preserves the correct answer text", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const s = shuffleChoices(q, seededRng(seed));
      expect(s.choices).toHaveLength(4);
      expect(s.choices[s.shuffledAnswerIndex]).toBe("right");
      expect([...s.choices].sort()).toEqual([...q.choices].sort());
    }
  });

  it("typed-answer check accepts units, case, and rounding", () => {
    expect(checkTypedAnswer("3.5", "3.5")).toBe(true);
    expect(checkTypedAnswer("3 ft 6 in", "3.5")).toBe(true);
    expect(checkTypedAnswer("100 amps", "100")).toBe(true);
    expect(checkTypedAnswer("Continuous Load", "continuous load")).toBe(true);
    expect(checkTypedAnswer("250.122", "250.122")).toBe(true);
    expect(checkTypedAnswer("24", "24")).toBe(true);
    expect(checkTypedAnswer("15", "20")).toBe(false);
    expect(checkTypedAnswer("", "20")).toBe(false);
    expect(checkTypedAnswer("banana", "accessible")).toBe(false);
  });

  it("due queue puts due reviews before new cards", () => {
    const now = Date.UTC(2026, 11, 2);
    const schedules = {
      a: { dueDate: now - 1000 }, // due
      b: { dueDate: now + 100000 }, // future
    };
    const dq = buildDueQueue(["a", "b", "c"], schedules, now);
    expect(dq.dueIds).toEqual(["a"]);
    expect(dq.newIds).toEqual(["c"]);
    expect(dq.orderedIds).toEqual(["a", "c"]);
    expect(dq.dueCount).toBe(1);
  });
});

describe("Mock exam builder & grader (v2)", () => {
  const bank = Array.from({ length: 20 }, (_, i) => ({
    id: `b-${i}`,
    category: i % 2 ? "Motors & Generators" : "General Knowledge",
  }));
  const weights = { "Motors & Generators": 12, "General Knowledge": 10 };

  it("samples without replacement when the bank is big enough", () => {
    const exam = buildMockExam(bank, 10, weights, seededRng(7));
    expect(exam).toHaveLength(10);
    expect(new Set(exam.map((x) => x.id)).size).toBe(10);
  });

  it("repeats questions to reach full length when the bank is small", () => {
    const exam = buildMockExam(bank, 100, weights, seededRng(7));
    expect(exam).toHaveLength(100);
  });

  it("grades with a per-category breakdown and a 70% pass line", () => {
    const exam = buildMockExam(bank, 10, weights, seededRng(3));
    const entries = exam.map((question, i) => ({ question, correct: i < 7 }));
    const g = gradeExam(entries);
    expect(g.total).toBe(10);
    expect(g.correct).toBe(7);
    expect(g.percent).toBe(70);
    expect(g.passed).toBe(true);
    expect(g.missedIds).toHaveLength(3);
    expect(g.byCategory.reduce((s, c) => s + c.total, 0)).toBe(10);
  });

  it("suggests the smallest standard box that fits a fill volume", () => {
    expect(smallestStandardBox(15.75)?.cuIn).toBe(18.0);
    expect(smallestStandardBox(41)?.cuIn).toBe(42.0);
    expect(smallestStandardBox(100)).toBeNull();
  });
});
