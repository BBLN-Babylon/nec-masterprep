import { describe, it, expect } from "vitest";
import { questions } from "../packages/content/src/index";
import { codeWording } from "../packages/content/src/refs";

/**
 * Phase 4: every question and every "Code wording" entry must carry a
 * one-line memory hook (original mnemonic / image / trade trick, written by
 * us — never NEC text). These tests make it impossible to ship new content
 * without one.
 */
const MAX_HOOK_CHARS = 150; // hooks are written to ~140; a little headroom

function expectValidHook(hook: unknown, owner: string) {
  expect(typeof hook, `${owner}: memoryHook must be a string`).toBe("string");
  const h = hook as string;
  expect(h.trim().length, `${owner}: memoryHook must be non-empty`).toBeGreaterThan(0);
  expect(h.length, `${owner}: memoryHook must stay one short line`).toBeLessThanOrEqual(
    MAX_HOOK_CHARS
  );
  expect(h.includes("\n"), `${owner}: memoryHook must be a single line`).toBe(false);
}

describe("memory hooks — questions", () => {
  it("covers the full question bank", () => {
    expect(questions.length).toBe(72);
  });

  it("every question has a non-empty one-line memory hook", () => {
    for (const q of questions) {
      expectValidHook(q.memoryHook, q.id);
    }
  });
});

describe("memory hooks — code wording", () => {
  it("covers every code-wording entry", () => {
    expect(codeWording.length).toBe(49);
  });

  it("every entry has a non-empty one-line memory hook", () => {
    for (const e of codeWording) {
      expectValidHook(e.memoryHook, e.id);
    }
  });
});
