import { describe, it, expect } from "vitest";
import { articles, reference } from "../packages/content/src/index";
import { codeWording } from "../packages/content/src/refs";
import { searchReference } from "../packages/content/src/search";

/**
 * Keyword search (Pete's ask, Dec 2026): "I want to be able to search for
 * keywords. So if I'm looking for the lighting load table, I could type in
 * 'lighting load table' and it would come up."
 *
 * Two enforcements:
 *  1. Every reference entry carries plain-language `keywords` — future
 *     content can't ship unsearchable, same pattern as the memory hooks.
 *  2. Probe queries: the natural phrase a working electrician would type
 *     must return the right entry as the TOP hit, not just somewhere in a
 *     filtered list.
 */

describe("every reference entry carries search keywords", () => {
  function expectKeywords(owner: string, keywords: unknown) {
    expect(Array.isArray(keywords), `${owner}: keywords must be an array`).toBe(true);
    const list = keywords as unknown[];
    expect(list.length, `${owner}: needs at least 2 keyword phrases`).toBeGreaterThanOrEqual(2);
    for (const k of list) {
      expect(typeof k, `${owner}: keyword must be a string`).toBe("string");
      expect((k as string).trim().length, `${owner}: keyword must be non-empty`).toBeGreaterThan(0);
    }
  }

  it("covers every table, card, and walkthrough", () => {
    for (const t of reference.tables) expectKeywords(`table ${t.id}`, t.keywords);
    for (const c of reference.quickCards) expectKeywords(`card ${c.id}`, c.keywords);
    for (const w of reference.walkthroughs) expectKeywords(`walk ${w.id}`, w.keywords);
  });

  it("covers every article summary", () => {
    for (const a of articles) expectKeywords(`article ${a.article}`, a.keywords);
  });

  it("covers every code-wording rule", () => {
    for (const e of codeWording) expectKeywords(`rule ${e.id}`, e.keywords);
  });
});

describe("probe queries return the right top hit", () => {
  it("'lighting load table' -> Table 220.12", () => {
    const hits = searchReference("lighting load table");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].kind).toBe("table");
    expect(hits[0].id).toBe("t-22012");
    expect(hits[0].citation).toBe("Table 220.12");
  });

  it("'how many VA per square foot' -> Table 220.12", () => {
    const hits = searchReference("how many VA per square foot");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].id).toBe("t-22012");
  });

  it("'grounding electrode' -> the 250.50 rule", () => {
    const hits = searchReference("grounding electrode");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].id).toBe("cw-250-50");
    expect(hits[0].citation).toBe("250.50");
  });

  it("'box fill' -> a 314.16 entry", () => {
    const hits = searchReference("box fill");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].citation).toContain("314.16");
  });

  it("'motor FLA' -> a motor full-load-current table", () => {
    const hits = searchReference("motor FLA");
    expect(hits.length).toBeGreaterThan(0);
    expect(["t-430248", "t-430250"]).toContain(hits[0].id);
  });

  it("'motor full-load current' -> a motor full-load-current table", () => {
    const hits = searchReference("motor full-load current");
    expect(hits.length).toBeGreaterThan(0);
    expect(["t-430248", "t-430250"]).toContain(hits[0].id);
  });

  it("'receptacle spacing' -> a 210.52 entry", () => {
    const hits = searchReference("receptacle spacing");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].citation.startsWith("210.52")).toBe(true);
  });

  it("'250.122' -> Table 250.122 itself", () => {
    const hits = searchReference("250.122");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].id).toBe("t-250122");
  });

  it("tolerates a typo: 'grounding electode' still finds the 250.50 area", () => {
    const hits = searchReference("grounding electode");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.slice(0, 3).map((h) => h.id)).toContain("cw-250-50");
  });

  it("empty and nonsense queries return nothing", () => {
    expect(searchReference("")).toEqual([]);
    expect(searchReference("xylophone zebra")).toEqual([]);
  });
});
