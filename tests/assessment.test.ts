import { describe, it, expect } from "vitest";
import {
  createInitialCardState,
  scheduleCard,
  autoGradeFromLatency,
  calcContinuousCircuitAmps,
  calcBoxFillCuIn,
  calcMotorSizing,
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
