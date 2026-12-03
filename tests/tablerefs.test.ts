import { describe, it, expect } from "vitest";
import {
  normalizeTableCitation,
  tableIdForCitation,
  splitTableRefs,
  findTableIds,
  codeWordingForArticle,
  codeWordingForQuestion,
  codeWording,
} from "../packages/content/src/refs";

describe("table citation normalization", () => {
  it("maps every carried table citation to its id", () => {
    expect(tableIdForCitation("Table 310.16")).toBe("t-31016");
    expect(tableIdForCitation("Table 250.122")).toBe("t-250122");
    expect(tableIdForCitation("Table 314.16(A)")).toBe("t-31416a");
    expect(tableIdForCitation("Table 314.16(B)")).toBe("t-31416b");
    expect(tableIdForCitation("Table 310.15(B)(1)")).toBe("t-31015b1");
    expect(tableIdForCitation("Table 310.15(C)(1)")).toBe("t-31015c1");
    expect(tableIdForCitation("Table 430.52")).toBe("t-43052");
    expect(tableIdForCitation("Table 450.3(A)")).toBe("t-4503a");
    expect(tableIdForCitation("Table 450.3(B)")).toBe("t-4503b");
    expect(tableIdForCitation("Table 110.26(A)(1)")).toBe("t-11026a1");
    expect(tableIdForCitation("Table 220.55")).toBe("t-22055");
  });

  it("normalizes Chapter 9 variants to the same key", () => {
    expect(normalizeTableCitation("Chapter 9, Table 1")).toBe(
      normalizeTableCitation("Chapter 9 Table 1")
    );
    expect(tableIdForCitation("Chapter 9, Table 1")).toBe("t-ch9t1");
    expect(tableIdForCitation("Chapter 9 Table 4")).toBe("t-ch9t4");
    expect(tableIdForCitation("Chapter 9, Table 5")).toBe("t-ch9t5");
    expect(tableIdForCitation("Ch. 9 Table 8")).toBe("t-ch9t8");
    expect(tableIdForCitation("Chapter 9, Table 8")).toBe("t-ch9t8");
  });

  it("returns undefined for tables the reference does not carry", () => {
    expect(tableIdForCitation("Table 430.72(B)")).toBeUndefined();
    expect(tableIdForCitation("Table 250.102(C)(1)")).toBeUndefined();
    expect(tableIdForCitation("Table 310.12")).toBeUndefined();
    expect(tableIdForCitation("Table 8")).toBeUndefined();
  });
});

describe("splitTableRefs", () => {
  it("links carried tables and leaves uncarried mentions as plain text", () => {
    const segs = splitTableRefs(
      "Size the EGC from Table 250.122, but note Table 430.72(B) for control circuits and Table 310.16 for ampacity."
    );
    const links = segs.filter((s) => s.tableId);
    expect(links.map((s) => s.tableId)).toEqual(["t-250122", "t-31016"]);
    // The uncarried mention survives inside a plain segment, unlinked.
    expect(segs.map((s) => s.text).join("")).toContain("Table 430.72(B)");
    // Segments reassemble into the original string.
    expect(segs.map((s) => s.text).join("")).toBe(
      "Size the EGC from Table 250.122, but note Table 430.72(B) for control circuits and Table 310.16 for ampacity."
    );
  });

  it("handles parenthesized sub-tables and sentence-ending periods", () => {
    expect(findTableIds("Use Table 310.15(C)(1).")).toEqual(["t-31015c1"]);
    expect(findTableIds("Working space comes from Table 110.26(A)(1)")).toEqual([
      "t-11026a1",
    ]);
  });

  it("dedupes findTableIds in order", () => {
    expect(
      findTableIds("Table 310.16 first, Table 250.66 second, Table 310.16 again")
    ).toEqual(["t-31016", "t-25066"]);
  });

  it("does not swallow a following parenthetical word into the match", () => {
    const segs = splitTableRefs("Burial depths are in Table 300.5 (summary) below.");
    const links = segs.filter((s) => s.tableId);
    expect(links).toEqual([{ text: "Table 300.5", tableId: "t-3005" }]);
  });

  it("returns one plain segment when nothing matches", () => {
    expect(splitTableRefs("No tables here.")).toEqual([{ text: "No tables here." }]);
  });
});

describe("code wording data and matching", () => {
  it("carries 40-60 callouts, each a short excerpt", () => {
    expect(codeWording.length).toBeGreaterThanOrEqual(40);
    expect(codeWording.length).toBeLessThanOrEqual(60);
    for (const e of codeWording) {
      expect(e.excerpt.length).toBeLessThan(600);
      expect(e.section.length).toBeGreaterThan(0);
      expect(e.note.length).toBeGreaterThan(0);
    }
  });

  it("matches callouts by article root", () => {
    const g = codeWordingForArticle("250").map((e) => e.section);
    expect(g).toContain("250.4(A)(5)");
    expect(codeWordingForArticle("430").length).toBeGreaterThanOrEqual(3);
  });

  it("prefers exact section matches for questions", () => {
    const hits = codeWordingForQuestion("210.52");
    expect(hits[0].section).toBe("210.52(A)(1)");
    const motor = codeWordingForQuestion("430.6");
    expect(motor[0].section).toBe("430.6(A)(1)");
  });
});
