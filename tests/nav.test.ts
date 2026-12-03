import { describe, it, expect } from "vitest";
import {
  DEFAULT_NAV,
  MAX_BACK_STACK,
  currentPlace,
  isSameRef,
  popPlace,
  pushPlace,
  sanitizeNav,
  sanitizePlace,
  type NavPlace,
} from "../apps/web/lib/nav";
import {
  lessonsForArticle,
  lessonsForCitation,
  lessonsForTable,
} from "../packages/content/src/refs";

const place = (label: string): NavPlace => ({
  tab: "lessons",
  label,
  scrollY: 100,
  ref: null,
});

describe("sanitizeNav", () => {
  it("returns defaults for missing or garbage input (pre-Phase-3 saves)", () => {
    expect(sanitizeNav(undefined)).toEqual(DEFAULT_NAV);
    expect(sanitizeNav(null)).toEqual(DEFAULT_NAV);
    expect(sanitizeNav("junk")).toEqual(DEFAULT_NAV);
    expect(sanitizeNav(42)).toEqual(DEFAULT_NAV);
  });

  it("round-trips a valid nav state", () => {
    const nav = {
      tab: "reference",
      refTarget: { kind: "table", id: "t-250122", nonce: 7 },
      backStack: [
        { tab: "lessons", label: "Module 5", scrollY: 640, ref: null },
        {
          tab: "reference",
          label: "Table 310.16",
          scrollY: 120,
          ref: { kind: "table", id: "t-31016" },
        },
      ],
      refQuery: "motor",
      scrollByTab: { lessons: 640, reference: 120 },
    };
    expect(sanitizeNav(nav)).toEqual(nav);
  });

  it("drops malformed pieces field by field instead of failing", () => {
    const out = sanitizeNav({
      tab: "nope",
      refTarget: { kind: "table" }, // missing id
      backStack: [
        { tab: "lessons", label: "OK", scrollY: 10, ref: null },
        { tab: "mars", label: "bad tab", scrollY: 0, ref: null },
        "garbage",
        // ref on a non-reference place is meaningless and gets nulled
        { tab: "study", label: "S", scrollY: -5, ref: { kind: "table", id: "t-1" } },
      ],
      refQuery: 42,
      scrollByTab: { lessons: 300, mars: 1, study: -2 },
    });
    expect(out.tab).toBe("lessons");
    expect(out.refTarget).toBeNull();
    expect(out.backStack).toEqual([
      { tab: "lessons", label: "OK", scrollY: 10, ref: null },
      { tab: "study", label: "S", scrollY: 0, ref: null },
    ]);
    expect(out.refQuery).toBe("");
    expect(out.scrollByTab).toEqual({ lessons: 300, study: 0 });
  });

  it("caps an over-long stored back stack at the newest entries", () => {
    const stack = Array.from({ length: MAX_BACK_STACK + 5 }, (_, i) =>
      place(`L${i}`)
    );
    const out = sanitizeNav({ backStack: stack });
    expect(out.backStack.length).toBe(MAX_BACK_STACK);
    expect(out.backStack[out.backStack.length - 1].label).toBe(
      `L${MAX_BACK_STACK + 4}`
    );
  });
});

describe("back stack operations", () => {
  it("pushPlace appends and caps", () => {
    let stack: NavPlace[] = [];
    for (let i = 0; i < MAX_BACK_STACK + 3; i++) stack = pushPlace(stack, place(`P${i}`));
    expect(stack.length).toBe(MAX_BACK_STACK);
    expect(stack[stack.length - 1].label).toBe(`P${MAX_BACK_STACK + 2}`);
  });

  it("popPlace returns the newest place and the remaining stack", () => {
    const stack = [place("A"), place("B")];
    const popped = popPlace(stack);
    expect(popped?.place.label).toBe("B");
    expect(popped?.stack.map((p) => p.label)).toEqual(["A"]);
    expect(popPlace([])).toBeNull();
  });

  it("currentPlace captures the reference entry only on the reference tab", () => {
    const onRef = currentPlace(
      {
        ...DEFAULT_NAV,
        tab: "reference",
        refTarget: { kind: "article", id: "250", nonce: 1 },
      },
      "Art. 250 summary",
      432.7
    );
    expect(onRef).toEqual({
      tab: "reference",
      label: "Art. 250 summary",
      scrollY: 433,
      ref: { kind: "article", id: "250" },
    });
    const onLessons = currentPlace(
      { ...DEFAULT_NAV, tab: "lessons", refTarget: { kind: "article", id: "250", nonce: 1 } },
      "Module 5",
      10
    );
    expect(onLessons.ref).toBeNull();
  });

  it("isSameRef compares kind and id, tolerating nulls", () => {
    expect(isSameRef({ kind: "table", id: "t-1" }, { kind: "table", id: "t-1" })).toBe(true);
    expect(isSameRef({ kind: "table", id: "t-1" }, { kind: "card", id: "t-1" })).toBe(false);
    expect(isSameRef(null, { kind: "table", id: "t-1" })).toBe(false);
    expect(isSameRef(null, null)).toBe(false);
  });

  it("sanitizePlace rejects unknown tabs", () => {
    expect(sanitizePlace({ tab: "mars", label: "x", scrollY: 0, ref: null })).toBeNull();
    expect(sanitizePlace(null)).toBeNull();
  });
});

describe("lessonsFor* (reference entry → lessons)", () => {
  it("maps an article entry to the lessons that cover it", () => {
    expect(lessonsForArticle("250").map((l) => l.id)).toContain("mod-5");
    // Combined entries match lessons covering any of their parts.
    expect(lessonsForArticle("300 & 310 & 314").map((l) => l.id)).toContain("mod-6");
    expect(lessonsForArticle("90").map((l) => l.id)).toEqual(["mod-1"]);
  });

  it("maps a table to the lessons whose prose mentions it", () => {
    expect(lessonsForTable("t-250122").map((l) => l.id)).toEqual(["mod-5"]);
    expect(lessonsForTable("t-43052").map((l) => l.id)).toEqual(
      expect.arrayContaining(["mod-7", "mod-11"])
    );
  });

  it("maps card/walk citations by article root and named tables", () => {
    // Quick-card cited "Table 250.122" → the grounding module.
    expect(lessonsForCitation("Table 250.122").map((l) => l.id)).toContain("mod-5");
    // Walk-through cited "210.19(A) Note; Ch. 9 Table 8" → branch-circuit module.
    expect(
      lessonsForCitation("210.19(A) Note; Ch. 9 Table 8").map((l) => l.id)
    ).toContain("mod-3");
  });

  it("returns lesson refs with number and title for chip labels", () => {
    const [first] = lessonsForArticle("250");
    expect(first.number).toBe(5);
    expect(first.title.length).toBeGreaterThan(0);
  });
});
